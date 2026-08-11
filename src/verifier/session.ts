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
import { generateKeyPair, type CryptoKey } from 'jose';
import { createPassport, issuePresentation, type Passport } from '../credentials/passport.ts';
import { createStatusList, publishStatusList, type StatusList } from '../credentials/status-list.ts';
import {
  DISCLOSABLE_BY_PURPOSE,
  PURPOSE_TEXT,
  type CreatorProfile,
  type FieldPath,
  type Purpose,
} from '../credentials/terms.ts';
import { readPublicProfile, type ProfileResult } from '../passport-client/cards-mcp.ts';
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
import { signReadRequest, verifyReadRequest, type Duration, type ReadRequest } from './read-request.ts';
import { emitReceipt, type Receipt, type ReceiptLog } from './receipts.ts';

/** Where this creator's status list is published, and where a verifier fetches it. */
const STATUS_LIST_URL = 'https://consent.example/status/creator-1';

/** The creator the demo runs as. Terms they would set once, at setup (Flow 1). */
const DEMO_PROFILE: CreatorProfile = {
  did: 'did:key:z6MkDemoCreator',
  card: 'ego.ist/i/demo_creator',
  terms: {
    training: { allowed: false, exceptions: [] },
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
}

/**
 * The four apps on the demo's buttons. StyleForge over-asks (contact is not justified
 * by style transfer, so the purpose strikes it before the creator ever sees it) and
 * Talent Agency asks for something its purpose *does* justify, which is what makes it
 * the app to use for the "Edit request" path.
 */
export const DEMO_APPS: readonly RequestingApp[] = [
  {
    id: 'app:style-forge',
    name: 'StyleForge',
    read: ['terms.styleTransfer', 'attribution', 'contact'],
    purpose: 'style-transfer',
    duration: 'session',
  },
  {
    id: 'app:modelworks',
    name: 'ModelWorks',
    read: ['terms.training', 'attribution'],
    purpose: 'training-eligibility',
    duration: 'session',
  },
  {
    id: 'app:quotebot',
    name: 'QuoteBot',
    read: ['terms.quotation', 'attribution'],
    purpose: 'quotation',
    duration: 'once',
  },
  {
    id: 'app:agency',
    name: 'Talent Agency',
    read: ['terms.styleTransfer', 'attribution', 'contact'],
    purpose: 'licensing',
    duration: 'session',
  },
];

/** An app's own signing keypair, so its read requests carry a signature we can check. */
type AppKeys = { privateKey: CryptoKey; publicKey: CryptoKey };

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
  pending: {
    id: string;
    app: string;
    appName: string;
    fields: RequestedField[];
    purpose: Purpose;
    purposeText: string;
    duration: Duration;
    requestedAt: string;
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
  }[];
  receipts: Receipt[];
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
  private cardLookup: (ProfileResult & { at: string }) | null = null;
  private nextRequestId = 1;

  private readonly passport: Passport;
  private readonly statusList: StatusList;
  private readonly passes: PassStore;
  /** The signed, published list as a verifier would fetch it. Replaced on every revocation. */
  private published: string;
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
    this.appKeys = appKeys;
    for (const app of DEMO_APPS) this.appNames.set(app.id, app.name);
  }

  static async create(): Promise<Session> {
    const passport = await createPassport(DEMO_PROFILE);
    const statusList = createStatusList(STATUS_LIST_URL, DEMO_PROFILE.did);
    const published = await publishStatusList(statusList, passport.privateKey);
    const appKeys = new Map<string, AppKeys>();
    for (const app of DEMO_APPS) {
      appKeys.set(app.id, await generateKeyPair('ES256', { extractable: true }));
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

    const pass = grantPass(this.passes, this.statusList, entry.request, grantedFields);
    this.receipt('pass-granted', pass);

    const presentation = await issuePresentation(this.passport, {
      fields: pass.grantedFields,
      purpose: pass.purpose,
      expiresAt: new Date(pass.expiresAt),
      statusListIndex: pass.statusListIndex,
      statusListCredential: STATUS_LIST_URL,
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
    const pass = this.passes.get(passId);

    const decision = await checkAccess({
      presentation: holder.presentation,
      creatorPublicKey: this.passport.publicKey,
      fetchStatusList: (url) => this.fetchStatusList(url),
      statusListPublicKey: this.passport.publicKey,
    });
    holder.decision = decision;
    holder.checkedAt = new Date().toISOString();

    if (pass) {
      // A check is a read, and a `once` pass is spent by one. Spending it has to reach
      // the status list, because the bit is the only signal a third-party verifier
      // reads: a pass that is "used up" only in our own map is not revoked at all.
      if (decision.allowed) consumePass(pass);
      if (passStatus(pass) !== 'active' && !pass.revoked) {
        revokePass(this.passes, this.statusList, pass.id);
        await this.republish();
      }
      this.receipt(decision.allowed ? 'read' : 'denied', pass, {
        statusCheckedAt: decision.statusCheckedAt,
        reason: decision.allowed ? undefined : decision.reason,
      });
    }
  }

  /**
   * The creator revokes. The bit flips, the list is republished, and every verifier
   * holding a presentation re-checks against it. The re-check is done here so the
   * demo needs one action rather than two; a verifier that skipped it would keep
   * acting on a stale answer, which is the honest limit recorded as U-1.
   *
   * @throws if the pass is unknown.
   */
  async revoke(passId: string): Promise<void> {
    const pass = revokePass(this.passes, this.statusList, passId);
    await this.republish();
    this.receipt('revocation', pass);
    for (const holder of this.held.values()) {
      if (holder.passId === passId) await this.check(holder.passId);
    }
  }

  /** Everything both screens draw. Values appear only where a verifier legitimately got them. */
  snapshot(): Snapshot {
    return {
      creator: { did: DEMO_PROFILE.did, card: DEMO_PROFILE.card, profile: DEMO_PROFILE },
      cardLookup: this.cardLookup,
      apps: DEMO_APPS,
      pending: [...this.pending.values()].map(({ id, request }) => ({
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
      })),
      passes: [...this.passes.values()].map((pass) => ({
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
          ...holder.decision!,
        })),
      receipts: [...this.receipts].reverse(),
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
  }

  /** Field names, never values (root CLAUDE.md, code rule 6). `emitReceipt` enforces it. */
  private receipt(
    type: Receipt['type'],
    pass: Pass,
    extra: { statusCheckedAt?: string; reason?: string } = {},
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
