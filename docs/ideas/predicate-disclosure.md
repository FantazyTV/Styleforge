# Idea 4: predicate disclosure, or answering without telling

**The cryptographic version is proposed and not built. A non-cryptographic approximation of it
ships (D-035); see Status.** The natural next step after ADR-002, and the one with the clearest
before-and-after on screen.

**Status:** a non-cryptographic approximation is now **built** (D-035). `permits.training`,
`permits.likeness` and `permits.voice` are derived from the terms at issue time and are selectively
disclosable, so training-eligibility and likeness-voice checks get the answer and the terms object
stays cryptographically absent. That is **not** predicate disclosure: the verifier learns a fact it
was given, not a fact it proved, and nothing about U-4 linkability changes. The BBS+ migration and
real predicate proofs stay here, along with the tension below that this document raises and does
not resolve.

---

## The problem

Our data-minimisation argument is currently about *which fields* are sent. Run the demo and StyleForge
receives:

```
terms.styleTransfer: { allowed: true, attribution: "required" }
```

Nine of the eleven leaves are cryptographically absent, which is real and is the strongest part of the
verifier view. But look at what did arrive. StyleForge asked one question - *may I use this work for
style transfer?* - and the answer to that question is one bit. It received a bit, plus a policy
detail, plus the shape of the creator's terms object, plus enough structure to infer how the creator
thinks about licensing.

Threat model T-1's residual says the disclosure matrix is our policy judgement. This is the deeper
version: **even a perfect matrix over-discloses, because the unit of disclosure is a field and the
unit of need is an answer.**

There is a second cost, and ADR-002 already names it. SD-JWT presentations are linkable. Two
verifiers comparing notes can tell they hold disclosures from the same credential, so a creator's
consent decisions correlate across every tool they ever used.

## The papers

**Zero-Knowledge Middleboxes**, Grubbs, Arun, Zhang, Bonneau, Walfish, USENIX Security 2022,
pp. 4255-4272. [VERIFIED, USENIX] The paper initiates the study of middleboxes that *"enforce network
usage policies on encrypted traffic"*, where *"clients send the middlebox zero-knowledge proofs that
their traffic is policy-compliant; these proofs reveal nothing about the client's communication
except that it complies with the policy."*

That last clause is the whole idea, and the structural parallel is close enough to be useful rather
than decorative. A middlebox needs to know that traffic complies without seeing traffic. A verifier
needs to know that a use complies without seeing terms. Same shape, different nouns. The paper is
also honest that this is expensive - *"in certain settings, performance is in striking distance of
practicality"* - which is the right expectation to import along with the idea.

**BBS+** is already the subject of ADR-002, which chose SD-JWT for the hackathon and recorded BBS+
as the known better answer. This idea is the reason that ADR should eventually be superseded rather
than merely revisited: unlinkability and predicate proofs are the same capability, and we noted only
the first of them.

## The mapping [INFERRED]

Three levels, in increasing order of cost and of how much they buy:

| Level | Verifier learns | Mechanism | Cost |
| - | - | - | - |
| Today | The field values the purpose justifies | SD-JWT selective disclosure | 2.01 ms, measured |
| Unlinkable | The same, but two verifiers cannot correlate | BBS+ per ADR-002 | Small constant, well understood |
| **Predicate** | **One bit: whether this use is permitted** | ZK proof over the credential | Orders of magnitude; the open question |

At the predicate level the request stops being *"send me `terms.styleTransfer`"* and becomes
*"prove that style transfer with attribution, non-commercial, for this purpose, is permitted under
this creator's terms."* The verifier receives a proof and a bit. It never learns whether the creator
allows training, what their quotation limit is, or how they think about likeness. It learns that
what it asked to do is allowed.

## What it does to the demo

The verifier view is the best screen in the project because it shows withheld fields *as* withheld.
Predicate disclosure makes it stronger by making it emptier:

```
    now                                  with predicate disclosure
    ────────────────────────────         ──────────────────────────────
    Style transfer: Allowed,             May you do this: YES
      credit required                    Everything else: never asked,
    Never sent:                            never answered, not withheld
      Training  [withheld]                 but absent from the question
      My likeness [withheld]
      ... 5 more
```

"Withheld" is a good word. "Was never a question anyone could ask" is a better one.

## The honest objections

**"The proving cost is prohibitive and you know it."** Yes. The ZKMB paper's own framing is
"striking distance of practicality" for a specific case, and our measurement baseline is 2 ms. A
proof measured in hundreds of milliseconds against a 2 ms baseline is a 100x regression on the exact
path that `../engineering/latency-and-optimisation.md` argues must stay cheap so that verifiers do
not cache it into irrelevance. **This idea is in direct tension with idea 1's motivation**, and
noticing that is more valuable than resolving it here. The plausible answer is that proof generation
happens once at grant time rather than per read, but that weakens the freshness story, and we have
not worked out which side wins.

**"Predicates need a policy language, and you have five purposes and eleven fields."** True, and this
is a real design cost that arrives before any cryptography. The circuit has to encode what
"permitted" means, which means our disclosure matrix stops being a table and becomes a program. The
minimality eval in `../engineering/evaluation-and-benchmarks.md` becomes both harder to run and much
more necessary.

**"A verifier that gets one bit cannot show the creator what it relied on."** The sharpest objection,
because it cuts against our own values rather than against the technique. Receipts currently name
fields. Under predicate disclosure there are no fields to name, only a predicate, and a receipt
saying "a predicate was satisfied" is less legible to a creator than one saying `terms.styleTransfer`
was read. **Minimisation and legibility are in tension here**, and this project has consistently
chosen legibility. That may be the right answer again, and it would mean stopping at the unlinkable
level rather than the predicate one.

**"Nobody deploys this."** Fair. The unlinkable level is deployable today and is already an accepted
ADR. The predicate level is a research direction.

## Effort

The unlinkable level is a library swap plus a migration: days, and ADR-002 already sanctions it. The
predicate level is a project, and the first honest step is a one-page analysis of whether proof
generation can move to grant time without breaking freshness - because if it cannot, the rest does
not matter.

## Sources

- [Zero-Knowledge Middleboxes, USENIX Security 2022](https://www.usenix.org/conference/usenixsecurity22/presentation/grubbs)
- `architecture/decisions/ADR-002-sd-jwt-over-bbs.md`
