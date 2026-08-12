/**
 * The creator's consent terms, the purposes a tool may declare, and the mapping
 * between the two.
 *
 * `architecture/data-model.md` holds the field-level disclosure matrix; this module
 * is the only place it exists in code (src/credentials/CLAUDE.md, rule 3). If the
 * matrix and this file disagree, one of them is a bug.
 */

/**
 * A leaf of the consent credential that a tool can ask for, in dotted form.
 *
 * `terms.*` are the full policy objects. `permits.*` are the plain yes/no answers
 * derived from them at issue time, so a purpose that only needs the answer can be
 * given the answer and nothing else.
 */
export type FieldPath =
  | 'terms.training'
  | 'terms.styleTransfer'
  | 'terms.likeness'
  | 'terms.voice'
  | 'terms.remix'
  | 'terms.quotation'
  | 'permits.training'
  | 'permits.likeness'
  | 'permits.voice'
  | 'attribution'
  | 'contact';

/** Every disclosable leaf. The verifier needs this to name what it did *not* receive. */
export const ALL_FIELDS: readonly FieldPath[] = [
  'terms.training',
  'terms.styleTransfer',
  'terms.likeness',
  'terms.voice',
  'terms.remix',
  'terms.quotation',
  'permits.training',
  'permits.likeness',
  'permits.voice',
  'attribution',
  'contact',
];

/** Why a tool says it is asking. Declared in the request and signed with it. */
export type Purpose =
  | 'style-transfer'
  | 'training-eligibility'
  | 'likeness-voice'
  | 'quotation'
  | 'licensing';

/**
 * The disclosure matrix: the most a purpose can ever justify seeing.
 * A request asking for more than its purpose justifies gets trimmed, never widened.
 *
 * A purpose that is a *question* gets the answer leaf and never the object behind it.
 * "May this be used to train a model" is answered by `permits.training`; the terms
 * object also carries the exceptions list, which names who the creator has already
 * said yes to, and no training-eligibility check has any business reading that.
 * Style transfer and quotation are not questions of this kind: one needs to know
 * whether attribution is required, the other how much may be quoted, so both keep the
 * object. Licensing is the conversation where all of it is on the table.
 */
export const DISCLOSABLE_BY_PURPOSE: Record<Purpose, readonly FieldPath[]> = {
  'style-transfer': ['terms.styleTransfer', 'attribution'],
  'training-eligibility': ['permits.training', 'attribution'],
  'likeness-voice': ['permits.likeness', 'permits.voice', 'attribution'],
  quotation: ['terms.quotation', 'attribution'],
  // The only purpose that justifies contact details, which is the point of having it.
  licensing: ALL_FIELDS,
};

/**
 * One pass covers one app, one category, one duration [Egoist]. The category is
 * the field that distinguishes the purpose, so that two different purposes can
 * never collapse into the same pass.
 */
export const PRIMARY_CATEGORY: Record<Purpose, FieldPath> = {
  'style-transfer': 'terms.styleTransfer',
  'training-eligibility': 'permits.training',
  'likeness-voice': 'permits.likeness',
  quotation: 'terms.quotation',
  // Licensing is the only purpose that reaches contact details, so contact names it.
  licensing: 'contact',
};

/** Plain-language purpose, for screens read by creators rather than engineers. */
export const PURPOSE_TEXT: Record<Purpose, string> = {
  'style-transfer': 'Check whether this work may be used for style transfer',
  'training-eligibility': 'Check whether this work may be used to train a model',
  'likeness-voice': "Check whether this creator's likeness or voice may be used",
  quotation: 'Check how much of this work may be quoted in an output',
  licensing: 'Contact the creator about licensing this work',
};

/** The terms themselves. Every leaf is individually disclosable. */
export interface ConsentTerms {
  training: { allowed: boolean; exceptions: string[] };
  styleTransfer: { allowed: boolean; attribution: 'required' | 'optional' };
  likeness: { allowed: boolean };
  voice: { allowed: boolean };
  remix: { allowed: boolean; commercial: boolean; shareAlike: boolean };
  quotation: { allowed: boolean; maxProportion: number };
}

/** Everything the creator states once, at setup. */
export interface CreatorProfile {
  did: string;
  /** Their real public card, e.g. `ego.ist/i/<handle>` [Egoist]. */
  card: string;
  terms: ConsentTerms;
  attribution: { name: string; url: string; required: boolean };
  contact: string;
}

/**
 * The terms that also carry a standalone yes/no answer.
 *
 * Only these three, because only these three are asked as questions: a purpose exists
 * that needs the answer and has no business reading the policy behind it. Style transfer
 * needs to know whether attribution is required and quotation needs the proportion, so
 * neither is answerable without its object and neither gets a leaf here. A term earns
 * one by appearing in `DISCLOSABLE_BY_PURPOSE` as an answer; a leaf nobody can be given
 * would only show up on screen as a permanently withheld row that means nothing.
 */
export const ANSWERABLE_TERMS = ['training', 'likeness', 'voice'] as const;

/**
 * The answers, computed from the terms themselves.
 *
 * Derived at issue time and signed alongside the objects they summarise, which is what
 * makes them disclosable on their own. This is **not** predicate disclosure and must
 * never be described as one: the verifier learns a fact the creator handed it, not a
 * fact it proved anything about. Genuine predicate disclosure, proving a fact without
 * revealing the value behind it, is not implemented here.
 */
export type Permits = Record<(typeof ANSWERABLE_TERMS)[number], boolean>;

/** Collapse each answerable term to its answer, so the two can never drift apart. */
export function derivePermits(terms: ConsentTerms): Permits {
  return Object.fromEntries(
    ANSWERABLE_TERMS.map((term) => [term, terms[term].allowed]),
  ) as Permits;
}

/** Keys of `credentialSubject`, which is what an SD-JWT disclosure frame indexes. */
type SubjectKey = 'id' | 'card' | 'terms' | 'permits' | 'attribution' | 'contact';

/**
 * Every leaf the creator might withhold, made selectively disclosable at issue.
 * A field absent from this frame is permanently visible, so this is the privacy
 * ceiling of the credential and it deliberately covers all of `ALL_FIELDS`.
 *
 * The type is written out rather than inferred so that adding a term to `ConsentTerms`
 * without adding it here is a type error rather than a silently visible field.
 */
export const DISCLOSURE_FRAME: {
  credentialSubject: {
    _sd: SubjectKey[];
    terms: { _sd: (keyof ConsentTerms)[] };
    permits: { _sd: (typeof ANSWERABLE_TERMS)[number][] };
  };
} = {
  credentialSubject: {
    _sd: ['contact', 'attribution'],
    terms: {
      _sd: ['training', 'styleTransfer', 'likeness', 'voice', 'remix', 'quotation'],
    },
    // The answers are hidden by default like everything else. A purpose that justifies
    // only the object must not get the answer thrown in, and the reverse holds too.
    permits: { _sd: [...ANSWERABLE_TERMS] },
  },
};

/**
 * What a request actually gets: the intersection of what it asked for and what its
 * declared purpose justifies. Minimisation happens here, before any signing, so an
 * over-broad `read:` list is silently narrowed rather than honoured.
 */
export function narrowToPurpose(requested: readonly FieldPath[], purpose: Purpose): FieldPath[] {
  const justified = new Set(DISCLOSABLE_BY_PURPOSE[purpose]);
  return requested.filter((field) => justified.has(field));
}

/**
 * The nested shape `@sd-jwt` expects when presenting a subset of a credential.
 * A type alias rather than an interface: `present` takes an index-signature type,
 * which only aliases satisfy implicitly.
 */
export type PresentationFrame = {
  credentialSubject: Record<string, boolean | Record<string, boolean>>;
};

/** Turn dotted field paths into that frame. */
export function presentationFrame(fields: readonly FieldPath[]): PresentationFrame {
  const subject: PresentationFrame['credentialSubject'] = {};
  for (const field of fields) {
    const [head, leaf] = field.split('.');
    if (leaf === undefined) {
      subject[head] = true;
      continue;
    }
    const group = (subject[head] ?? {}) as Record<string, boolean>;
    group[leaf] = true;
    subject[head] = group;
  }
  return { credentialSubject: subject };
}
