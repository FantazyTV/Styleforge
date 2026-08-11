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
import { readStatus } from '../credentials/status-list.ts';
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
}

export interface AccessCheck {
  presentation: string;
  creatorPublicKey: JWK;
  /** How the verifier reaches the published status list. Throwing means unreachable. */
  fetchStatusList: (statusListCredential: string) => Promise<string>;
  statusListPublicKey: JWK;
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

  let payload: Record<string, unknown>;
  try {
    const verifier = await createCredentialVerifier(check.creatorPublicKey);
    payload = (await verifier.verify(check.presentation)).payload as Record<string, unknown>;
  } catch {
    return denied('This consent credential could not be verified.');
  }

  const disclosed = flattenDisclosed(payload.credentialSubject);
  const withheldFields = ALL_FIELDS.filter((field) => !(field in disclosed));
  const hiddenDigests = countHiddenDigests(check.presentation);
  // Carried into denials too: how many fields were withheld stays true whatever the answer.
  const partial = { hiddenDigests };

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
  try {
    const published = await check.fetchStatusList(status.statusListCredential);
    statusCheckedAt = new Date().toISOString();
    revoked = await readStatus(
      published,
      check.statusListPublicKey,
      Number(status.statusListIndex),
      status.statusListCredential,
    );
  } catch {
    return denied('The revocation list could not be reached, so access is refused.', partial);
  }

  if (revoked) return denied('Access revoked by the creator.', { ...partial, statusCheckedAt });

  return {
    allowed: true,
    reason: 'Consent is valid and has not been revoked.',
    disclosed,
    withheldFields,
    hiddenDigests,
    statusCheckedAt,
  };
}

/** Collapse the verified subject back into the dotted field paths the rest of the system uses. */
function flattenDisclosed(subject: unknown): Partial<Record<FieldPath, unknown>> {
  const disclosed: Partial<Record<FieldPath, unknown>> = {};
  if (typeof subject !== 'object' || subject === null) return disclosed;
  for (const [key, value] of Object.entries(subject as Record<string, unknown>)) {
    if (key === 'terms' && typeof value === 'object' && value !== null) {
      for (const [leaf, leafValue] of Object.entries(value as Record<string, unknown>)) {
        disclosed[`terms.${leaf}` as FieldPath] = leafValue;
      }
    } else if (ALL_FIELDS.includes(key as FieldPath)) {
      disclosed[key as FieldPath] = value;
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
  const [jwt, ...disclosures] = presentation.split('~');
  // A presentation ends with a trailing separator when there is no key-binding JWT.
  const sent = disclosures.filter((part) => part.length > 0).length;
  const payload = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString());
  return countSdEntries(payload) - sent;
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
