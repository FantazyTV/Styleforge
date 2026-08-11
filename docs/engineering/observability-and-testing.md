# Observability and testing

**Status: proposed except where marked built.**

## The distinction this project cannot afford to blur

We already have an append-only log of every access. It is tempting to call it observability. It is
not, and treating it as such would be the worst mistake available to us.

| | Receipts | Telemetry |
| - | - | - |
| Audience | The creator | Us |
| Content | Field names, never values (code rule 6) | Whatever we choose |
| Purpose | Accountability to the person | Keeping the service up |
| Consent | Implied by the access itself | Not obtained |

**A metrics pipeline that reads receipts is a system that ships the creator's audit log to a
third-party vendor.** Even content-free, receipts leak by pattern: which apps read which categories,
how often, at what hours. That is a behavioural profile of a creator's professional relationships,
assembled from a log whose entire selling point is that it carries no data.

So the rule, and it is a hard one: **telemetry is derived from receipts by aggregation before it
leaves the process, or it is not derived from receipts at all.** Counters and histograms cross the
boundary. Rows never do.

## Metrics worth having

Aggregate only. No app identifier and no creator identifier crosses the process boundary attached to
an event.

| Metric | Type | Why it is the one to watch |
| - | - | - |
| `consent_decisions_total{verdict,reason}` | counter | The reason breakdown is the fail-closed alarm. A spike in "revocation list could not be reached" is an outage presenting as a security event, and those look identical from inside |
| `consent_check_duration_seconds` | histogram | Baseline in [latency-and-optimisation.md](latency-and-optimisation.md). p95 above 4 ms means something entered the decision path that should not be there |
| `stale_checks_total` | counter | The compliance signal. Rising means verifiers are caching harder |
| `revocation_propagation_seconds` | histogram | Revoke to the last holder's re-check. The number a creator would actually ask for, and the only one that describes the guarantee rather than the mechanism |
| `receipt_emit_failures_total` | counter | Must be zero. A read with no receipt is a bug, and this is how we would find out |

`revocation_propagation_seconds` is the one to put on a status page. Everything else is ours.

## Tracing

OpenTelemetry spans on the verification path, with one non-negotiable rule enforced the way
`emitReceipt` already enforces its own: **span attributes come from an allowlist of names, checked
at runtime.** The failure mode is not hypothetical. Adding `disclosed` to a span for debugging is a
two-character change that exfiltrates exactly the data the design exists to protect, and it would
pass code review on a bad day. The allowlist makes it throw.

Spans worth having: `consent.check` (parent), `consent.verify_presentation`,
`consent.fetch_status_list`, `consent.read_status_bit`. The fetch span is the interesting one - it
is the only child that can be slow, and its absence in a trace is a verifier that used a cache.

## Testing

### What exists [built]

| Script | Covers |
| - | - |
| `src/credentials/stack-check.mjs` | The credential stack works at all: issue, disclose, verify, withheld fields absent |
| `src/verifier/spine.ts` | Issue to revocation end to end, plus fail-closed on unreachable list, expired credential, wrong key, widened request, per-app revocation |
| `src/verifier/session-check.ts` | Both screens' contents without a browser, including the revocation flip, the inbox, the escalation, the stale check, and every companion state tracing to a receipt |

That is genuinely decent coverage of the paths we thought of. Everything below is about the paths we
did not.

### What is missing, in priority order

**1. Fail-closed fuzzing of `check-access.ts`.** The highest-value untested thing in the repository.
The invariant is unusually clean, which is what makes it fuzzable:

> For any mutation of a valid presentation's bytes, `checkAccess` must return `allowed: false`.
> Not throw. Not hang. Return a denial with a reason.

Take one valid presentation, flip bits, truncate at every offset, duplicate and remove `~`
separators, replace segments with non-base64url bytes, and assert that invariant every time. Any
input that produces `allowed: true` is a critical bug. Any input that produces an *exception* is a
lesser but real bug: the caller then decides what an exception means, and a caller that decides
wrongly is an allow.

One concrete target already visible by inspection: `countHiddenDigests` does
`JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString())` on a string that came off the
wire. It is unreachable today, because `verifier.verify` runs first and rejects anything that is not
a well-formed three-part JWT, so this is not a live vulnerability. But it is an unguarded parse
sitting one refactor away from being reachable, and it is precisely the kind of thing a fuzzer finds
and a reviewer does not.

**2. Property-based tests over the disclosure matrix.** `fast-check`, one property:

> For every purpose p and every field set F, `narrowToPurpose(F, p)` returns a subset of F, and
> every element of it is in `DISCLOSABLE_BY_PURPOSE[p]`.

Small surface, exhaustible, and it is the module whose correctness T-1's residual openly doubts.

**3. Mutation testing, `check-access.ts` only.** Stryker over one 146-line file. The question is
narrow and answerable: if we invert a condition in the only module that decides anything, does a
test fail? Every surviving mutant is a decision path nothing checks. Running it repo-wide would be a
week of chasing mutants in string formatting; running it on one file is an afternoon and answers the
question that matters.

**4. Time as a test input.** `passStatus` and `checkAccess` both take an injectable `now`, which was
good discipline, and neither is currently tested near a boundary. Expiry at exactly `validUntil`,
one millisecond either side, and a clock that goes backwards. A pass that survives its own expiry by
a millisecond is a real bug that no current test would catch.

**5. A concurrency test we cannot write yet.** Two simultaneous `check` calls on the same `once`
pass. `consumePass` is a read-modify-write on a shared object with no lock, and Node's single thread
is the only reason it is safe. That guarantee ends the moment the pass store is a database. Worth
writing the test now and marking it as documenting an assumption rather than covering a case.

## Honest gaps

- No load testing at all. Nothing here says what happens under concurrency, because the demo has
  none.
- The allowlist rule for spans is a rule, not code. It becomes real when tracing does.
- Mutation and fuzz testing both need CI time we do not currently spend, and both are the kind of
  job that gets disabled the first time it is flaky. Scoping them to one file each is as much about
  keeping them alive as about keeping them fast.
