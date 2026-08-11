/**
 * The receipt log. Append-only, and content-free.
 *
 * Content-free means the log proves *that* `terms.styleTransfer` was accessed, never
 * *that it said false*. An audit log that leaks the data it audits is a second copy of
 * the problem. A read with no receipt is a bug, not an omission (root CLAUDE.md, code
 * rule 6).
 */
import { randomUUID } from 'node:crypto';
import { ALL_FIELDS, type FieldPath, type Purpose } from '../credentials/terms.ts';

/**
 * `denied` is the verifier refusing an app; `request-denied` is the creator refusing
 * the ask before any pass exists. The `write-*` triple is the inbox: a proposal is
 * recorded whether or not it is ever accepted, so a tool cannot propose quietly.
 * `stale-check` is a tool acting on an answer older than the published status list
 * (threat-model U-1), and `escalation-refused` is a widened request failing its own
 * signature (T-2). `pass-lapsed` is a pass ending on its own terms rather than by the
 * creator's hand, which is a different fact from `revocation` and reads differently to
 * the creator even though the status-list bit ends up in the same place.
 */
export type ReceiptType =
  | 'pass-granted'
  | 'read'
  | 'revocation'
  | 'pass-lapsed'
  | 'denied'
  | 'request-denied'
  | 'write-proposed'
  | 'write-approved'
  | 'write-rejected'
  | 'stale-check'
  | 'escalation-refused';

export interface Receipt {
  id: string;
  type: ReceiptType;
  app: string;
  /** Which fields, never their values. */
  fieldsAccessed: FieldPath[];
  /** Absent on events that read nothing, i.e. a proposed or resolved memory write. */
  purpose?: Purpose;
  /** Absent when the event never produced a pass, i.e. the creator denied the request. */
  passId?: string;
  /** Which inbox proposal this was, so an approval traces back to its proposal. */
  proposalId?: string;
  /**
   * On `pass-granted`: whether the creator struck fields the purpose would have
   * allowed. That a grant was narrowed is a fact about the grant, not a field value,
   * so the log can carry it and the companion can report it.
   */
  narrowed?: boolean;
  /** When the verifier last read the status list, so a stale check is visible later. */
  statusCheckedAt?: string;
  /**
   * Which published status list that check read, by digest. Content-free: it is a hash
   * of a public document, never of a field value, so T-6 holds. It is what turns "this
   * tool acted on an old answer" from our assertion into the tool's own record.
   */
  statusHeadDigest?: string;
  /**
   * False when the tool acted without re-reading the status list since it last
   * changed. We cannot prevent that; recording it is what makes it detectable.
   */
  fresh?: boolean;
  /** Present on denials: why access was refused, in the creator's language. */
  reason?: string;
  at: string;
}

export type ReceiptLog = Receipt[];

const KNOWN_FIELDS = new Set<string>(ALL_FIELDS);

/**
 * Append a receipt.
 *
 * The field list is checked against the known field paths at runtime as well as in the
 * type system: the one way a value could leak into this log is a caller passing data
 * where a field name belongs, and that is worth catching rather than trusting.
 */
export function emitReceipt(log: ReceiptLog, receipt: Omit<Receipt, 'id' | 'at'>): Receipt {
  for (const field of receipt.fieldsAccessed) {
    if (!KNOWN_FIELDS.has(field)) throw new Error(`receipt field "${field}" is not a known field path`);
  }
  const entry: Receipt = { ...receipt, id: randomUUID(), at: new Date().toISOString() };
  log.push(entry);
  return entry;
}
