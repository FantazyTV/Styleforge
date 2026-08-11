/**
 * Phase 1 exit condition: the whole loop, end to end, in a terminal.
 *
 * Issue -> request -> narrow -> grant -> disclose -> verify -> revoke -> verify again.
 * The assertions are the check: if the revocation flip stops working, this run fails
 * rather than printing a happy transcript.
 *
 * Run with `npm run spine`.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { exportJWK, generateKeyPair } from 'jose';
import { bindPresentation } from '../credentials/key-binding.ts';
import { createPassport, issuePresentation } from '../credentials/passport.ts';
import { createStatusList, publishStatusList } from '../credentials/status-list.ts';
import { PURPOSE_TEXT, type CreatorProfile } from '../credentials/terms.ts';
import { checkAccess, type AccessCheck, type AccessDecision } from './check-access.ts';
import { consumePass, createPassStore, grantPass, passStatus, revokePass } from './passes.ts';
import { signReadRequest, verifyReadRequest, type ReadRequest } from './read-request.ts';
import { emitReceipt, type ReceiptLog } from './receipts.ts';

const STATUS_LIST_URL = 'https://consent.example/status/creator-1';

const profile: CreatorProfile = {
  did: 'did:key:z6MkDemoCreator',
  card: 'ego.ist/i/demo-creator',
  terms: {
    training: { allowed: false, exceptions: ['Internet Archive', 'non-commercial research'] },
    styleTransfer: { allowed: true, attribution: 'required' },
    likeness: { allowed: false },
    voice: { allowed: false },
    remix: { allowed: true, commercial: false, shareAlike: true },
    quotation: { allowed: true, maxProportion: 0.1 },
  },
  attribution: { name: 'Demo Creator', url: 'https://example.invalid/demo', required: true },
  contact: 'licensing@example.invalid',
};

function line(step: string, detail: string): void {
  console.log(`${step.padEnd(24)} ${detail}`);
}

const passport = await createPassport(profile);
const statusList = createStatusList(STATUS_LIST_URL, profile.did);
const passes = createPassStore();
const receipts: ReceiptLog = [];

// The status list as any verifier would see it: published, signed, and fetched over a
// boundary we do not control. `published` is reassigned whenever the creator revokes.
let published = await publishStatusList(statusList, passport.privateKey);
const fetchStatusList = async (url: string): Promise<string> => {
  if (url !== STATUS_LIST_URL) throw new Error(`no status list at ${url}`);
  return published;
};

/**
 * One app presenting to its own verifier: mint a challenge, prove the app holds the key
 * the creator bound the credential to, then check. Every check in this file goes through
 * here, because a presentation without that proof is not something a verifier accepts.
 */
async function presentTo(
  appId: string,
  appPrivateKey: Awaited<ReturnType<typeof exportJWK>>,
  presentation: string,
  overrides: Partial<AccessCheck> = {},
): Promise<AccessDecision> {
  const nonce = randomUUID();
  return checkAccess({
    presentation: await bindPresentation(presentation, appPrivateKey, { audience: appId, nonce }),
    creatorPublicKey: passport.publicKey,
    fetchStatusList,
    statusListPublicKey: passport.publicKey,
    verifierId: appId,
    nonce,
    ...overrides,
  });
}

line('creator', `${profile.card}, terms signed under ${profile.did}`);

// 1. An app asks. It over-asks on purpose: contact is not justified by style transfer.
const appKeys = await generateKeyPair('ES256', { extractable: true });
const appPrivateJwk = await exportJWK(appKeys.privateKey);
const appPublicJwk = await exportJWK(appKeys.publicKey);
const request: ReadRequest = {
  app: { id: 'app:style-forge', name: 'StyleForge' },
  read: ['terms.styleTransfer', 'attribution', 'contact'],
  purpose: 'style-transfer',
  duration: 'session',
  onBehalfOf: { principal: profile.did, humanAuthorized: true },
  requestedAt: new Date().toISOString(),
};
const signedRequest = await signReadRequest(request, appKeys.privateKey);
line('app requests', `${request.read.join(', ')} for "${PURPOSE_TEXT[request.purpose]}"`);

// 2. The passport verifies the envelope before showing the creator anything.
const received = await verifyReadRequest(signedRequest, appKeys.publicKey, 'app:style-forge');
assert.deepEqual(received.read, request.read, 'the verified request must match what was signed');

// Purpose and scope are inside the signature, so a widened request is not a request.
const widened = JSON.parse(JSON.stringify(request)) as ReadRequest;
widened.read.push('terms.likeness');
const forged = signedRequest.replace(
  signedRequest.split('.')[1],
  Buffer.from(JSON.stringify(widened)).toString('base64url'),
);
await assert.rejects(
  () => verifyReadRequest(forged, appKeys.publicKey, 'app:style-forge'),
  'a request widened after signing must not verify',
);
line('escalation attempt', 'read: +terms.likeness -> signature broke, request refused');

// 3. The creator approves. Note who dropped `contact`: the declared purpose did, before
// the creator saw the request at all. The "Edit request" path is exercised separately
// below, where the purpose *would* have allowed the field and the creator strikes it.
const pass = grantPass(passes, statusList, received);
assert.equal(pass.category, 'terms.styleTransfer', 'the pass covers exactly one category');
assert.ok(!pass.grantedFields.includes('contact'), 'contact must never reach a style-transfer pass');
assert.equal(pass.narrowedByUser, false, 'the purpose narrowed this request, not the creator');
emitReceipt(receipts, {
  type: 'pass-granted',
  app: pass.app,
  fieldsAccessed: pass.grantedFields,
  purpose: pass.purpose,
  passId: pass.id,
});
line('creator approves', `pass ${pass.id.slice(0, 8)} for ${pass.grantedFields.join(', ')}, ${pass.duration}`);

// 4. The passport discloses only what the pass covers.
const presentation = await issuePresentation(passport, {
  fields: pass.grantedFields,
  purpose: pass.purpose,
  expiresAt: new Date(pass.expiresAt),
  statusListIndex: pass.statusListIndex,
  statusListCredential: STATUS_LIST_URL,
  appPublicKey: appPublicJwk,
});
consumePass(pass);
assert.ok(
  !presentation.includes('licensing@example.invalid'),
  'the withheld contact must be cryptographically absent from the wire, not filtered',
);

// 5. The verifier checks. This is the "yes" half of the demo.
const before = await presentTo('app:style-forge', appPrivateJwk, presentation);
emitReceipt(receipts, {
  type: 'read',
  app: pass.app,
  fieldsAccessed: pass.grantedFields,
  purpose: pass.purpose,
  passId: pass.id,
  statusCheckedAt: before.statusCheckedAt,
});
assert.ok(before.allowed, 'a fresh, unrevoked pass must verify');
assert.deepEqual(before.disclosed['terms.styleTransfer'], { allowed: true, attribution: 'required' });
assert.equal(before.disclosed['terms.training'], undefined, 'the training policy must not leak');
assert.equal(before.hiddenDigests, 9, 'nine of the eleven leaves stayed hidden');
line('verifier checks', `allowed. received ${Object.keys(before.disclosed).length}, withheld ${before.withheldFields.length}`);

// 6. The creator revokes, and the list is republished.
revokePass(passes, statusList, pass.id);
published = await publishStatusList(statusList, passport.privateKey);
emitReceipt(receipts, {
  type: 'revocation',
  app: pass.app,
  fieldsAccessed: pass.grantedFields,
  purpose: pass.purpose,
  passId: pass.id,
});
assert.equal(passStatus(pass), 'revoked');
line('creator revokes', `bit ${pass.statusListIndex} flipped, status list republished`);

// 7. The same presentation, unchanged, now fails. Nothing was taken back from the app.
const after = await presentTo('app:style-forge', appPrivateJwk, presentation);
emitReceipt(receipts, {
  type: 'denied',
  app: pass.app,
  fieldsAccessed: pass.grantedFields,
  purpose: pass.purpose,
  passId: pass.id,
  statusCheckedAt: after.statusCheckedAt,
  reason: after.reason,
});
assert.equal(after.allowed, false, 'THE FLIP: the identical presentation must now be refused');
assert.equal(after.reason, 'Access revoked by the creator.');
assert.deepEqual(after.disclosed, {}, 'a denial hands back no field values');
line('verifier re-checks', `refused. ${after.reason}`);

// 8. Fail closed on the paths that are not revocation.
const unreachable = await presentTo('app:style-forge', appPrivateJwk, presentation, {
  fetchStatusList: async () => {
    throw new Error('status list unreachable');
  },
});
assert.equal(unreachable.allowed, false, 'an unreachable status list must deny, not allow');

const expired = await presentTo('app:style-forge', appPrivateJwk, presentation, {
  now: new Date(Date.now() + 2 * 60 * 60 * 1000),
});
assert.equal(expired.allowed, false, 'an expired credential must deny');

const otherCreator = await createPassport(profile);
const wrongKey = await presentTo('app:style-forge', appPrivateJwk, presentation, {
  creatorPublicKey: otherCreator.publicKey,
});
assert.equal(wrongKey.allowed, false, 'a credential signed by somebody else must deny');

// 9. A second app holds its own pass on its own status-list index, so the revocation
// above is not a blanket kill switch. This is why a credential is issued per pass.
const otherKeys = await generateKeyPair('ES256', { extractable: true });
const otherPrivateJwk = await exportJWK(otherKeys.privateKey);
const otherPass = grantPass(passes, statusList, {
  ...received,
  app: { id: 'app:quotebot', name: 'QuoteBot' },
});
const otherPresentation = await issuePresentation(passport, {
  fields: otherPass.grantedFields,
  purpose: otherPass.purpose,
  expiresAt: new Date(otherPass.expiresAt),
  statusListIndex: otherPass.statusListIndex,
  statusListCredential: STATUS_LIST_URL,
  appPublicKey: await exportJWK(otherKeys.publicKey),
});
const otherCheck = await presentTo('app:quotebot', otherPrivateJwk, otherPresentation);
assert.ok(otherCheck.allowed, 'revoking one app must not revoke another app');
line('second app checks', `allowed. bit ${otherPass.statusListIndex} was never flipped`);

// 9b. QuoteBot's presentation, in StyleForge's hands. Its own bit is clear and it has
// not expired, so the only thing standing between the stolen bytes and a valid answer
// is the key binding. Both ways of using them have to fail.
const stolenReproof = await presentTo('app:style-forge', appPrivateJwk, otherPresentation);
assert.equal(stolenReproof.allowed, false, 'an app must not prove possession of a key it does not hold');
assert.equal(stolenReproof.reason, 'This consent credential could not be verified.');

// And replaying QuoteBot's proof verbatim does not help either: it names QuoteBot as
// the verifier it answers, so StyleForge's verifier refuses it before checking a signature.
const quotebotNonce = randomUUID();
const stolenVerbatim = await checkAccess({
  presentation: await bindPresentation(otherPresentation, otherPrivateJwk, {
    audience: 'app:quotebot',
    nonce: quotebotNonce,
  }),
  creatorPublicKey: passport.publicKey,
  fetchStatusList,
  statusListPublicKey: passport.publicKey,
  verifierId: 'app:style-forge',
  nonce: quotebotNonce,
});
assert.equal(stolenVerbatim.allowed, false, 'a proof addressed to another verifier must not be accepted');
assert.equal(stolenVerbatim.reason, 'This consent was issued to a different app.');
line('replay by another app', 'refused both ways: wrong key, and a proof addressed elsewhere');

// 10. "Edit request": a licensing ask does justify contact, and the creator strikes it
// anyway. This is the creator narrowing rather than facing a binary.
const licensingRequest: ReadRequest = {
  ...received,
  app: { id: 'app:agency', name: 'Agency' },
  read: ['terms.styleTransfer', 'attribution', 'contact'],
  purpose: 'licensing',
  duration: 'once',
};
const edited = grantPass(passes, statusList, licensingRequest, ['terms.styleTransfer', 'attribution']);
assert.ok(edited.narrowedByUser, 'striking a field the purpose allowed must be recorded as user narrowing');
assert.ok(!edited.grantedFields.includes('contact'), 'the struck field must not be granted');
line('creator edits request', `struck contact, granted ${edited.grantedFields.join(', ')}`);

// A `once` pass is spent by a single read.
consumePass(edited);
assert.equal(passStatus(edited), 'expired', 'a once pass must not survive its first read');

// 11. The receipts. Content-free by construction: field names only, never values.
const serialisedReceipts = JSON.stringify(receipts);
assert.ok(!serialisedReceipts.includes('licensing@example.invalid'), 'receipts must not carry field values');
assert.ok(!serialisedReceipts.includes('maxProportion'), 'receipts must not carry field values');
assert.equal(receipts.length, 4, 'every access and every revocation left a receipt');

console.log('\nreceipts');
for (const receipt of receipts) {
  line(`  ${receipt.type}`, `${receipt.app} ${receipt.fieldsAccessed.join(', ')}`);
}

console.log('\n[verified] issue -> disclose -> verify -> revoke -> refuse, fail-closed on every other path');
