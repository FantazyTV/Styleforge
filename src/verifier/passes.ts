/**
 * The pass store. A pass is one app, one category, one duration [Egoist], and it is
 * revocable at any time.
 *
 * In memory is deliberate for the demo. The authoritative revocation signal is the
 * status-list bit, not this map, so a verifier that never talks to us still sees the
 * revocation.
 */
import { randomUUID } from 'node:crypto';
import { allocateIndex, setRevoked, type StatusList } from '../credentials/status-list.ts';
import { narrowToPurpose, PRIMARY_CATEGORY, type FieldPath, type Purpose } from '../credentials/terms.ts';
import type { Duration, ReadRequest } from './read-request.ts';

export type PassStatus = 'active' | 'expired' | 'revoked';

export interface Pass {
  id: string;
  app: string;
  /** One category [Egoist], derived from the purpose so two purposes never share a pass. */
  category: FieldPath;
  grantedFields: FieldPath[];
  purpose: Purpose;
  duration: Duration;
  grantedAt: string;
  expiresAt: string;
  /** Which bit of the status list revokes this pass, and only this pass. */
  statusListIndex: number;
  revoked: boolean;
  /** True when the creator struck fields before granting, via "Edit request". */
  narrowedByUser: boolean;
  /** A `once` pass is consumed by a single read. */
  uses: number;
}

export type PassStore = Map<string, Pass>;

export function createPassStore(): PassStore {
  return new Map();
}

/** Consent expires by default; a pass that never lapses is a transfer, not a pass. */
const DURATION_MS: Record<Duration, number> = {
  once: 15 * 60 * 1000,
  session: 60 * 60 * 1000,
  permanent: 30 * 24 * 60 * 60 * 1000,
};

/**
 * Grant a pass for a request. `grantedFields` defaults to everything the purpose
 * justifies; passing a shorter list is the "Edit request" path, where the creator
 * narrows the ask rather than facing a binary.
 */
export function grantPass(
  store: PassStore,
  statusList: StatusList,
  request: ReadRequest,
  grantedFields?: readonly FieldPath[],
  now = new Date(),
): Pass {
  const justified = narrowToPurpose(request.read, request.purpose);
  const granted = grantedFields ? narrowToPurpose(grantedFields, request.purpose) : justified;
  const pass: Pass = {
    id: randomUUID(),
    app: request.app.id,
    category: PRIMARY_CATEGORY[request.purpose],
    grantedFields: granted,
    purpose: request.purpose,
    duration: request.duration,
    grantedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + DURATION_MS[request.duration]).toISOString(),
    statusListIndex: allocateIndex(statusList),
    revoked: false,
    narrowedByUser: granted.length < justified.length,
    uses: 0,
  };
  store.set(pass.id, pass);
  return pass;
}

export function findPass(store: PassStore, app: string, category: FieldPath): Pass | undefined {
  for (const pass of store.values()) {
    if (pass.app === app && pass.category === category && passStatus(pass) === 'active') return pass;
  }
  return undefined;
}

export function passStatus(pass: Pass, now = new Date()): PassStatus {
  if (pass.revoked) return 'revoked';
  if (now >= new Date(pass.expiresAt)) return 'expired';
  if (pass.duration === 'once' && pass.uses > 0) return 'expired';
  return 'active';
}

/** Record a read against a pass, so a `once` pass stops working after the first one. */
export function consumePass(pass: Pass): void {
  pass.uses += 1;
}

/**
 * Revoke. Flipping the local flag matters far less than flipping the status-list bit:
 * the bit is what a third-party verifier reads, and the caller must republish the list
 * for the revocation to reach anybody.
 */
export function revokePass(store: PassStore, statusList: StatusList, passId: string): Pass {
  const pass = store.get(passId);
  if (!pass) throw new Error(`no pass ${passId}`);
  pass.revoked = true;
  setRevoked(statusList, pass.statusListIndex, true);
  return pass;
}
