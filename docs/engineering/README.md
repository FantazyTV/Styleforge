# Engineering axes

**Nothing in this directory is built.** It is the plan for what a v1 would have to be real about,
written after the hackathon build was working, so it is grounded in what the build actually taught
us rather than in what looked plausible before it existed. Every number here is labelled measured or
estimated. `docs/ideas/` holds the research-backed extensions; this directory holds the ordinary
engineering those extensions would sit on.

| Document | Axis |
| - | - |
| [repository-structure.md](repository-structure.md) | Making the design law a dependency rule instead of a review comment |
| [latency-and-optimisation.md](latency-and-optimisation.md) | Where the time actually goes, measured |
| [evaluation-and-benchmarks.md](evaluation-and-benchmarks.md) | What "does this work" means for a consent system, and how to score it |
| [observability-and-testing.md](observability-and-testing.md) | Telemetry that cannot become a second copy of the data it watches |
| [production-and-scale.md](production-and-scale.md) | Status list scaling, key loss, and the cost of failing closed |

---

## The finding that organises all five

We measured the verification path (`docs/engineering/latency-and-optimisation.md`, full method
there). A complete check - verify the SD-JWT presentation, verify the status list credential,
read the revocation bit, decide - has a **p50 of 2.01 ms** on a 2021 laptop core.

The cryptography is not the cost. There is only one slow thing in the whole design, and it is the
**network fetch of the status list**, which is the one step we cannot do locally, because its whole
purpose is to be a fact held by somebody else.

That single fact links every axis in this directory to the threat model:

- A verifier that wants to be fast **caches the status list**.
- A verifier that caches the status list **is the stale verifier in U-1**.
- So the performance work and the security work are the same work. Any latency optimisation that
  reduces status-list fetches increases the window in which a revocation is not honoured, and any
  freshness guarantee we add costs a round trip.

We did not know that before building it. It is the reason
[latency-and-optimisation.md](latency-and-optimisation.md) is the document to read first, and the
reason the strongest idea in `docs/ideas/` ([the consent transparency
log](../ideas/consent-transparency-log.md)) is one that makes staleness cheap to prove rather than
one that makes it faster to avoid.

---

## Order of work, if there were more time

Ranked by what each buys against what it costs. This is the order we would actually do them in, not
a wish list.

| # | Work | Why it is first | Cost |
| - | - | - | - |
| 1 | Fail-closed fuzzing of `check-access.ts` | It is the only module that decides anything. Every other guarantee in the project is downstream of it | 1 day |
| 2 | Verifier conformance vectors | Turns "we made terms checkable" into something a third party can prove they implemented | 2 days |
| 3 | Package boundaries enforcing code rule 4 | A design law nobody can violate beats one everybody agrees with | 1 day |
| 4 | Disclosure-minimality eval | T-1's residual says our purpose matrix is an unaudited policy judgement. This audits it | 2 days |
| 5 | Status-list distribution and key rotation | The first thing that breaks with more than one creator | 1 week |
| 6 | Human comprehension eval | T-5 is a human-factors claim and it is currently unmeasured | 1 week, needs participants |

## Change Log

| Date | Author | What changed |
| - | - | - |
| 2026-08-11 | ghassenov | Initial engineering axes, written against the working build |
