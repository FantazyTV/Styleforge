/**
 * The stubbed half: the passport's memory loop (`suggest:` -> inbox -> approve).
 *
 * Nothing here reaches a network. `egoist-cards` is a card-design backend with no
 * memory write, and we hold no credentials for a passport memory API, so this models
 * the loop rather than calling it (src/passport-client/CLAUDE.md, rule 3). The
 * vocabulary is Egoist's; the storage is a Map.
 *
 * What is *not* stubbed is the rule the loop exists to enforce: a proposal is inert
 * until the creator accepts it, and both steps leave a receipt. That part is real
 * regardless of where the bytes end up.
 */
import { randomUUID } from 'node:crypto';

/** A durable fact a tool inferred and would like to write. Not memory until accepted. */
export interface Proposal {
  id: string;
  app: string;
  /** The proposed fact, in the tool's own words. The creator has to be able to read it. */
  statement: string;
  proposedAt: string;
}

/** An accepted proposal. The only way an entry gets in here is the creator's approval. */
export interface Memory {
  id: string;
  app: string;
  statement: string;
  acceptedAt: string;
}

export interface Inbox {
  pending: Map<string, Proposal>;
  accepted: Memory[];
}

export function createInbox(): Inbox {
  return { pending: new Map(), accepted: [] };
}

/**
 * A tool proposes. This writes nothing to memory by construction: the proposal lands
 * in `pending` and the only exit from there is `resolveProposal`.
 */
export function propose(inbox: Inbox, app: string, statement: string): Proposal {
  const proposal: Proposal = {
    id: randomUUID(),
    app,
    statement,
    proposedAt: new Date().toISOString(),
  };
  inbox.pending.set(proposal.id, proposal);
  return proposal;
}

/**
 * The creator accepts or rejects. Rejection drops the proposal and leaves no trace in
 * memory; acceptance appends one entry carrying the app that proposed it, because an
 * inferred fact without provenance is a hallucination wearing a name badge
 * (architecture/threat-model.md, T-4).
 *
 * @throws if the proposal is unknown or already resolved.
 */
export function resolveProposal(
  inbox: Inbox,
  proposalId: string,
  accept: boolean,
): { proposal: Proposal; memory?: Memory } {
  const proposal = inbox.pending.get(proposalId);
  if (!proposal) throw new Error(`no pending proposal ${proposalId}`);
  inbox.pending.delete(proposalId);
  if (!accept) return { proposal };

  // STUB: the real call would write this statement to the creator's passport memory
  // over the passport API, scoped to the category the proposal names. We hold no
  // credential for that API, so the accepted entry stays in this process.
  const memory: Memory = {
    id: proposal.id,
    app: proposal.app,
    statement: proposal.statement,
    acceptedAt: new Date().toISOString(),
  };
  inbox.accepted.push(memory);
  return { proposal, memory };
}
