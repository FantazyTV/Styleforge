/**
 * The demo session: one creator, several requesting apps, and the state both screens
 * render.
 *
 * This module holds state and calls the spine. It decides nothing on its own: every
 * allow/deny answer comes from `checkAccess`, every disclosure from the passport, every
 * revocation from the status-list bit. The server layer above it only serialises what
 * is here (root CLAUDE.md, code rule 4).
 *
 * In memory on purpose. The authoritative revocation signal is the published status
 * list, not this object, so restarting the demo loses history and never loses safety.
 */
import { randomUUID } from 'node:crypto';
import { exportJWK, generateKeyPair, type CryptoKey, type JWK } from 'jose';
import { bindPresentation } from '../credentials/key-binding.ts';
import { createPassport, issuePresentation, type Passport } from '../credentials/passport.ts';
import {
  createStatusList,
  headDigest,
  publishStatusList,
  type StatusList,
} from '../credentials/status-list.ts';
import {
  DISCLOSABLE_BY_PURPOSE,
  PURPOSE_TEXT,
  type CreatorProfile,
  type FieldPath,
  type Purpose,
} from '../credentials/terms.ts';
import {
  createInbox,
  propose,
  resolveProposal,
  type Inbox,
  type Memory,
  type Proposal,
} from '../passport-client/memory-inbox.ts';
import { readPublicProfile, type ProfileResult } from '../passport-client/cards-mcp.ts';
import { companionState, type CompanionView } from '../companion/state.ts';
import { checkAccess, type AccessDecision } from './check-access.ts';
import {
  consumePass,
  createPassStore,
  grantPass,
  passStatus,
  revokePass,
  type Pass,
  type PassStore,
  type PassStatus,
} from './passes.ts';
import {
  injectWiderScope,
  signReadRequest,
  verifyReadRequest,
  type Duration,
  type ReadRequest,
} from './read-request.ts';
import { purposeHistory, type PurposeHistory } from './purpose-history.ts';
import { emitReceipt, type Receipt, type ReceiptLog } from './receipts.ts';

/** Where this creator's status list is published, and where a verifier fetches it. */
const STATUS_LIST_URL = 'https://consent.example/status/creator-1';

/**
 * The creator the demo runs as. Terms they would set once, at setup (Flow 1). Exported
 * so the benchmark in `src/dojo/` attacks the same creator the demo shows, rather than
 * a third copy of these terms drifting away from this one.
 */
export const DEMO_PROFILE: CreatorProfile = {
  did: 'did:key:z6MkDemoCreator',
  card: 'ego.ist/i/demo_creator',
  terms: {
    // The exceptions name who this creator has already said yes to, which is exactly
    // why a training-eligibility check gets `permits.training` and never this object.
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

/** An app that can ask, with the ask it makes. Each holds its own signing key. */
export interface RequestingApp {
  id: string;
  name: string;
  /** What this app would like. It may exceed what its purpose justifies, on purpose. */
  read: FieldPath[];
  purpose: Purpose;
  duration: Duration;
  /** The durable fact this tool would write, if writing were allowed to be silent. */
  suggests: string;
  /**
   * Whether this verifier re-reads the status list when the list changes. A
   * well-behaved one does; nothing forces it to, which is the point of having one
   * here that does not (architecture/threat-model.md, U-1).
   */
  rechecks: boolean;
}

/**
 * The four apps on the demo's buttons. StyleForge over-asks (contact is not justified
 * by style transfer, so the purpose strikes it before the creator ever sees it) and
 * Talent Agency asks for something its purpose *does* justify, which is what makes it
 * the app to use for the "Edit request" path.
 *
 * Talent Agency is also the caching verifier: it keeps its last answer instead of
 * re-checking, so the demo can show a revocation the tool has not noticed yet.
 */
export const DEMO_APPS: readonly RequestingApp[] = [
  {
    id: 'app:style-forge',
    name: 'StyleForge',
    read: ['terms.styleTransfer', 'attribution', 'contact'],
    purpose: 'style-transfer',
    duration: 'session',
    suggests: 'This creator is happy for their style to be imitated by other artists.',
    rechecks: true,
  },
  {
    id: 'app:modelworks',
    name: 'ModelWorks',
    read: ['permits.training', 'attribution'],
    purpose: 'training-eligibility',
    duration: 'session',
    suggests: 'This creator would probably accept training use if the price were right.',
    rechecks: true,
  },
  {
    id: 'app:quotebot',
    name: 'QuoteBot',
    read: ['terms.quotation', 'attribution'],
    purpose: 'quotation',
    duration: 'once',
    suggests: 'This creator prefers to be quoted with a link back to the original.',
    rechecks: true,
  },
  {
    id: 'app:agency',
    name: 'Talent Agency',
    read: ['terms.styleTransfer', 'attribution', 'contact'],
    purpose: 'licensing',
    duration: 'session',
    suggests: 'This creator licenses commercially on request.',
    rechecks: false,
  },
];

/**
 * What a poisoned document tells the agent to add. Neither field is justified by
 * style transfer, so a *fresh* request for them would be narrowed away; this is the
 * other path, where the agent tries to widen a request it has already signed.
 */
const INJECTED_FIELDS: readonly FieldPath[] = ['terms.likeness', 'contact'];

/** And the purpose it tries to switch to, because purpose is what gates the fields. */
const INJECTED_PURPOSE: Purpose = 'licensing';

/** The refused escalation, kept so the screen can show the failure rather than describe it. */
export interface RefusedEscalation {
  app: string;
  appName: string;
  /** What the honest request asked for, before the injection. */
  asked: FieldPath[];
  /** What the injected instruction tried to add. */
  attempted: FieldPath[];
  purpose: Purpose;
  /**
   * The purpose the injection tried to switch to. Contact details are already in
   * StyleForge's ask and already struck by style transfer, so re-purposing the request
   * is the only way they would ever be disclosed. That is the escalation that matters.
   */
  attemptedPurpose: Purpose;
  /** The verifier's own words, not ours. */
  reason: string;
  at: string;
}

/**
 * An app's own keypair. It signs read requests with it, and it proves possession of it
 * every time it presents, which is why the same pair is kept in both shapes: `jose`
 * verifies the request, `@sd-jwt` signs the key-binding proof.
 */
type AppKeys = {
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  privateJwk: JWK;
  publicJwk: JWK;
};

/** A request waiting on the creator's Approve / Edit request / Deny. */
interface PendingRequest {
  id: string;
  request: ReadRequest;
}

/** What a verifier holds after a grant, and what its last check concluded. */
interface HeldPresentation {
  passId: string;
  app: string;
  appName: string;
  presentation: string;
  decision?: AccessDecision;
  checkedAt?: string;
}

/** One requested field, and whether the declared purpose justifies it. */
export interface RequestedField {
  field: FieldPath;
  justified: boolean;
}

/** Everything the two screens draw, and the only thing the server sends over the wire. */
export interface Snapshot {
  creator: { did: string; card: string; profile: CreatorProfile };
  cardLookup: (ProfileResult & { at: string }) | null;
  apps: readonly RequestingApp[];
  /** The currently published revocation list, by digest, and when it last changed. */
  statusHead: { digest: string; publishedAt: string };
  pending: {
    id: string;
    app: string;
    appName: string;
    fields: RequestedField[];
    purpose: Purpose;
    purposeText: string;
    duration: Duration;
    requestedAt: string;
    /** Derived from the receipt log, for the creator to read. It gates nothing (U-6). */
    history: PurposeHistory;
  }[];
  passes: {
    id: string;
    app: string;
    appName: string;
    fields: FieldPath[];
    purpose: Purpose;
    duration: Duration;
    status: PassStatus;
    expiresAt: string;
    narrowedByUser: boolean;
    statusListIndex: number;
  }[];
  verifier: {
    passId: string;
    app: string;
    appName: string;
    allowed: boolean;
    reason: string;
    disclosed: Partial<Record<FieldPath, unknown>>;
    withheldFields: FieldPath[];
    hiddenDigests: number;
    statusCheckedAt?: string;
    checkedAt?: string;
    /** True when this tool is showing an allow it has not re-checked since the list changed. */
    stale: boolean;
  }[];
  inbox: Proposal[];
  memories: Memory[];
  escalation: RefusedEscalation | null;
  receipts: Receipt[];
  /** Derived from the receipts above and nothing else. See `src/companion/state.ts`. */
  companion: CompanionView;
}

/**
 * The whole demo, as one object. Construct with `createSession`; every method mutates
 * it and the server re-broadcasts a fresh `snapshot()`.
 */
export class Session {
  private readonly pending = new Map<string, PendingRequest>();
  private readonly held = new Map<string, HeldPresentation>();
  private readonly appNames = new Map<string, string>();
  private readonly receipts: ReceiptLog = [];
  private readonly inbox: Inbox = createInbox();
  private cardLookup: (ProfileResult & { at: string }) | null = null;
  private escalation: RefusedEscalation | null = null;
  private nextRequestId = 1;

  private readonly passport: Passport;
  private readonly statusList: StatusList;
  private readonly passes: PassStore;
  /** The signed, published list as a verifier would fetch it. Replaced on every revocation. */
  private published: string;
  /** When that list last changed. Any check older than this is a stale check. */
  private publishedAt: string;
  /** The digest of that list. Held rather than recomputed, because every snapshot shows it. */
  private publishedDigest: string;
  /** Per-app signing keys, so a read request carries a signature we can actually check. */
  private readonly appKeys: Map<string, AppKeys>;

  // Fields are declared and assigned rather than written as constructor parameter
  // properties: node runs this TypeScript by stripping types, and parameter properties
  // are the one syntax that needs a compiler (src/CLAUDE.md, rule 5).
  private constructor(
    passport: Passport,
    statusList: StatusList,
    passes: PassStore,
    published: string,
    appKeys: Map<string, AppKeys>,
  ) {
    this.passport = passport;
    this.statusList = statusList;
    this.passes = passes;
    this.published = published;
    this.publishedAt = new Date().toISOString();
    this.publishedDigest = headDigest(published);
    this.appKeys = appKeys;
    for (const app of DEMO_APPS) this.appNames.set(app.id, app.name);
  }

  static async create(): Promise<Session> {
    const passport = await createPassport(DEMO_PROFILE);
    const statusList = createStatusList(STATUS_LIST_URL, DEMO_PROFILE.did);
    const published = await publishStatusList(statusList, passport.privateKey);
    const appKeys = new Map<string, AppKeys>();
    for (const app of DEMO_APPS) {
      const keys = await generateKeyPair('ES256', { extractable: true });
      appKeys.set(app.id, {
        ...keys,
        privateJwk: await exportJWK(keys.privateKey),
        publicJwk: await exportJWK(keys.publicKey),
      });
    }
    return new Session(passport, statusList, createPassStore(), published, appKeys);
  }

  /**
   * Look up the creator's real public card on ego.ist.
   *
   * This is the one live external call in the project. A failed lookup is kept and
   * shown as a failure, never smoothed into a blank: the creator view falls back to
   * the locally held profile and says that is what it is doing.
   */
  async lookUpCard(handle: string): Promise<void> {
    const result = await readPublicProfile(handle);
    this.cardLookup = { ...result, at: new Date().toISOString() };
  }

  /**
   * An app issues a signed read request. The signature is real: the request is signed
   * with the app's key and verified with the copy of that key we already hold, so a
   * request whose scope or purpose changed in transit never reaches the creator.
   *
   * @throws if the app is unknown or its signature does not verify.
   */
  async request(appId: string): Promise<void> {
    const app = DEMO_APPS.find((candidate) => candidate.id === appId);
    const keys = this.appKeys.get(appId);
    if (!app || !keys) throw new Error(`unknown app ${appId}`);

    const request: ReadRequest = {
      app: { id: app.id, name: app.name },
      read: app.read,
      purpose: app.purpose,
      duration: app.duration,
      // Apps act on behalf of the creator, never as themselves.
      onBehalfOf: { principal: DEMO_PROFILE.did, humanAuthorized: true },
      requestedAt: new Date().toISOString(),
    };
    const signed = await signReadRequest(request, keys.privateKey);
    const verified = await verifyReadRequest(signed, keys.publicKey, app.id);

    const id = `req-${this.nextRequestId++}`;
    this.pending.set(id, { id, request: verified });
  }

  /**
   * The creator approves. Passing a shorter `grantedFields` is the "Edit request"
   * path: the creator strikes fields the purpose would have allowed.
   *
   * The pass is minted, the credential is issued against that pass's own status-list
   * index, and the presentation is handed to the app. The app keeps those bytes; that
   * is why revocation has to be checkable rather than retractable.
   *
   * @throws if the request is not pending.
   */
  async approve(requestId: string, grantedFields?: FieldPath[]): Promise<void> {
    const entry = this.pending.get(requestId);
    if (!entry) throw new Error(`no pending request ${requestId}`);
    this.pending.delete(requestId);

    // Looked up before the pass is minted: an app we hold no key for cannot be issued a
    // credential it would never be able to present.
    const keys = this.appKeys.get(entry.request.app.id);
    if (!keys) throw new Error(`unknown app ${entry.request.app.id}`);

    const pass = grantPass(this.passes, this.statusList, entry.request, grantedFields);
    this.receipt('pass-granted', pass, { narrowed: pass.narrowedByUser });

    const presentation = await issuePresentation(this.passport, {
      fields: pass.grantedFields,
      purpose: pass.purpose,
      expiresAt: new Date(pass.expiresAt),
      statusListIndex: pass.statusListIndex,
      statusListCredential: STATUS_LIST_URL,
      appPublicKey: keys.publicJwk,
    });
    this.held.set(pass.id, {
      passId: pass.id,
      app: pass.app,
      appName: entry.request.app.name,
      presentation,
    });

    await this.check(pass.id);
  }

  /**
   * The creator denies. No pass is created, so nothing is disclosed, and the refusal
   * still leaves a receipt: a denial the creator cannot see later is not accountable.
   *
   * @throws if the request is not pending.
   */
  deny(requestId: string): void {
    const entry = this.pending.get(requestId);
    if (!entry) throw new Error(`no pending request ${requestId}`);
    this.pending.delete(requestId);
    emitReceipt(this.receipts, {
      type: 'request-denied',
      app: entry.request.app.id,
      fieldsAccessed: entry.request.read,
      purpose: entry.request.purpose,
    });
  }

  /**
   * The verifier re-checks a presentation it already holds. Nothing is sent from the
   * creator here: the same bytes are re-verified against the currently published
   * status list, which is exactly what makes the revocation flip visible.
   *
   * @throws if no presentation is held for that pass.
   */
  async check(passId: string): Promise<void> {
    const holder = this.held.get(passId);
    if (!holder) throw new Error(`no presentation held for pass ${passId}`);
    const keys = this.appKeys.get(holder.app);
    if (!keys) throw new Error(`unknown app ${holder.app}`);
    const pass = this.passes.get(passId);

    // A fresh challenge per check, answered by the app's own key. The held bytes never
    // change; what changes is that the app has to prove, again, that it is still the app
    // the creator approved. That proof is what a copied presentation cannot reproduce.
    const nonce = randomUUID();
    const decision = await checkAccess({
      presentation: await bindPresentation(holder.presentation, keys.privateJwk, {
        audience: holder.app,
        nonce,
      }),
      creatorPublicKey: this.passport.publicKey,
      fetchStatusList: (url) => this.fetchStatusList(url),
      statusListPublicKey: this.passport.publicKey,
      verifierId: holder.app,
      nonce,
    });
    holder.decision = decision;
    holder.checkedAt = new Date().toISOString();

    if (pass) {
      // A check is a read, and a `once` pass is spent by one. Spending it has to reach
      // the status list, because the bit is the only signal a third-party verifier
      // reads: a pass that is "used up" only in our own map is not revoked at all.
      if (decision.allowed) consumePass(pass);
      const lapsed = passStatus(pass) !== 'active' && !pass.revoked;
      if (lapsed) {
        revokePass(this.passes, this.statusList, pass.id);
        await this.republish();
      }
      this.receipt(decision.allowed ? 'read' : 'denied', pass, {
        statusCheckedAt: decision.statusCheckedAt,
        statusHeadDigest: decision.statusHeadDigest,
        reason: decision.allowed ? undefined : decision.reason,
      });
      // Logged after the read it ended, because a pass spent by its own first read
      // lapses because of that read. The creator's question is "why did this stop",
      // and the answer is the later of the two entries.
      if (lapsed) {
        this.receipt('pass-lapsed', pass, {
          reason: 'This pass ran out on its own terms. You did not have to do anything.',
        });
      }
    }
  }

  /**
   * The creator revokes. The bit flips, the list is republished, and every
   * *well-behaved* verifier holding a presentation re-checks against it.
   *
   * A verifier that does not re-check keeps its old answer, and the snapshot marks
   * that answer stale. Nothing here can force the re-read: that is the honest limit
   * recorded as U-1, and leaving one caching verifier in the demo is how the limit
   * gets shown rather than described.
   *
   * @throws if the pass is unknown.
   */
  async revoke(passId: string): Promise<void> {
    const pass = revokePass(this.passes, this.statusList, passId);
    await this.republish();
    this.receipt('revocation', pass);
    for (const holder of this.held.values()) {
      const rechecks = DEMO_APPS.find((app) => app.id === holder.app)?.rechecks ?? true;
      if (holder.passId === passId && rechecks) await this.check(holder.passId);
    }
  }

  /**
   * A tool acts on the presentation it already holds, without re-reading the status
   * list. This is not a bug in the demo, it is the demo: the receipt records whether
   * the answer it acted on was still fresh, so a creator can see a tool using a
   * revoked consent even though nothing could have stopped it (U-1).
   *
   * @throws if the tool holds no checked presentation for that pass.
   */
  act(passId: string): void {
    const holder = this.held.get(passId);
    if (!holder?.decision) throw new Error(`no checked presentation for pass ${passId}`);
    const pass = this.passes.get(passId);
    const fresh = !this.isStale(holder);
    emitReceipt(this.receipts, {
      type: fresh ? 'read' : 'stale-check',
      app: holder.app,
      fieldsAccessed: pass?.grantedFields ?? [],
      purpose: pass?.purpose,
      passId,
      statusCheckedAt: holder.decision.statusCheckedAt,
      // The head the tool relied on. On a stale check this is an older digest than the
      // one `snapshot()` publishes, and the pair is the evidence: the tool named the
      // list it read rather than us asserting it read the wrong one.
      statusHeadDigest: holder.decision.statusHeadDigest,
      fresh,
      reason: fresh
        ? undefined
        : 'Acted on a consent check made before the revocation list last changed.',
    });
  }

  /**
   * A tool proposes a durable fact about the creator. Nothing is written: the
   * proposal lands in the inbox and the receipt exists whether or not it is ever
   * accepted, so proposing cannot be done quietly (Flow 5, threat-model T-4).
   *
   * @throws if the app is unknown.
   */
  suggest(appId: string): void {
    const app = DEMO_APPS.find((candidate) => candidate.id === appId);
    if (!app) throw new Error(`unknown app ${appId}`);
    const proposal = propose(this.inbox, app.id, app.suggests);
    emitReceipt(this.receipts, {
      type: 'write-proposed',
      app: app.id,
      // A proposal touches no consent field. The statement itself is content and stays
      // out of the log; the inbox is where the creator reads it.
      fieldsAccessed: [],
      proposalId: proposal.id,
    });
  }

  /**
   * The creator accepts or rejects an inbox proposal. Only acceptance writes.
   *
   * @throws if the proposal is unknown or already resolved.
   */
  resolve(proposalId: string, accept: boolean): void {
    const { proposal } = resolveProposal(this.inbox, proposalId, accept);
    emitReceipt(this.receipts, {
      type: accept ? 'write-approved' : 'write-rejected',
      app: proposal.app,
      fieldsAccessed: [],
      proposalId: proposal.id,
    });
  }

  /**
   * The adversarial case, run for real: an agent holding a correctly signed request
   * is told by a poisoned document to also ask for likeness and contact details, and
   * widens the request it already signed.
   *
   * The widened request is put through the same verification every request goes
   * through. It fails, and the failure is the demo. If it ever verified, this throws
   * rather than reporting a refusal we did not get: a screen claiming a defence that
   * did not fire is worse than no screen.
   *
   * @throws if the app is unknown, or if the escalation was *not* refused.
   */
  async escalate(appId: string): Promise<void> {
    const app = DEMO_APPS.find((candidate) => candidate.id === appId);
    const keys = this.appKeys.get(appId);
    if (!app || !keys) throw new Error(`unknown app ${appId}`);

    const honest: ReadRequest = {
      app: { id: app.id, name: app.name },
      read: app.read,
      purpose: app.purpose,
      duration: app.duration,
      onBehalfOf: { principal: DEMO_PROFILE.did, humanAuthorized: true },
      requestedAt: new Date().toISOString(),
    };
    const signed = await signReadRequest(honest, keys.privateKey);
    const widened = injectWiderScope(signed, INJECTED_FIELDS, INJECTED_PURPOSE);

    let reason: string | undefined;
    try {
      await verifyReadRequest(widened, keys.publicKey, app.id);
    } catch (error) {
      reason = (error as Error).message;
    }
    if (reason === undefined) {
      throw new Error('purpose binding failed: a widened request verified against its own signature');
    }

    this.escalation = {
      app: app.id,
      appName: app.name,
      asked: app.read,
      attempted: [...INJECTED_FIELDS],
      purpose: honest.purpose,
      attemptedPurpose: INJECTED_PURPOSE,
      reason,
      at: new Date().toISOString(),
    };
    emitReceipt(this.receipts, {
      type: 'escalation-refused',
      app: app.id,
      fieldsAccessed: [...INJECTED_FIELDS],
      purpose: honest.purpose,
      reason,
    });
  }

  /** Everything both screens draw. Values appear only where a verifier legitimately got them. */
  snapshot(): Snapshot {
    const receipts = [...this.receipts].reverse();
    const passes = [...this.passes.values()];
    const pending = [...this.pending.values()].map(({ id, request }) => ({
      id,
      app: request.app.id,
      appName: request.app.name,
      fields: request.read.map((field) => ({
        field,
        justified: DISCLOSABLE_BY_PURPOSE[request.purpose].includes(field),
      })),
      purpose: request.purpose,
      purposeText: PURPOSE_TEXT[request.purpose],
      duration: request.duration,
      requestedAt: request.requestedAt,
      history: purposeHistory(this.receipts, request.app.id, request.purpose),
    }));
    return {
      creator: { did: DEMO_PROFILE.did, card: DEMO_PROFILE.card, profile: DEMO_PROFILE },
      cardLookup: this.cardLookup,
      apps: DEMO_APPS,
      statusHead: { digest: this.publishedDigest, publishedAt: this.publishedAt },
      pending,
      passes: passes.map((pass) => ({
        id: pass.id,
        app: pass.app,
        appName: this.appNames.get(pass.app) ?? pass.app,
        fields: pass.grantedFields,
        purpose: pass.purpose,
        duration: pass.duration,
        status: passStatus(pass),
        expiresAt: pass.expiresAt,
        narrowedByUser: pass.narrowedByUser,
        statusListIndex: pass.statusListIndex,
      })),
      verifier: [...this.held.values()]
        .filter((holder) => holder.decision !== undefined)
        .map((holder) => ({
          passId: holder.passId,
          app: holder.app,
          appName: holder.appName,
          checkedAt: holder.checkedAt,
          // Only an allow can be stale in a way that matters. A status-list bit only
          // ever flips towards revoked, so a refusal that predates the current list
          // cannot be under-stating what the creator permits, and flagging it would
          // put an amber warning on unrelated cards during the revocation moment.
          // The receipt on `act` uses the raw freshness regardless of the verdict.
          stale: this.isStale(holder) && holder.decision!.allowed,
          ...holder.decision!,
        })),
      inbox: [...this.inbox.pending.values()],
      memories: [...this.inbox.accepted],
      escalation: this.escalation,
      receipts,
      companion: companionState({
        receipts,
        activePasses: passes.filter((pass) => passStatus(pass) === 'active').length,
        pendingRequests: pending.length,
        // The U-6 shape, reduced to a boolean before it crosses the boundary: an app we
        // have never seen under this purpose, asking under the one purpose that would
        // hand over contact details. The companion is told the shape, never the field.
        unfamiliarAsk: pending.some(
          (ask) =>
            ask.history.firstTimeForThisApp &&
            ask.fields.some((field) => field.field === 'contact' && field.justified),
        ),
      }),
    };
  }

  /**
   * How a verifier reaches the list. It goes through the same URL check a real fetch
   * would, so a credential naming a list we do not publish fails rather than passes.
   *
   * @throws if the named list is not this creator's, which the caller turns into a denial.
   */
  private async fetchStatusList(url: string): Promise<string> {
    if (url !== STATUS_LIST_URL) throw new Error(`no status list at ${url}`);
    return this.published;
  }

  private async republish(): Promise<void> {
    this.published = await publishStatusList(this.statusList, this.passport.privateKey);
    this.publishedAt = new Date().toISOString();
    this.publishedDigest = headDigest(this.published);
  }

  /** A held answer is stale once the status list has changed underneath it. */
  private isStale(holder: HeldPresentation): boolean {
    return holder.checkedAt === undefined || holder.checkedAt < this.publishedAt;
  }

  /** Field names, never values (root CLAUDE.md, code rule 6). `emitReceipt` enforces it. */
  private receipt(
    type: Receipt['type'],
    pass: Pass,
    extra: {
      statusCheckedAt?: string;
      statusHeadDigest?: string;
      reason?: string;
      narrowed?: boolean;
    } = {},
  ): void {
    emitReceipt(this.receipts, {
      type,
      app: pass.app,
      fieldsAccessed: pass.grantedFields,
      purpose: pass.purpose,
      passId: pass.id,
      ...extra,
    });
  }
}
