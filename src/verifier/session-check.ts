/**
 * Phase 2 and Phase 3 exit conditions, without a browser.
 *
 * The screens are a view over `Session`, so this drives the session the way the buttons
 * do and asserts what the screens would show. If the revocation flip stops flipping, or
 * a struck field starts arriving anyway, or a widened request starts verifying, this
 * fails rather than the demo failing live.
 *
 * Run with `npm run demo:check`.
 */
import assert from 'node:assert/strict';
import { Session, DEMO_APPS } from './session.ts';
import { companionState } from '../companion/state.ts';

const session = await Session.create();

// The companion starts as the absence of an event, not as a welcome. Nothing has
// happened, so it says nothing has happened (architecture/companion.md, design law 4).
assert.equal(session.snapshot().companion.state, 'nesting');
assert.equal(session.snapshot().companion.because, undefined, 'an idle state has no cause to name');

// The creator asks for their real card. There is no published profile behind the demo
// handle, so this asserts the honest path: a live call, a real failure, no invention.
await session.lookUpCard('demo_creator');
const lookup = session.snapshot().cardLookup;
assert.ok(lookup, 'a lookup must leave something on screen, including when it fails');
if (lookup.ok) {
  assert.ok(Object.keys(lookup.profile).length > 0, 'a live profile must carry fields');
} else {
  assert.ok(lookup.error.length > 0, "a failed lookup must show ego.ist's own reason");
}

// 1. An app asks. StyleForge over-asks: contact is not justified by style transfer.
await session.request('app:style-forge');
const [ask] = session.snapshot().pending;
assert.equal(ask.appName, 'StyleForge');
assert.deepEqual(
  ask.fields.filter((field) => !field.justified).map((field) => field.field),
  ['contact'],
  'the request screen must show contact as struck by the purpose, before the creator acts',
);
assert.equal(
  session.snapshot().companion.state,
  'holding-out',
  'a decision waiting on the creator outranks anything that already finished',
);
// The first-time-purpose signal (threat-model U-6). Nothing has happened yet, so this
// first ask has no history behind it and the card says so.
assert.deepEqual(ask.history, { timesAsked: 0, firstTimeForThisApp: true, otherPurposesUsed: [] });

// 2. The creator approves, striking `attribution` as well. This is "Edit request": the
// purpose allowed that field and the creator narrowed it anyway.
await session.approve(ask.id, ['terms.styleTransfer']);
const granted = session.snapshot();
const [pass] = granted.passes;
assert.equal(pass.status, 'active');
assert.deepEqual(pass.fields, ['terms.styleTransfer'], 'only the ticked field may be granted');
assert.ok(pass.narrowedByUser, 'the passes list must show this pass as narrowed by the creator');
assert.equal(granted.companion.state, 'trimming', 'the companion reports the narrowing, not the grant');
assert.equal(
  granted.receipts.find((receipt) => receipt.id === granted.companion.because?.receiptId)?.type,
  'pass-granted',
  'the cause the companion names must be a receipt that is actually in the log',
);

// 3. The verifier view, which is the data-minimisation argument on screen.
const [before] = granted.verifier;
assert.ok(before.allowed, 'a fresh pass must verify');
assert.deepEqual(Object.keys(before.disclosed), ['terms.styleTransfer']);
assert.ok(before.withheldFields.includes('contact'), 'withheld fields must be named, not merely absent');
assert.equal(before.hiddenDigests, 10, 'ten of the eleven leaves stayed cryptographically absent');

// 4. THE FLIP. The creator revokes and every held presentation is re-checked against
// the republished list. The app's bytes did not change; the answer did.
await session.revoke(pass.id);
const after = session.snapshot();
assert.equal(after.passes[0].status, 'revoked');
assert.equal(after.verifier[0].allowed, false, 'the identical presentation must now be refused');
assert.equal(after.verifier[0].reason, 'Access revoked by the creator.');
assert.deepEqual(after.verifier[0].disclosed, {}, 'a refusal hands back no field values');
assert.equal(after.companion.state, 'wings-closed');
assert.equal(
  after.companion.tells,
  'Access revoked by the creator.',
  "a refusal is narrated in the verifier's own words, so no denial is mis-attributed to the creator",
);

// 5. A denial creates no pass and still leaves a receipt.
await session.request('app:modelworks');
session.deny(session.snapshot().pending[0].id);
const denied = session.snapshot();
assert.equal(denied.pending.length, 0);
assert.equal(denied.passes.length, 1, 'denying must not mint a pass');
assert.ok(denied.receipts.some((receipt) => receipt.type === 'request-denied'));
assert.equal(denied.companion.state, 'turned-away');

// 5b. The answer without the policy behind it. ModelWorks asks a question - may this be
// used to train a model - so its purpose justifies `permits.training` and never
// `terms.training`, whose exceptions list names the parties the creator has already said
// yes to. Minimisation here is question-shaped rather than field-shaped.
await session.request('app:modelworks');
await session.approve(session.snapshot().pending[0].id);
const training = session.snapshot().verifier.find((view) => view.app === 'app:modelworks')!;
assert.ok(training.allowed, 'the training-eligibility pass must verify');
assert.equal(training.disclosed['permits.training'], false, 'the answer is what gets disclosed');
assert.equal(training.disclosed['terms.training'], undefined, 'and the policy object is not');
assert.ok(
  training.withheldFields.includes('terms.training'),
  'the object has to be named as withheld, not merely missing',
);
assert.ok(
  !JSON.stringify(training).includes('Internet Archive'),
  'and no exception the creator granted elsewhere reaches this verifier',
);

// 6. A `once` pass is spent by its first read, and the spending reaches the status list
// rather than only our own map: the bit is the only signal a third party ever reads.
await session.request('app:quotebot');
const quoteAsk = session.snapshot().pending[0];
await session.approve(quoteAsk.id);
const spent = session.snapshot();
const quotePass = spent.passes.find((candidate) => candidate.app === 'app:quotebot')!;
assert.equal(quotePass.status, 'revoked', 'a once pass must not survive its first read');
// Spent, not taken back. The creator did nothing, and the companion must not imply they did.
assert.equal(spent.companion.state, 'feather-dropped');
assert.ok(spent.receipts.some((receipt) => receipt.type === 'pass-lapsed'));
await session.check(quotePass.id);
assert.equal(
  session.snapshot().verifier.find((view) => view.passId === quotePass.id)!.allowed,
  false,
  'a third-party verifier must see the spent once-pass as revoked',
);

// 7. Revoking one app never touches another. Each pass owns its own bit.
await session.request('app:agency');
// The U-6 shape on screen: a tool nobody has seen under this purpose, asking under the
// one purpose that justifies contact details. The companion looks twice and still only
// reports; the request is exactly as approvable as it was before.
const agencyAsk = session.snapshot().pending[0];
assert.ok(agencyAsk.history.firstTimeForThisApp, 'Talent Agency has never asked for licensing');
assert.ok(
  agencyAsk.fields.some((field) => field.field === 'contact' && field.justified),
  'and licensing is what would justify handing over contact details',
);
assert.equal(session.snapshot().companion.state, 'head-tilted');
await session.approve(agencyAsk.id);
const final = session.snapshot();
const agency = final.verifier.find((view) => view.app === 'app:agency')!;
assert.ok(agency.allowed, 'an unrelated app keeps its access through another app’s revocation');
assert.ok(
  'contact' in agency.disclosed,
  'licensing is the one purpose that justifies contact details, so it must arrive',
);

// 8. Receipts stay content-free whatever happened above.
const serialised = JSON.stringify(final.receipts);
for (const value of ['licensing@example.invalid', 'maxProportion', 'shareAlike', 'Demo Creator']) {
  assert.ok(!serialised.includes(value), `receipts must not carry field values (${value})`);
}
assert.ok(final.receipts.length >= 8, 'every grant, read, refusal and revocation left a receipt');

// 9. The adversarial case. A poisoned document widens a request the agent already
// signed. The refusal is structural: nothing inspected the injected fields, the bytes
// simply stopped matching the signature over them.
await session.escalate('app:style-forge');
const attacked = session.snapshot();
assert.ok(attacked.escalation, 'the refused escalation must be on screen, not merely logged');
assert.deepEqual(attacked.escalation.attempted, ['terms.likeness', 'contact']);
assert.equal(
  attacked.pending.length,
  0,
  'a widened request must never reach the creator as a consent prompt',
);
assert.ok(
  attacked.receipts.some((receipt) => receipt.type === 'escalation-refused'),
  'the refusal is only detectable later if it left a receipt',
);
assert.equal(attacked.companion.state, 'braced');

// 10. The inbox. A proposal is inert: rejecting writes nothing, and only the creator's
// approval turns a tool's inference into memory.
session.suggest('app:modelworks');
const proposed = session.snapshot();
assert.equal(proposed.inbox.length, 1, 'a suggestion must land in the inbox');
assert.equal(proposed.memories.length, 0, 'suggesting must write nothing');
assert.ok(proposed.receipts.some((receipt) => receipt.type === 'write-proposed'));
assert.equal(proposed.companion.state, 'carrying');
session.resolve(proposed.inbox[0].id, false);
assert.equal(session.snapshot().memories.length, 0, 'a rejected proposal leaves no memory');
assert.equal(
  session.snapshot().companion.state,
  'perched',
  'once the proposal is resolved the companion is no longer carrying anything',
);

session.suggest('app:agency');
const second = session.snapshot();
session.resolve(second.inbox[0].id, true);
const remembered = session.snapshot();
assert.equal(remembered.inbox.length, 0);
assert.deepEqual(
  remembered.memories.map((memory) => memory.app),
  ['app:agency'],
  'only the approved proposal becomes memory, and it carries who proposed it',
);
assert.ok(remembered.receipts.some((receipt) => receipt.type === 'write-approved'));
assert.ok(remembered.receipts.some((receipt) => receipt.type === 'write-rejected'));

// 11. The honest limit, made visible. Talent Agency does not re-read the status list,
// so revoking its pass leaves it holding an answer that is now wrong. We cannot stop
// it acting on that answer; we can record that it did (threat-model U-1).
const agencyPass = remembered.passes.find((pass) => pass.app === 'app:agency')!;
await session.revoke(agencyPass.id);
const cached = session.snapshot();
const cachedView = cached.verifier.find((view) => view.app === 'app:agency')!;
assert.equal(cached.passes.find((pass) => pass.id === agencyPass.id)!.status, 'revoked');
assert.ok(cachedView.allowed, 'a verifier that does not re-check keeps its stale allow');
assert.ok(cachedView.stale, 'and the screen must mark that answer as un-rechecked');

// Republishing the list technically dates every other held answer too, but a bit only
// ever flips towards revoked, so a refusal cannot be under-stating the creator. Flagging
// it would put an amber warning on an unrelated card mid-revocation.
const alreadyRefused = cached.verifier.find((view) => view.app === 'app:style-forge')!;
assert.equal(alreadyRefused.allowed, false);
assert.equal(alreadyRefused.stale, false, 'a refusal is never flagged as a stale answer');

session.act(agencyPass.id);
const staleSnapshot = session.snapshot();
const staleReceipt = staleSnapshot.receipts[0];
assert.equal(staleReceipt.type, 'stale-check');
assert.equal(staleReceipt.fresh, false, 'the receipt records the check as not fresh');
// The head digest is what makes that non-repudiable rather than asserted: the tool's own
// receipt names an older published list than the one now current (extension 2.2).
assert.ok(staleReceipt.statusHeadDigest, 'a stale check still names the list it did read');
assert.notEqual(
  staleReceipt.statusHeadDigest,
  staleSnapshot.statusHead.digest,
  'and that list is not the currently published one',
);
// A digest of the public list is not a field value, so it does not weaken the receipt log.
assert.match(staleSnapshot.statusHead.digest, /^[A-Za-z0-9_-]{43}$/, 'sha256 in base64url');
// The same tool's earlier allow read the list as it stood then, which is the row the
// stale one is evidence against.
const priorRead = staleSnapshot.receipts.find(
  (receipt) => receipt.app === 'app:agency' && receipt.type === 'read' && receipt.statusHeadDigest,
);
assert.equal(
  priorRead?.statusHeadDigest,
  staleReceipt.statusHeadDigest,
  'the stale act reused exactly the head its last real check read',
);
// The state the companion exists for. A stale check is abstract in a log and immediate
// in a companion that visibly reacts to it (architecture/companion.md).
const agitated = session.snapshot().companion;
assert.equal(agitated.state, 'agitated');
assert.equal(agitated.because?.receiptId, staleReceipt.id, 'the state must name the receipt under it');

// The same tool, once it does re-check, gets the same answer as everyone else.
await session.check(agencyPass.id);
const rechecked = session.snapshot().verifier.find((view) => view.app === 'app:agency')!;
assert.equal(rechecked.allowed, false, 'the cached allow survives only until the next check');
assert.equal(rechecked.stale, false);

// 12. Receipts stay content-free through all of it, proposals included: the inbox holds
// the statement, the log holds only that a write was proposed.
const wholeLog = JSON.stringify(session.snapshot().receipts);
for (const value of ['licenses commercially', 'price were right', 'licensing@example.invalid']) {
  assert.ok(!wholeLog.includes(value), `receipts must not carry proposed content (${value})`);
}

// 13. The companion is content-free too, and it is decoration the moment a state can
// appear without a receipt behind it. Replaying the whole log asserts both at once:
// every state either names a receipt that is in the log, or is one of the two idle
// states, which are the absence of an event rather than an event.
const end = session.snapshot();
const ids = new Set(end.receipts.map((receipt) => receipt.id));
const IDLE = new Set(['nesting', 'perched', 'holding-out']);
for (let index = 0; index < end.receipts.length; index += 1) {
  const replayed = companionState({
    receipts: end.receipts.slice(index),
    activePasses: 1,
    pendingRequests: 0,
  });
  assert.ok(
    IDLE.has(replayed.state) || ids.has(replayed.because?.receiptId ?? ''),
    `companion state "${replayed.state}" must trace to a receipt in the log`,
  );
  const serialisedState = JSON.stringify(replayed);
  for (const value of ['licensing@example.invalid', 'Demo Creator', 'shareAlike']) {
    assert.ok(!serialisedState.includes(value), `the companion must not carry field values (${value})`);
  }
}
assert.equal(
  companionState({ receipts: [], activePasses: 0, pendingRequests: 0 }).state,
  'nesting',
  'with nothing observed the companion says nothing is happening, never that all is well',
);

// 14. The signal is a history, so it has to move. StyleForge asked once and was granted
// a pass at the top of this file; asking again is the second ask, and the card must stop
// calling it a first time. Nothing about the decision changed, only what the creator is
// told before making it.
await session.request('app:style-forge');
const repeatAsk = session.snapshot().pending[0];
assert.equal(repeatAsk.history.timesAsked, 1, 'the count must rise on the second ask');
assert.equal(repeatAsk.history.firstTimeForThisApp, false, 'and the first-time flag must flip');
assert.equal(
  session.snapshot().companion.state,
  'holding-out',
  'a familiar ask is an ordinary obligation, not one to look twice at',
);
// Style transfer does not justify contact details, so the field the signal exists to
// protect is struck before the creator sees it either way (U-6 is about the other path).
assert.deepEqual(
  repeatAsk.fields.filter((field) => !field.justified).map((field) => field.field),
  ['contact'],
);
session.deny(repeatAsk.id);

console.log(
  `[verified] ${DEMO_APPS.length} apps wired, ${final.passes.length} passes, ` +
    `${end.receipts.length} receipts, revocation flip holds, escalation refused, ` +
    'nothing written without approval, every companion state traces to a receipt',
);
