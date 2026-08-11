/**
 * The fail-closed gate: mutate the presentation bytes and assert the verifier says no.
 *
 * `spine.ts` proves the honest path works and that four named attacks are refused. This
 * proves the unnamed ones are too: a presentation the app tampered with, in a place
 * nobody thought to name, still has to produce a denial with a reason rather than an
 * exception, a hang, or an allow (root CLAUDE.md, code rule 5).
 *
 * The mutations are single-character substitutions only. Deleting a disclosure is not an
 * attack: it produces a shorter, honest presentation that discloses less, and the verifier
 * is right to allow it. Substitution is the family that has to fail, because every byte of
 * a presentation is signed, covered by a digest, or the only encoding of the bytes that
 * are. That last clause is the fuzzer's second finding: the trailing character of a
 * base64url signature carries four bits that encode nothing, so `checkAccess` refuses a
 * proof that does not re-encode to exactly what arrived (D-036).
 *
 * Seeded, so a failure is reproducible from the seed printed in the header.
 *
 * Run as part of `npm test`.
 */
import assert from 'node:assert/strict';
import { exportJWK, generateKeyPair } from 'jose';
import { bindPresentation } from '../credentials/key-binding.ts';
import { createPassport, issuePresentation } from '../credentials/passport.ts';
import { allocateIndex, createStatusList, publishStatusList } from '../credentials/status-list.ts';
import { DEMO_PROFILE } from './session.ts';
import { checkAccess } from './check-access.ts';

const SEED = 0x5eed_1e55;
const MUTATIONS = 400;
/** A single check is 2 ms. Anything past this is a hang, not a slow machine. */
const HANG_MS = 1_000;
const STATUS_LIST_URL = 'https://consent.example/status/fuzz';
const APP_ID = 'app:fuzz';
/** Fixed, because the presentation is bound once and then mutated many times. */
const NONCE = 'fuzz-nonce';
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_~.';

/** mulberry32: four lines of arithmetic beats a dependency for reproducible bytes. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b_79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const random = seededRandom(SEED);

/** Replace one character with a different one, so every mutation is a real change. */
function mutate(presentation: string): { mutated: string; at: number } {
  const at = Math.floor(random() * presentation.length);
  let replacement = presentation[at];
  while (replacement === presentation[at]) {
    replacement = ALPHABET[Math.floor(random() * ALPHABET.length)];
  }
  return { mutated: presentation.slice(0, at) + replacement + presentation.slice(at + 1), at };
}

const passport = await createPassport(DEMO_PROFILE);
const statusList = createStatusList(STATUS_LIST_URL, DEMO_PROFILE.did);
const statusListIndex = allocateIndex(statusList);
const published = await publishStatusList(statusList, passport.privateKey);

const appKeys = await generateKeyPair('ES256', { extractable: true });

const issued = await issuePresentation(passport, {
  fields: ['terms.styleTransfer', 'attribution'],
  purpose: 'style-transfer',
  expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  statusListIndex,
  statusListCredential: STATUS_LIST_URL,
  appPublicKey: await exportJWK(appKeys.publicKey),
});

// Mutations run against the bound presentation, so the app's key-binding proof is inside
// the target rather than beside it. An edit that breaks only the proof still has to deny.
const presentation = await bindPresentation(issued, await exportJWK(appKeys.privateKey), {
  audience: APP_ID,
  nonce: NONCE,
});

const check = (candidate: string) =>
  checkAccess({
    presentation: candidate,
    creatorPublicKey: passport.publicKey,
    fetchStatusList: async () => published,
    statusListPublicKey: passport.publicKey,
    verifierId: APP_ID,
    nonce: NONCE,
  });

// If the untouched presentation did not verify, every denial below would be free and the
// run would prove nothing.
const honest = await check(presentation);
assert.ok(honest.allowed, 'the unmutated presentation must verify, or this run proves nothing');

let slowest = 0;
for (let attempt = 0; attempt < MUTATIONS; attempt += 1) {
  const { mutated, at } = mutate(presentation);
  const start = performance.now();
  let decision;
  try {
    decision = await check(mutated);
  } catch (error) {
    // checkAccess owns its own failure modes: a throw reaching here is the caller being
    // handed an exception instead of a denial, which is the fail-open shape.
    assert.fail(`mutation at byte ${at} threw instead of denying: ${String(error)}`);
  }
  const elapsed = performance.now() - start;
  slowest = Math.max(slowest, elapsed);
  assert.equal(decision.allowed, false, `mutation at byte ${at} was allowed`);
  assert.ok(decision.reason.length > 0, `mutation at byte ${at} denied with a blank reason`);
  assert.deepEqual(decision.disclosed, {}, `mutation at byte ${at} handed back field values`);
  assert.ok(elapsed < HANG_MS, `mutation at byte ${at} took ${elapsed.toFixed(0)} ms`);
}

console.log(
  `[verified] ${MUTATIONS} mutations of a ${presentation.length}-byte presentation ` +
    `(seed 0x${SEED.toString(16)}), every one denied, none threw, slowest ${slowest.toFixed(1)} ms`,
);
