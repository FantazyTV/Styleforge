/**
 * Pica, the in-app companion: one pure function from the receipt stream to one state.
 *
 * The companion reports, it never decides (architecture/companion.md, design law 3).
 * Its only inputs are receipts and two counts the creator screen already shows, so
 * there is no second data path and no import from here reaches a verification result
 * (root CLAUDE.md, code rule 4).
 *
 * There are no timers. A state persists until another receipt lands, because the
 * companion is showing the last thing that actually happened rather than a mood.
 */
import type { Receipt, ReceiptType } from '../verifier/receipts.ts';

/**
 * Twelve of the thirteen states in `architecture/companion.md`. The thirteenth,
 * `translucent`, is not derivable here: the blindness it reports is the browser losing
 * the receipt stream, which only the browser can observe. `src/verifier/ui.html` sets
 * it directly when the stream drops, and this module deliberately cannot fake it.
 */
export type CompanionState =
  | 'nesting'
  | 'perched'
  | 'holding-out'
  | 'head-tilted'
  | 'trimming'
  | 'turned-away'
  | 'glancing'
  | 'carrying'
  | 'feather-dropped'
  | 'wings-closed'
  | 'agitated'
  | 'braced';

/** The receipt a state came from, so any state on screen traces back to its cause. */
export interface StateCause {
  receiptId: string;
  type: ReceiptType;
  at: string;
}

export interface CompanionView {
  state: CompanionState;
  /** The posture, named for the creator rather than for the state machine. */
  posture: string;
  /** What this tells the creator. Field names at most, never a field value. */
  tells: string;
  /** Absent only on the two idle states, which are the absence of an event. */
  because?: StateCause;
}

export interface CompanionInput {
  /** Newest first, exactly as `Session.snapshot()` serialises the log. */
  receipts: readonly Receipt[];
  activePasses: number;
  pendingRequests: number;
  /**
   * True when one of those pending requests is an app asking, for the first time, under
   * a purpose that would unlock the creator's contact details. Already a boolean when it
   * arrives: the caller reduces the shape, so no field path or purpose crosses into this
   * module (`src/companion/CLAUDE.md`, rules 1 and 4).
   */
  unfamiliarAsk?: boolean;
}

/**
 * Receipt types that resolve an earlier state rather than creating one. Approving or
 * rejecting an inbox proposal means the companion is no longer carrying anything, so
 * it returns to rest instead of holding the proposal's posture forever.
 */
const RESOLVING: ReadonlySet<ReceiptType> = new Set(['write-approved', 'write-rejected']);

/** Posture and copy per state. Kept beside the mapping so a new state cannot ship mute. */
const COPY: Record<CompanionState, { posture: string; tells: string }> = {
  nesting: { posture: 'Nesting, settled', tells: 'Nobody holds access right now.' },
  perched: { posture: 'Perched, watching', tells: 'Someone can read. Nothing is reading.' },
  'holding-out': {
    posture: 'Head up, request held out',
    tells: 'A decision is waiting for you.',
  },
  'head-tilted': {
    posture: 'Head tilted, request held out',
    tells:
      'A decision is waiting for you. This app has not asked for this reason before, and this ' +
      'reason is the one that would hand over your contact details.',
  },
  trimming: { posture: 'Trimming', tells: 'You granted less than was asked for.' },
  'turned-away': { posture: 'Turns away', tells: 'Nothing was granted.' },
  glancing: { posture: 'Glances toward the reader', tells: 'A read just happened.' },
  carrying: {
    posture: 'Carries something to the nest',
    tells: 'Something wants to become memory. It is not memory yet.',
  },
  'feather-dropped': {
    posture: 'A feather drops, settles',
    tells: 'Access ended without you doing anything.',
  },
  'wings-closed': { posture: 'Wings close, sharp', tells: 'Access ended.' },
  agitated: {
    posture: 'Agitated, marked',
    tells: 'Someone used your terms without re-checking whether you had taken them back.',
  },
  braced: {
    posture: 'Braced',
    tells: 'Something tried to ask for more than it was granted.',
  },
};

/**
 * Derive the companion's state.
 *
 * Precedence is deliberate. A request awaiting a decision is a live obligation on the
 * creator, so it outranks any event that already finished. Everything below it is the
 * newest receipt, with one exception noted inline: no scoring, no scanning back for a
 * more interesting entry, so the state on screen is a row the creator can point at.
 */
export function companionState(input: CompanionInput): CompanionView {
  // A pending request outranks anything that already finished, and an unfamiliar ask
  // outranks an ordinary one: it is the same obligation with a reason to look twice. The
  // companion still only reports. Nothing here narrows, denies or delays the request
  // (`src/companion/CLAUDE.md`, rule 5).
  if (input.pendingRequests > 0) return view(input.unfamiliarAsk ? 'head-tilted' : 'holding-out');

  const latest = input.receipts[0];
  if (!latest || RESOLVING.has(latest.type)) {
    return view(input.activePasses > 0 ? 'perched' : 'nesting');
  }

  // The verifier checks a pass the instant it is granted, so a grant is always chased
  // by a read of its own pass. The creator's action is the grant; that read is only the
  // machine agreeing with it. Reporting the read would bury the one state that says the
  // creator narrowed the ask, so the grant wins this one pairing and nothing else does.
  const previous = input.receipts[1];
  const cause =
    latest.type === 'read' && previous?.type === 'pass-granted' && previous.passId === latest.passId
      ? previous
      : latest;

  return view(stateFor(cause), cause);
}

/**
 * One receipt to one state.
 *
 * `denied` and `revocation` share `wings-closed` because they are the same fact from
 * the two ends of the demo: the creator ended access, and the verifier found out. The
 * refusal's own reason is carried through, so a denial for some other cause (an
 * unreachable revocation list, a credential that would not verify) is never narrated
 * as something the creator did.
 */
function stateFor(receipt: Receipt): CompanionState {
  switch (receipt.type) {
    case 'pass-granted':
      return receipt.narrowed ? 'trimming' : 'perched';
    case 'read':
      return 'glancing';
    case 'request-denied':
      return 'turned-away';
    case 'write-proposed':
      return 'carrying';
    case 'pass-lapsed':
      return 'feather-dropped';
    case 'revocation':
    case 'denied':
      return 'wings-closed';
    case 'stale-check':
      return 'agitated';
    case 'escalation-refused':
      return 'braced';
    // `write-approved` and `write-rejected` are filtered by RESOLVING before this runs.
    default:
      return 'perched';
  }
}

function view(state: CompanionState, cause?: Receipt): CompanionView {
  const { posture, tells } = COPY[state];
  return {
    state,
    posture,
    // A refusal explains itself in the verifier's own words rather than in ours.
    tells: state === 'wings-closed' && cause?.reason ? cause.reason : tells,
    because: cause ? { receiptId: cause.id, type: cause.type, at: cause.at } : undefined,
  };
}
