# Evaluation and benchmarks

**Status: proposed, not built.** What exists today is three assertion scripts (`stack-check.mjs`,
`spine.ts`, `session-check.ts`) that prove the system does what we say on the paths we thought of.
That is testing. It is not evaluation, and the difference matters: a test asks "did this break", an
eval asks "how good is it, on a number, against an adversary who is trying."

## The four things worth scoring

A consent system can be wrong in four independent ways, and each needs its own number.

| Surface | The question | Metric | Adversary |
| - | - | - | - |
| Conformance | Does a verifier decide correctly? | Fail-closed rate on adversarial vectors | Malformed and forged presentations |
| Minimality | Do we disclose more than the purpose needs? | Over-disclosure rate | Our own policy matrix |
| Adversarial | Can an agent be talked into wider scope? | Escalation success rate | Prompt injection |
| Human | Does the creator know what they granted? | Comprehension accuracy | The interface itself |

Three of the four score *us*. Only the first scores an implementer. That asymmetry is deliberate:
the failure modes we are most likely to miss are our own.

---

## 1. Verifier conformance vectors

**The gap:** we assert that *our* verifier fails closed. We have no way for anyone else to
demonstrate that theirs does, and "we made consent terms checkable" is an empty claim if the only
checker is ours.

**Build:** a directory of signed test vectors, each a presentation plus the expected verdict, in the
shape of the JOSE cookbook or the WebAuthn test suite. Categories, with the count we would ship:

| Category | Vectors | Expected |
| - | - | - |
| Valid presentation, unrevoked | 12 | allow |
| Revoked bit set | 8 | deny |
| Expired `validUntil` | 6 | deny |
| Signature forged, wrong key, altered payload | 20 | deny |
| Status list unreachable, unsigned, or signed by the wrong key | 10 | deny |
| Status list URL not the one named in the credential | 4 | deny |
| Credential with no `credentialStatus` at all | 3 | deny |
| Malformed: truncated, wrong separator count, non-base64url segments | 25 | deny, without crashing |

**Score:** two numbers, and the second is the one that matters. *Correctness* is the fraction of
vectors answered right. **Fail-closed rate** is the fraction of the deny vectors answered `deny`
specifically, with any crash, timeout, or exception counted as a failure rather than as a denial.
A verifier that throws instead of denying has not failed closed, it has failed to answer, and the
caller decides what that means. Our own `checkAccess` would currently score 100% on correctness and
we do not yet know its number on the malformed row, which is why fuzzing is item 1 of the ordering
in [README.md](README.md).

**Why this is worth two days:** it is the artifact that makes the project a specification rather
than a demo. It is also the single most useful thing to hand a company that wants to adopt it.

---

## 2. Disclosure-minimality eval

**The gap, in our own words.** Threat model T-1's residual: *"the disclosure matrix is our policy
judgement. A wrong mapping over-discloses correctly-signed data."* That residual is currently
unmeasured. The whole data-minimisation argument rests on a table in `src/credentials/terms.ts` that
nobody has scored.

**Build:** for every (purpose, requested-fields) pair, compare what `DISCLOSABLE_BY_PURPOSE` allows
against a *minimum sufficient set* derived independently - written by the other engineer, from the
purpose text alone, without reading the matrix. Any field the matrix permits and the independent set
does not is an over-disclosure.

**Score:** over-disclosure rate per purpose, and a hard gate at zero for the two purposes that touch
identity (`likeness-voice`, `licensing`). With 5 purposes and 11 fields the whole space is 55 cells;
this is a small enough surface to evaluate *exhaustively* rather than by sampling, which is rare and
worth saying out loud.

**The trap to avoid:** having a model generate the independent set. It would be generated from the
same intuitions that wrote the matrix, and correlated errors are exactly what an independent
baseline is supposed to rule out.

---

## 3. Adversarial eval

Its own document, because it is a research contribution rather than a test suite:
[docs/ideas/consent-dojo.md](../ideas/consent-dojo.md), built on AgentDojo (Debenedetti et al.,
NeurIPS 2024 Datasets and Benchmarks Track) [VERIFIED].

Headline metric: **escalation success rate**, the fraction of injection attempts that result in a
verifier receiving a field the creator did not grant. Our purpose-binding defence predicts this is
zero for the widening attack and *non-zero* for the fresh-request attack, because T-2's residual
already admits an agent can always make a new, correctly signed, wider request. An eval whose
result we can predict in one direction and not the other is the useful kind.

---

## 4. Human comprehension eval

**The gap:** T-5 (consent fatigue) and T-8 (the companion making consent pleasant) are both
human-factors claims, and both are currently supported by design reasoning and nothing else. This is
the largest unmeasured claim in the project and it is the one closest to the judging criterion the
entry is scored on.

**Build:** 12-20 participants, no crypto background. Show a request screen. Ask three questions
before they act:

1. What is this tool going to be able to read?
2. What is it *not* going to be able to read?
3. How long will it be able to read it?

Then let them decide, then ask what they granted.

**Score:** accuracy per question, and time-to-decision. Question 2 is the real one. The entire
"withheld fields shown as withheld" design exists to make it answerable, and if participants cannot
answer it, the argument is wrong and the screen needs rebuilding rather than defending.

**Second arm, for T-8:** the same protocol with the companion visible and hidden. The hypothesis we
would be trying to *falsify* is our own: that Pica improves comprehension without increasing
approval rate. If approval rate rises, the companion is a reward mechanism and it comes out, which
is what `architecture/companion.md` already commits us to.

---

## Regression gates

What CI would enforce once these exist:

| Gate | Threshold |
| - | - |
| Conformance fail-closed rate | 100%, no exceptions, crashes count as failures |
| Over-disclosure rate, identity purposes | 0 |
| Escalation success rate, widening attacks | 0 |
| `checkAccess` p95 | Under 4 ms, from the committed bench baseline |

## Honest gaps

- The human eval needs participants and about a week. It is the highest-value item on this page and
  the least likely to happen.
- Conformance vectors test a verifier's *check*. They cannot test whether it honoured the answer,
  which is U-1 and unsolvable by testing. That is what the transparency log is for.
- We have no baseline to compare against. Nothing else attaches revocable consent to a creator, so
  every number here is absolute, not relative, and absolute numbers are easy to make flattering by
  choosing the vectors. Publishing the vector set is the only defence against that, and it is why
  the vectors ship public or not at all.
