/**
 * The verifier's check. This is the only place that decides whether an app may act.
 *
 * It is deterministic and it fails closed: an unverifiable signature, an unreachable
 * status list, an expired credential or a flipped revocation bit all produce a denial
 * with a reason (root CLAUDE.md, code rules 4 and 5). No path returns "allowed"
 * because something was merely absent.
 */
import type { JWK } from 'jose';
import { createCredentialVerifier } from '../credentials/passport.ts';
import { headDigest, readStatus } from '../credentials/status-list.ts';
import { ALL_FIELDS, type FieldPath } from '../credentials/terms.ts';

export interface AccessDecision {
  allowed: boolean;
  /** Plain language, shown to the creator and the app alike. Never a blank error. */
  reason: string;
  /** The field values the presentation actually carried. */
  disclosed: Partial<Record<FieldPath, unknown>>;
  /** Named so the verifier view can show a blank as a blank. */
  withheldFields: FieldPath[];
  /**
   * Undisclosed SD-JWT digests still present in the payload. This is the cryptographic
   * corroboration of `withheldFields`: the fields provably exist and were provably not
   * sent, rather than us claiming they were filtered.
   */
  hiddenDigests: number;
  /** When the status list was read. A verifier that skips this leaves it undefined. */
  statusCheckedAt?: string;
  /**
   * Which published status list was read, by digest. `statusCheckedAt` is our own clock
   * asserting freshness; this names the artifact, so an old head sitting beside the
   * current one is evidence rather than our word (threat-model U-1).
   */
  statusHeadDigest?: string;
}

export interface AccessCheck {
  presentation: string;
  creatorPublicKey: JWK;
  /** How the verifier reaches the published status list. Throwing means unreachable. */
  fetchStatusList: (statusListCredential: string) => Promise<string>;
  statusListPublicKey: JWK;
  /** Who is checking. The app's key-binding proof has to name this verifier as its audience. */
  verifierId: string;
  /** The challenge this verifier issued for this check, and the one the proof must answer. */
  nonce: string;
  now?: Date;
}

export async function checkAccess(check: AccessCheck): Promise<AccessDecision> {
  const now = check.now ?? new Date();
  // A denial never returns field values alongside it. The app holds the presentation
  // bytes either way, so this is not concealment: it is the verifier refusing to label
  // anything as usable once the answer is no.
  const denied = (reason: string, extra: Partial<AccessDecision> = {}): AccessDecision => ({
    allowed: false,
    reason,
    disclosed: {},
    withheldFields: [...ALL_FIELDS],
    hiddenDigests: 0,
    ...extra,
  });

  // The key the creator bound this credential to. Read before any signature is checked
  // because it is what selects the key the proof is checked against; if the creator's
  // signature is bad, the verify below fails regardless of what was read here.
  const boundKey = readBoundKey(check.presentation);
  if (!boundKey) {
    return denied('This consent names no app, so it cannot be trusted.');
  }

  // The app's proof, decoded but not yet authenticated. These three checks exist for
  // their reasons rather than for their security: `verify` re-checks all of them under
  // the signature below. They only ever deny earlier, never allow.
  const proof = readKeyBinding(check.presentation);
  if (!proof) {
    return denied('This app did not prove it holds the key the creator approved.');
  }
  // The last character of a base64url-encoded 64-byte signature carries four bits that
  // encode nothing, so fifteen rewrites of it decode to the identical signature and would
  // otherwise verify. No value is tampered with and nothing is gained - but they are bytes
  // we did not produce, and the credential's own signature is already immune because the
  // proof hashes it. Refusing them keeps one rule instead of one rule and an exception.
  if (!isCanonicalJwt(check.presentation.split('~').pop() ?? '')) {
    return denied('This proof was re-encoded after it was signed, so it cannot be trusted.');
  }
  if (proof.aud !== check.verifierId) {
    return denied('This consent was issued to a different app.');
  }
  if (proof.nonce !== check.nonce) {
    return denied('This app answered an older request for proof, so access is refused.');
  }

  let payload: Record<string, unknown>;
  try {
    const verifier = await createCredentialVerifier(check.creatorPublicKey, boundKey);
    // A bad creator signature and a forged proof both land here. They are one fact from
    // the verifier's side - these bytes do not check out - so they share one reason.
    payload = (await verifier.verify(check.presentation, { keyBindingNonce: check.nonce }))
      .payload as Record<string, unknown>;
  } catch {
    return denied('This consent credential could not be verified.');
  }

  const disclosed = flattenDisclosed(payload.credentialSubject);
  const withheldFields = ALL_FIELDS.filter((field) => !(field in disclosed));
  const hiddenDigests = countHiddenDigests(check.presentation);
  // Carried into denials too: how many fields were withheld stays true whatever the answer.
  const partial = { hiddenDigests };

  // A disclosure whose digest matches nothing in the payload is dropped by the SD-JWT
  // layer without complaint. Verification is still sound - the tampered value never
  // reaches us - but the verifier would then report an altered field as merely withheld,
  // and `hiddenDigests` would no longer equal what was actually held back. Sent and
  // accepted have to match, or the presentation was edited in flight (code rule 5).
  if (Object.keys(disclosed).length !== countSentDisclosures(check.presentation)) {
    return denied('Part of this consent credential was altered, so it cannot be trusted.', partial);
  }

  const validUntil = payload.validUntil;
  if (typeof validUntil !== 'string' || now >= new Date(validUntil)) {
    return denied('This consent has expired.', partial);
  }

  const status = payload.credentialStatus as
    | { statusListIndex?: string; statusListCredential?: string }
    | undefined;
  if (!status?.statusListCredential || status.statusListIndex === undefined) {
    return denied('This consent carries no revocation entry, so it cannot be trusted.', partial);
  }

  let revoked: boolean;
  let statusCheckedAt: string;
  let statusHeadDigest: string;
  try {
    const published = await check.fetchStatusList(status.statusListCredential);
    statusCheckedAt = new Date().toISOString();
    // Over the bytes as fetched, before they are parsed: the digest has to name what the
    // verifier actually read, not a re-serialisation of what it understood.
    statusHeadDigest = headDigest(published);
    revoked = await readStatus(
      published,
      check.statusListPublicKey,
      Number(status.statusListIndex),
      status.statusListCredential,
    );
  } catch {
    return denied('The revocation list could not be reached, so access is refused.', partial);
  }

  if (revoked) {
    return denied('Access revoked by the creator.', { ...partial, statusCheckedAt, statusHeadDigest });
  }

  return {
    allowed: true,
    reason: 'Consent is valid and has not been revoked.',
    disclosed,
    withheldFields,
    hiddenDigests,
    statusCheckedAt,
    statusHeadDigest,
  };
}

/**
 * Collapse the verified subject back into the dotted field paths the rest of the system
 * uses. Groups (`terms`, `permits`) are read one level down, and anything whose dotted
 * path is not a known field is ignored rather than guessed at.
 */
function flattenDisclosed(subject: unknown): Partial<Record<FieldPath, unknown>> {
  const disclosed: Partial<Record<FieldPath, unknown>> = {};
  if (typeof subject !== 'object' || subject === null) return disclosed;
  for (const [key, value] of Object.entries(subject as Record<string, unknown>)) {
    if (ALL_FIELDS.includes(key as FieldPath)) {
      disclosed[key as FieldPath] = value;
      continue;
    }
    if (typeof value !== 'object' || value === null) continue;
    for (const [leaf, leafValue] of Object.entries(value as Record<string, unknown>)) {
      const path = `${key}.${leaf}` as FieldPath;
      if (ALL_FIELDS.includes(path)) disclosed[path] = leafValue;
    }
  }
  return disclosed;
}

/**
 * Count the `_sd` digests the presentation still carries. Digests stay in the payload
 * whether or not their disclosure was sent, so total digests minus sent disclosures is
 * exactly the number of fields the holder withheld.
 */
function countHiddenDigests(presentation: string): number {
  const payload = decodeSegment(presentation.split('~')[0]?.split('.')[1]);
  return countSdEntries(payload) - countSentDisclosures(presentation);
}

/**
 * How many disclosures the holder put on the wire.
 *
 * A presentation is `<jwt>~<disclosure>...~<key-binding jwt>`, and the final segment is
 * the proof, empty when there is none. Dropping the first and last segments leaves the
 * disclosures whether or not the proof is present.
 */
function countSentDisclosures(presentation: string): number {
  return presentation.split('~').slice(1, -1).length;
}

/**
 * The public key the creator bound the credential to, from the `cnf` claim.
 *
 * Read from the unverified payload, which is safe for this one purpose: it selects the
 * key the proof is checked against, and a payload with a forged `cnf` fails the
 * creator's signature a moment later.
 */
function readBoundKey(presentation: string): JWK | undefined {
  const claims = decodeSegment(presentation.split('~')[0]?.split('.')[1]);
  const cnf = claims?.cnf as { jwk?: JWK } | undefined;
  return cnf?.jwk;
}

/** The app's key-binding proof, decoded and not authenticated. Malformed reads as absent. */
function readKeyBinding(presentation: string): { aud?: unknown; nonce?: unknown } | undefined {
  const segments = presentation.split('~');
  const [header, payload] = (segments[segments.length - 1] ?? '').split('.');
  if (decodeSegment(header)?.typ !== 'kb+jwt') return undefined;
  return decodeSegment(payload);
}

/**
 * Whether a compact JWT is encoded the only way it can be: every segment, decoded and
 * re-encoded from its own bytes, has to come back identical. Anything else is a rewrite
 * of bytes somebody signed.
 */
function isCanonicalJwt(jwt: string): boolean {
  const parts = jwt.split('.');
  return (
    parts.length === 3 &&
    parts.every((part) => Buffer.from(part, 'base64url').toString('base64url') === part)
  );
}

/** Base64url JSON, or undefined for anything that is not that. Attacker-supplied bytes. */
function decodeSegment(segment: string | undefined): Record<string, unknown> | undefined {
  if (!segment) return undefined;
  try {
    const decoded: unknown = JSON.parse(Buffer.from(segment, 'base64url').toString());
    return typeof decoded === 'object' && decoded !== null
      ? (decoded as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

function countSdEntries(node: unknown): number {
  if (Array.isArray(node)) return node.reduce<number>((sum, item) => sum + countSdEntries(item), 0);
  if (typeof node !== 'object' || node === null) return 0;
  let total = 0;
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key === '_sd' && Array.isArray(value)) total += value.length;
    else total += countSdEntries(value);
  }
  return total;
}
