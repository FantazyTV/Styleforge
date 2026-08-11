/**
 * What the receipt log already knows about an app and a purpose.
 *
 * U-6 is purpose laundering: an agent that wants `contact` declares `licensing`, the one
 * purpose our matrix says justifies it, and every check passes because nothing here can
 * verify intent. The creator is the whole defence, and the request card gives them
 * nothing to notice with. This gives them one fact they could not otherwise have: has
 * this app ever asked for this before, and what has it asked for instead.
 *
 * Display, not verification. Pure, no I/O, no crypto, and no authority over any
 * allow/deny answer (root CLAUDE.md, code rule 4). It reads the same content-free log
 * the creator screen already shows, so it can never surface a field value.
 */
import type { Purpose } from '../credentials/terms.ts';
import type { ReceiptLog, ReceiptType } from './receipts.ts';

/**
 * The two receipt types that mean an ask reached the creator and they answered it. A
 * read is not an ask, or a long-lived pass would inflate its own history; an escalation
 * never reached the creator at all. A request still pending has no receipt yet, so it is
 * correctly absent from its own history.
 */
const ASKS: ReadonlySet<ReceiptType> = new Set(['pass-granted', 'request-denied']);

export interface PurposeHistory {
  /** How many times this app has previously asked this creator for this purpose. */
  timesAsked: number;
  firstTimeForThisApp: boolean;
  /**
   * Every other purpose this app has appeared under, asks and reads alike. A first
   * `licensing` request from a tool with a long style-transfer history is a different
   * prompt from the fiftieth, and that history is the part worth showing.
   */
  otherPurposesUsed: Purpose[];
}

/** Derive an app's history with one purpose from the receipt log alone. */
export function purposeHistory(log: ReceiptLog, app: string, purpose: Purpose): PurposeHistory {
  let timesAsked = 0;
  const otherPurposes = new Set<Purpose>();
  for (const receipt of log) {
    if (receipt.app !== app || receipt.purpose === undefined) continue;
    if (receipt.purpose !== purpose) otherPurposes.add(receipt.purpose);
    else if (ASKS.has(receipt.type)) timesAsked += 1;
  }
  return {
    timesAsked,
    firstTimeForThisApp: timesAsked === 0,
    otherPurposesUsed: [...otherPurposes],
  };
}
