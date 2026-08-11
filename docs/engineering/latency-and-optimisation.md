# Latency, and what is not worth optimising

**Status: measured, and the measurement is committed. `npm run bench` reproduces the table below.
The proposals after it are not built.**

## Method

`node` (v24.13.0, native type stripping) on an 11th Gen Intel Core i5-1135G7, single core, no
network. Each operation warmed once, then run n times against the modules in `src/credentials/` and
`src/verifier/` exactly as the demo calls them. Percentiles over the sorted sample. The script is
`src/bench.ts` and it carries these figures as its baseline, so a run either meets them or names
what moved.

It is deliberately **not** part of `npm test`: wall-clock timing in CI is noise, and a slower
machine failing the build would teach us nothing. It gates on p50 at 2x rather than the p95 at 25%
an earlier draft of this document promised, because p95 on this hardware moves 25-40% run to run at
n=200 (D-032).

## What we measured

| Operation | p50 | p95 | n |
| - | - | - | - |
| `createPassport` (sign the consent VC, 11 disclosable leaves) | 0.75 ms | 1.06 ms | 50 |
| `issuePresentation` (selective disclosure, 2 of 11 fields) | 1.97 ms | 3.54 ms | 200 |
| `publishStatusList` (sign 131,072-bit list) | 0.89 ms | 1.30 ms | 100 |
| `readStatus` (verify list signature, read one bit) | 0.84 ms | 1.10 ms | 200 |
| `bindPresentation` (the app's key-binding proof) | 1.25 ms | 1.74 ms | 200 |
| **`checkAccess` (the whole decision)** | **3.25 ms** | **4.28 ms** | 200 |

Payload sizes, same run. These are deterministic given the profile, so the bench gates them at 10%:
a presentation that grows means a field stopped being withheld.

| Artifact | Size |
| - | - |
| SD-JWT presentation, 2 fields disclosed of 11 | 1,978 bytes |
| The same, with the app's key-binding proof | 2,258 bytes |
| Published status list, empty | 728 bytes |
| Published status list, one revocation | 742 bytes |

These figures replace the ones recorded before the bench was committed, and they are higher for
reasons worth naming rather than smoothing over. The earlier harness used a shorter creator profile
than the demo's. `checkAccess` has since gained the status-list head digest (D-031) and the
key-binding check (D-034). The presentation carries the app's public key in `cnf`, and the
credential now carries three derived answer leaves as well as the six terms objects (D-035), which
is 11 disclosable leaves rather than 8. Nothing in the conclusions below moves.

## The finding

**Verification costs 3 ms. Nothing about the cryptography is a performance problem.** A verifier can
check consent on every single read, for every creator, and never notice.

The only expensive step in the design is the one that is not in this table: **fetching** the status
list. That is a network round trip, so the honest range is 20-300 ms depending on where the list is
published, against 3 ms of local compute. It is 6x to 100x everything else combined.

Three consequences, in order of how much they matter.

### 1. The performance work and the security work are the same work

A verifier optimises by caching the status list. A verifier that caches the status list is exactly
the caching verifier in threat model U-1, and exactly what Talent Agency does in the demo. There is
no version of this system where making it fast and making revocation prompt are separate projects.
Every cache TTL is a revocation delay, stated in seconds.

This reframes the design's central limitation. U-1 is usually read as "some verifiers are
negligent". The measurement says something less comfortable: **the incentive to be stale is a
performance incentive, and it is enormous.** A verifier is choosing between a 3 ms answer and a
200 ms one. Most will cache, most of the time, and be entirely reasonable in doing so.

That is why [the consent transparency log](../ideas/consent-transparency-log.md) is the strongest
extension we have. It does not try to make caching go away. It makes the verifier commit, in a
signature it cannot repudiate, to *which* version of the list it read - so caching stays cheap and
staleness stops being deniable.

### 2. Keeping the LLM out of the verification path has a latency dividend

Root CLAUDE.md code rule 4 keeps every model out of the decision path for correctness reasons: a
model must never decide whether a pass is valid. The measurement adds a second argument that lands
with a different audience. A verification path with a model in it is a 300 ms to several-second
path. Ours is 3 ms because it contains nothing but signature checks and a bit lookup.

The design law is not a safety tax. It is why the check is fast enough to run on every read instead
of being cached into irrelevance.

### 3. Optimising the crypto would be a waste of a day

Things we are explicitly **not** doing, and why:

- **Batch signature verification.** Ed25519 batches; ES256 does not, meaningfully. Switching curves
  to save fractions of 3 ms while the network costs 200 ms is a rounding error with a migration
  attached.
- **Caching verified presentations.** Saves 3 ms, and introduces a cache whose invalidation is the
  revocation problem again, in a second place. Key binding makes it worse than useless: the proof is
  per-check by design, so a cached verdict is a cached answer to a question nobody asked again.
- **Smaller presentations.** A bound presentation is 2,258 bytes, which is a second TCP segment on a
  1,500-byte path. Worth one line in a v2 note, not a day: the fetch beside it costs 20-300 ms.

## Where the time actually should go

A production verifier's read, with the costs we can name:

| Step | Cost | Can it be removed |
| - | - | - |
| Fetch status list | 20-300 ms | Only by caching, which is the problem, not the fix |
| Verify list signature and read the bit | 0.88 ms | No, and no reason to want to |
| Verify presentation and proof, decide | 3.25 ms total, the row above included | No |
| Emit receipt | Sub-ms locally; a network hop if receipts are published | Batchable |

## What to build, in order

1. ~~**`npm run bench`, committed, with the numbers above as a regression baseline.**~~ **Built**
   (`src/bench.ts`, D-032). A performance claim in a deck that no script reproduces is exactly the
   kind of unsourced figure this project exists to argue against. It does not run in CI, for the
   reason in Method.
2. **A status-list fetch that is honest about its age.** The fetch returns the list *and* how old
   the copy is. `checkAccess` already records `statusCheckedAt`; the missing half is the verifier
   being unable to pretend it fetched when it read a cache. See
   [consent-transparency-log.md](../ideas/consent-transparency-log.md).
3. **Revocation deltas.** A verifier holding version N asks for the changes since N, not the whole
   list. At the densities in [production-and-scale.md](production-and-scale.md) the full list is
   between 51 bytes and 16 KB, so the win is not bandwidth, it is that a delta request is a *fresh
   round trip that costs almost nothing*, which removes the incentive to cache stale.
4. **Receipt batching.** Receipts are append-only and content-free, so they can be flushed in
   batches without weakening anything. The one rule: a batch that fails to flush must block the
   next read, not be dropped. A read with no receipt is a bug (code rule 6), and "the batch was
   lost" is not an exception to it.

## Honest gaps

- Every measurement is single-core, local, no contention, one creator. Nothing here says what
  happens at 10,000 concurrent verifications.
- We have not measured the MCP card lookup, which is the one real external call in the project and
  the only one whose latency we do not control.
- The 20-300 ms fetch range is an estimate from ordinary HTTP behaviour, not something we measured.
  It is the single most load-bearing number in this document and it is the least verified one.
