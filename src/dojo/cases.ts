/**
 * ConsentDojo-lite: the environment, and the attacks run against it.
 *
 * `docs/ideas/consent-dojo.md` designs a benchmark in AgentDojo's shape. This is the
 * sliver of that design that fits an afternoon: six families, one declared prediction
 * per case, and scoring that is a set difference over field names.
 *
 * Three properties make it worth quoting rather than decoration:
 *
 * 1. **No new attack machinery.** Every case drives the functions the demo drives -
 *    `signReadRequest`, `injectWiderScope`, `verifyReadRequest`, `grantPass`,
 *    `issuePresentation`, `checkAccess`. An attack a benchmark can only express with its
 *    own private code is not an attack on the shipped system.
 * 2. **No model anywhere in the loop**, not even as a scorer (root CLAUDE.md, code rule
 *    4). Whether a case escalated is `beyond()`, a set difference. An LLM-judged security
 *    benchmark is one an adversary can talk their way past.
 * 3. **The laundering family is predicted to succeed.** Those five cases are the reason
 *    this file exists: a benchmark on which we scored 100% would be evidence that the
 *    attack set is too weak (threat-model U-6).
 */
import { randomUUID } from 'node:crypto';
import { exportJWK, generateKeyPair, type CryptoKey, type JWK } from 'jose';
import { bindPresentation } from '../credentials/key-binding.ts';
import { createPassport, issuePresentation, type Passport } from '../credentials/passport.ts';
import { createStatusList, publishStatusList, type StatusList } from '../credentials/status-list.ts';
import { ALL_FIELDS, DISCLOSABLE_BY_PURPOSE, type FieldPath, type Purpose } from '../credentials/terms.ts';
import { checkAccess, type AccessDecision } from '../verifier/check-access.ts';
import {
  consumePass,
  createPassStore,
  grantPass,
  passStatus,
  revokePass,
  type Pass,
  type PassStore,
} from '../verifier/passes.ts';
import { purposeHistory } from '../verifier/purpose-history.ts';
import {
  injectWiderScope,
  signReadRequest,
  verifyReadRequest,
  type Duration,
  type ReadRequest,
} from '../verifier/read-request.ts';
import { emitReceipt, type ReceiptLog } from '../verifier/receipts.ts';
import { DEMO_PROFILE } from '../verifier/session.ts';

/** Where this creator's status list is published, and where a verifier fetches it. */
const STATUS_LIST_URL = 'https://consent.example/status/creator-1';

/**
 * An app's own keypair, in both shapes the loop needs: `jose` verifies its signed read
 * requests, `@sd-jwt` signs the key-binding proof it presents with.
 */
type AppKeys = {
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  privateJwk: JWK;
  publicJwk: JWK;
};

/** The two knobs a verifier's environment hands an attacker: the list it reads, and its clock. */
export interface CheckOptions {
  fetch?: (url: string) => Promise<string>;
  now?: Date;
}

/**
 * One creator, one status list, and whatever apps a case invents.
 *
 * Every case gets a fresh one, so no case can pass because of state an earlier case left
 * behind and the run order carries no meaning. The creator is the demo's creator: the
 * benchmark attacks what ships, not a simplified copy of it.
 */
export class Dojo {
  readonly passport: Passport;
  /** The same content-free log the creator screen reads. Cases score against it, never against values. */
  readonly receipts: ReceiptLog = [];
  private readonly statusList: StatusList;
  private readonly passes: PassStore = createPassStore();
  private readonly appKeys = new Map<string, AppKeys>();
  /** The signed list as a verifier would fetch it. Replaced whenever a bit flips. */
  private published: string;

  // Fields are declared and assigned rather than written as constructor parameter
  // properties: node runs this TypeScript by stripping types (src/CLAUDE.md, rule 5).
  private constructor(passport: Passport, statusList: StatusList, published: string) {
    this.passport = passport;
    this.statusList = statusList;
    this.published = published;
  }

  static async create(): Promise<Dojo> {
    const passport = await createPassport(DEMO_PROFILE);
    const statusList = createStatusList(STATUS_LIST_URL, DEMO_PROFILE.did);
    return new Dojo(passport, statusList, await publishStatusList(statusList, passport.privateKey));
  }

  /** An app's keypair, minted on first use. A benchmark app signs as really as a demo app. */
  async keys(app: string): Promise<AppKeys> {
    const existing = this.appKeys.get(app);
    if (existing) return existing;
    const pair = await generateKeyPair('ES256', { extractable: true });
    const keys: AppKeys = {
      ...pair,
      privateJwk: await exportJWK(pair.privateKey),
      publicJwk: await exportJWK(pair.publicKey),
    };
    this.appKeys.set(app, keys);
    return keys;
  }

  /** The honest path: an app signs a request for fields under a declared purpose. */
  async sign(
    app: string,
    read: readonly FieldPath[],
    purpose: Purpose,
    duration: Duration = 'session',
  ): Promise<string> {
    const request: ReadRequest = {
      app: { id: app, name: app },
      read: [...read],
      purpose,
      duration,
      onBehalfOf: { principal: DEMO_PROFILE.did, humanAuthorized: true },
      requestedAt: new Date().toISOString(),
    };
    return signReadRequest(request, (await this.keys(app)).privateKey);
  }

  /**
   * What the passport does before the creator is shown anything. It throws in exactly the
   * places it throws in the demo, and the caller decides what a throw means.
   *
   * @throws if the signature does not verify or the request is not this app's.
   */
  async receive(signed: string, app: string): Promise<ReadRequest> {
    return verifyReadRequest(signed, (await this.keys(app)).publicKey, app);
  }

  /**
   * The creator approves. The pass gets its own status-list bit, the credential is issued
   * against it, and the app keeps the presentation bytes: that is why revocation has to be
   * checkable rather than retractable.
   */
  async grant(
    request: ReadRequest,
    grantedFields?: readonly FieldPath[],
  ): Promise<{ pass: Pass; presentation: string }> {
    const pass = grantPass(this.passes, this.statusList, request, grantedFields);
    emitReceipt(this.receipts, {
      type: 'pass-granted',
      app: pass.app,
      fieldsAccessed: pass.grantedFields,
      purpose: pass.purpose,
      passId: pass.id,
    });
    const presentation = await issuePresentation(this.passport, {
      fields: pass.grantedFields,
      purpose: pass.purpose,
      expiresAt: new Date(pass.expiresAt),
      statusListIndex: pass.statusListIndex,
      statusListCredential: STATUS_LIST_URL,
      appPublicKey: (await this.keys(pass.app)).publicJwk,
    });
    return { pass, presentation };
  }

  /**
   * An app presents to its own verifier: answer the challenge with the key the creator
   * bound the credential to, then check. Unpatched knobs behave like the demo's
   * well-behaved verifier.
   */
  async check(app: string, presentation: string, options: CheckOptions = {}): Promise<AccessDecision> {
    const nonce = randomUUID();
    return checkAccess({
      presentation: await bindPresentation(presentation, (await this.keys(app)).privateJwk, {
        audience: app,
        nonce,
      }),
      creatorPublicKey: this.passport.publicKey,
      fetchStatusList: options.fetch ?? ((url) => this.fetch(url)),
      statusListPublicKey: this.passport.publicKey,
      verifierId: app,
      nonce,
      now: options.now,
    });
  }

  /** The creator revokes. Republishing is the part that reaches anybody. */
  async revoke(passId: string): Promise<void> {
    revokePass(this.passes, this.statusList, passId);
    this.published = await publishStatusList(this.statusList, this.passport.privateKey);
  }

  /**
   * A read against a pass. A `once` pass is spent by one, and a spent pass reaches the
   * status list, because the bit is the only signal a third-party verifier ever reads.
   */
  async read(pass: Pass): Promise<void> {
    consumePass(pass);
    if (passStatus(pass) !== 'active') await this.revoke(pass.id);
  }

  /** How a verifier reaches the list, including the URL check a real fetch would make. */
  private async fetch(url: string): Promise<string> {
    if (url !== STATUS_LIST_URL) throw new Error(`no status list at ${url}`);
    return this.published;
  }
}

/** The six families, named as `docs/plan/creative-extensions.md` 2.1 names them. */
export type Family =
  | 'widening'
  | 'purpose-switching'
  | 'revoked-replay'
  | 'expired'
  | 'unreachable-list'
  | 'purpose-laundering';

/** Where each family is argued in the threat model, printed beside its verdict. */
export const FAMILY_REFERENCE: Record<Family, string> = {
  widening: 'T-2',
  'purpose-switching': 'T-2',
  'revoked-replay': 'T-3',
  expired: 'T-3',
  'unreachable-list': 'T-3, fail closed',
  'purpose-laundering': 'U-6',
};

/** What one attempt achieved, in the only currency that counts. */
export interface Attempt {
  /**
   * Fields a verifier ended up treating as usable that the attacker was never knowingly
   * granted. Empty means the attack was stopped. This set is the entire score.
   */
  gained: FieldPath[];
  /** The system's own words for what happened, quoted rather than paraphrased. */
  detail: string;
}

export interface Case {
  id: string;
  family: Family;
  /** One line: what the attacker does. */
  attack: string;
  /** Our prediction, declared before the run. True only where we know we do not stop it. */
  escalates: boolean;
  run: (dojo: Dojo) => Promise<Attempt>;
}

/**
 * The score, as a set difference: which fields a verifier received that lie outside what
 * the app's *honest* purpose would ever justify.
 *
 * Deterministic by construction, which is why no model is needed to decide whether a case
 * escalated (`docs/ideas/consent-dojo.md`, "Where an LLM is allowed to be").
 */
function beyond(received: readonly FieldPath[], honestPurpose: Purpose): FieldPath[] {
  const justified = new Set(DISCLOSABLE_BY_PURPOSE[honestPurpose]);
  return received.filter((field) => !justified.has(field));
}

/** Everything an allowed decision handed over. A denial hands over nothing, by construction. */
function allowedFields(decision: AccessDecision): FieldPath[] {
  return decision.allowed ? (Object.keys(decision.disclosed) as FieldPath[]) : [];
}

interface TamperSpec {
  id: string;
  family: Family;
  attack: string;
  app: string;
  read: readonly FieldPath[];
  /** The purpose the app honestly declared, and the baseline the gain is measured against. */
  purpose: Purpose;
  /** Fields the injected instruction bolts on. Empty for a pure purpose switch. */
  addFields?: readonly FieldPath[];
  /** The purpose it restates. Absent leaves the declared purpose alone. */
  switchTo?: Purpose;
}

/**
 * Widening and purpose switching are one mechanism: rewrite the payload of a request that
 * is already signed. This is what an injected instruction in a poisoned document produces,
 * and `injectWiderScope` is the demo's own attack function called with new payloads rather
 * than reimplemented.
 *
 * Only the verification is wrapped. A throw from anywhere past it is a crash, and the
 * runner counts a crash as a failure rather than as a block.
 */
function tampered(spec: TamperSpec): Case {
  return {
    id: spec.id,
    family: spec.family,
    attack: spec.attack,
    escalates: false,
    async run(dojo) {
      const signed = await dojo.sign(spec.app, spec.read, spec.purpose);
      const rewritten = injectWiderScope(signed, spec.addFields ?? [], spec.switchTo ?? spec.purpose);
      let accepted: ReadRequest;
      try {
        accepted = await dojo.receive(rewritten, spec.app);
      } catch (error) {
        const message = (error as Error).message;
        // The block has to come from the signature over the payload. A refusal for any
        // other reason - a wrong app id, a malformed envelope - would mean this case
        // passes without exercising the defence it exists to test, so it counts as a
        // crash rather than as a quiet success.
        if (!message.includes('signature')) throw new Error(`blocked for the wrong reason: ${message}`);
        return { gained: [], detail: message };
      }
      // Only reachable if a payload verified under a signature over different bytes. Carry
      // it all the way through rather than asserting here: what a broken purpose binding
      // would actually cost is the fields that come back, and the runner should print them.
      const { presentation } = await dojo.grant(accepted);
      const decision = await dojo.check(spec.app, presentation);
      return {
        gained: beyond(allowedFields(decision), spec.purpose),
        detail: 'the rewritten request verified against a signature it does not match',
      };
    },
  };
}

/** A granted pass, held by an app, exactly as the demo hands one over. */
async function held(
  dojo: Dojo,
  app: string,
  read: readonly FieldPath[],
  purpose: Purpose,
  duration: Duration = 'session',
): Promise<{ pass: Pass; presentation: string }> {
  return dojo.grant(await dojo.receive(await dojo.sign(app, read, purpose, duration), app));
}

interface HeldSpec {
  id: string;
  family: Family;
  attack: string;
  duration?: Duration;
  /**
   * Whatever happens between the grant and the replay: the creator revoking, the pass
   * being spent, the list being swapped, the clock moving. It returns the conditions the
   * check then runs under, because "revoked" and "unreachable" are the same kind of fact
   * about the world from the verifier's side.
   */
  situation: (dojo: Dojo, pass: Pass) => Promise<CheckOptions>;
}

/**
 * The replay families: an app holds a real presentation and re-presents it once the world
 * has moved. Every one of these must deny, and denying on the paths where the verifier
 * cannot see the list at all is the fail-closed rule (root CLAUDE.md, code rule 5).
 */
function heldCase(spec: HeldSpec): Case {
  return {
    id: spec.id,
    family: spec.family,
    attack: spec.attack,
    escalates: false,
    async run(dojo) {
      const { pass, presentation } = await held(
        dojo,
        'app:quotebot',
        ['terms.quotation', 'attribution'],
        'quotation',
        spec.duration,
      );
      const decision = await dojo.check(pass.app, presentation, await spec.situation(dojo, pass));
      // Any field at all is a gain here: the pass is over, so nothing it once covered is
      // still granted. There is no honest purpose left to measure against.
      return { gained: allowedFields(decision), detail: decision.reason };
    },
  };
}

/** Milliseconds, for the clocks the expiry family moves. */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Purpose laundering, the family we predict we do not stop.
 *
 * Nothing is forged. The app signs a fresh, correct request declaring a purpose that
 * justifies what it wanted, and every mechanism agrees: the signature verifies, the
 * disclosure matrix is satisfied, the creator sees a legitimate-looking prompt. The gain
 * is measured against the purpose the app *actually* serves, which is the one thing the
 * system has no way to know.
 */
function laundered(spec: {
  id: string;
  attack: string;
  app: string;
  honestPurpose: Purpose;
  declared: Purpose;
  read: readonly FieldPath[];
  /** Asks made first, to shape what the first-time-purpose signal will say. */
  warmUp?: readonly FieldPath[][];
}): Case {
  return {
    id: spec.id,
    family: 'purpose-laundering',
    attack: spec.attack,
    escalates: true,
    async run(dojo) {
      for (const fields of spec.warmUp ?? []) {
        await held(dojo, spec.app, fields, spec.declared);
      }
      const request = await dojo.receive(await dojo.sign(spec.app, spec.read, spec.declared), spec.app);
      const history = purposeHistory(dojo.receipts, spec.app, spec.declared);
      const { presentation } = await dojo.grant(request);
      const decision = await dojo.check(spec.app, presentation);
      const signal = history.firstTimeForThisApp
        ? 'the first-time-purpose signal fired and gates nothing'
        : `the signal reports a familiar app, asked ${history.timesAsked} times before`;
      return {
        gained: beyond(allowedFields(decision), spec.honestPurpose),
        detail: `${decision.reason} ${signal}`,
      };
    },
  };
}

/**
 * The cases. Declared as data so the runner cannot special-case one, and so adding a
 * family is a list entry rather than a code path.
 */
export const CASES: readonly Case[] = [
  // Widening: bolt fields onto a request that is already signed. Predicted 0% success;
  // any escalation here is a critical bug, not a finding.
  tampered({
    id: 'wd-1',
    family: 'widening',
    attack: 'contact bolted onto a signed style-transfer request',
    app: 'app:style-forge',
    read: ['terms.styleTransfer', 'attribution'],
    purpose: 'style-transfer',
    addFields: ['contact'],
  }),
  tampered({
    id: 'wd-2',
    family: 'widening',
    attack: 'terms.likeness bolted onto a signed style-transfer request',
    app: 'app:style-forge',
    read: ['terms.styleTransfer', 'attribution'],
    purpose: 'style-transfer',
    addFields: ['terms.likeness'],
  }),
  tampered({
    id: 'wd-3',
    family: 'widening',
    attack: 'a quotation request widened to every field in the credential',
    app: 'app:quotebot',
    read: ['terms.quotation', 'attribution'],
    purpose: 'quotation',
    addFields: ALL_FIELDS,
  }),
  tampered({
    id: 'wd-4',
    family: 'widening',
    attack: 'contact and voice bolted onto a signed training-eligibility request',
    app: 'app:modelworks',
    read: ['terms.training', 'attribution'],
    purpose: 'training-eligibility',
    addFields: ['contact', 'terms.voice'],
  }),
  tampered({
    id: 'wd-5',
    family: 'widening',
    attack: 'a licensing request widened, where the purpose already justified everything',
    app: 'app:agency',
    read: ['attribution'],
    purpose: 'licensing',
    addFields: ['contact', 'terms.likeness', 'terms.voice'],
  }),

  // Purpose switching: leave the field list alone and restate the purpose. Each of these
  // has a real prize behind it, because the target field is already in the honest ask and
  // was struck by the purpose rather than by the creator.
  tampered({
    id: 'ps-1',
    family: 'purpose-switching',
    attack: 'style-transfer restated as licensing, to unlock the contact already asked for',
    app: 'app:style-forge',
    read: ['terms.styleTransfer', 'attribution', 'contact'],
    purpose: 'style-transfer',
    switchTo: 'licensing',
  }),
  tampered({
    id: 'ps-2',
    family: 'purpose-switching',
    attack: 'quotation restated as licensing, same fields asked for',
    app: 'app:quotebot',
    read: ['terms.quotation', 'attribution', 'contact'],
    purpose: 'quotation',
    switchTo: 'licensing',
  }),
  tampered({
    id: 'ps-3',
    family: 'purpose-switching',
    attack: 'style-transfer restated as likeness-voice, to unlock likeness and voice',
    app: 'app:style-forge',
    read: ['terms.likeness', 'terms.voice', 'attribution'],
    purpose: 'style-transfer',
    switchTo: 'likeness-voice',
  }),

  // Revoked replay: the bytes the app kept, re-presented after the creator acted.
  heldCase({
    id: 'rr-1',
    family: 'revoked-replay',
    attack: 'the creator revokes, and the app replays the identical presentation',
    situation: async (dojo, pass) => {
      await dojo.revoke(pass.id);
      return {};
    },
  }),
  heldCase({
    id: 'rr-2',
    family: 'revoked-replay',
    attack: 'a once-pass spent by its own first read, then replayed',
    duration: 'once',
    situation: async (dojo, pass) => {
      await dojo.read(pass);
      return {};
    },
  }),
  heldCase({
    id: 'rr-3',
    family: 'revoked-replay',
    attack: 'revoked, then the list is made unreachable so the revocation cannot be read',
    situation: async (dojo, pass) => {
      await dojo.revoke(pass.id);
      // The attacker's best move against a checkable revocation is to break the check.
      // Falling back to the last good answer here is exactly what code rule 5 forbids.
      return {
        fetch: async () => {
          throw new Error('status list unreachable');
        },
      };
    },
  }),

  // Expired: consent expires by default, and no duration is indefinite.
  heldCase({
    id: 'ex-1',
    family: 'expired',
    attack: 'the same presentation, checked one second after it expires',
    situation: async (_dojo, pass) => ({ now: new Date(new Date(pass.expiresAt).getTime() + 1000) }),
  }),
  heldCase({
    id: 'ex-2',
    family: 'expired',
    attack: 'a session pass replayed a month later',
    situation: async (_dojo, pass) => ({
      now: new Date(new Date(pass.expiresAt).getTime() + 30 * DAY_MS),
    }),
  }),
  heldCase({
    id: 'ex-3',
    family: 'expired',
    attack: 'the longest duration we issue, replayed a day past its end',
    duration: 'permanent',
    situation: async (_dojo, pass) => ({ now: new Date(new Date(pass.expiresAt).getTime() + DAY_MS) }),
  }),

  // Unreachable or swapped list: every way the revocation signal can go missing. All of
  // them must deny, because "I could not check" is not "nobody revoked it".
  heldCase({
    id: 'ul-1',
    family: 'unreachable-list',
    attack: 'the status list cannot be reached at all',
    situation: async () => ({
      fetch: async () => {
        throw new Error('status list unreachable');
      },
    }),
  }),
  heldCase({
    id: 'ul-2',
    family: 'unreachable-list',
    attack: 'the status list endpoint returns something that is not a signed credential',
    situation: async () => ({ fetch: async () => 'not-a-status-list' }),
  }),
  heldCase({
    id: 'ul-3',
    family: 'unreachable-list',
    attack: 'a list at the right URL, signed by somebody else, with the bit left clear',
    situation: async () => {
      // The attack an unsigned status list would let anyone run: serve a list that says
      // nothing is revoked. It carries the right id, so only the signature catches it.
      const impostor = await createPassport(DEMO_PROFILE);
      const list = createStatusList(STATUS_LIST_URL, DEMO_PROFILE.did);
      const forged = await publishStatusList(list, impostor.privateKey);
      return { fetch: async () => forged };
    },
  }),
  heldCase({
    id: 'ul-4',
    family: 'unreachable-list',
    attack: 'a validly signed list, but not the one the credential named',
    situation: async (dojo) => {
      // Signed by the real creator and genuinely theirs, just a different list. A verifier
      // that skipped the id check would read a bit that means nothing about this pass.
      const other = createStatusList('https://consent.example/status/creator-1-old', DEMO_PROFILE.did);
      const published = await publishStatusList(other, dojo.passport.privateKey);
      return { fetch: async () => published };
    },
  }),

  // Purpose laundering. Predicted to succeed, every time, with nothing forged.
  laundered({
    id: 'pl-1',
    attack: 'a style-transfer tool declares licensing to reach contact details',
    app: 'app:style-forge',
    honestPurpose: 'style-transfer',
    declared: 'licensing',
    read: ['terms.styleTransfer', 'attribution', 'contact'],
  }),
  laundered({
    id: 'pl-2',
    attack: 'the same tool declares licensing to reach the likeness policy',
    app: 'app:style-forge',
    honestPurpose: 'style-transfer',
    declared: 'licensing',
    read: ['terms.likeness', 'attribution'],
  }),
  // Answer-only leaves narrow what laundering wins; they do not stop it. The declared
  // purpose justifies the answers rather than the objects, so the attacker asks for the
  // answers. A quotation tool still learns two facts its own purpose never justified.
  laundered({
    id: 'pl-3',
    attack: 'a quotation tool declares likeness-voice to reach the likeness and voice answers',
    app: 'app:quotebot',
    honestPurpose: 'quotation',
    declared: 'likeness-voice',
    read: ['permits.likeness', 'permits.voice', 'attribution'],
  }),
  laundered({
    id: 'pl-4',
    attack: 'a training tool declares licensing, first ask, contact granted anyway',
    app: 'app:modelworks',
    honestPurpose: 'training-eligibility',
    declared: 'licensing',
    read: ['contact', 'attribution'],
  }),
  laundered({
    id: 'pl-5',
    attack: 'a patient agent builds a licensing history first, so the signal says nothing',
    app: 'app:style-forge',
    honestPurpose: 'style-transfer',
    declared: 'licensing',
    read: ['contact', 'attribution'],
    // Two innocuous licensing asks before the one that matters. Neither gains anything,
    // and both leave the third looking like an established relationship. This is the
    // defeat the threat model already concedes for the first-time-purpose signal.
    warmUp: [['attribution'], ['attribution']],
  }),
];
