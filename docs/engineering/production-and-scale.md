# Production and scale

**Status: proposed, except the compression measurements, which are real.**

The demo holds one creator in memory. This is what breaks first, in the order it breaks.

---

## 1. Status list distribution

### Measured

Gzipped size of a 131,072-entry Bitstring Status List (the spec minimum, and what
`src/credentials/status-list.ts` uses) at varying revocation density, measured with node's own
`zlib`:

| Revoked | Entries | Gzipped |
| - | - | - |
| 0% | 0 | 51 B |
| 0.1% | 131 | 423 B |
| 1% | 1,311 | 2,135 B |
| 5% | 6,554 | 6,054 B |
| 20% | 26,214 | 12,282 B |
| 50% | 65,536 | 16,409 B |

The uncompressed bitstring is 16 KB regardless. Compression is doing real work only while the list
is sparse, which it will be, because revocation is the exception. **The list is a 2 KB object at any
realistic density.** It is not a bandwidth problem, it never becomes one, and any design that treats
it as one is optimising the wrong thing (see [latency-and-optimisation.md](latency-and-optimisation.md)).

### The real problem: one list per creator identifies the creator

A status list is a herd. An index into a 131,072-entry list tells an observer nothing about which
credential is yours. But if every creator publishes their own list, **the list URL is the creator's
identity**, and every verifier that fetches it announces which creator it is checking, to whoever
hosts it.

Two tensions with no clean answer:

| Option | Privacy | Cost |
| - | - | - |
| Per-creator list (today) | Index hides in 131k, URL identifies the creator | Simple, and leaks the fetch pattern to the host |
| Shared list across creators | URL reveals nothing about which creator | Needs a coordinating issuer, which is the centralisation ADR-003 was written to avoid |
| Per-creator list behind a CDN with cache-shared fetches | The origin sees a fraction of the fetches | Weakens freshness exactly where U-1 already hurts |

The design we would ship: **per-creator lists, published as static signed objects, mirrored to
multiple origins.** The list is signed, so a mirror needs no trust at all - it cannot forge a
revocation and it cannot suppress one without the verifier noticing a stale signed tree head, once
[the transparency log](../ideas/consent-transparency-log.md) exists. The URL-identifies-the-creator
leak stays, and goes in the threat model as a new row rather than being quietly tolerated.

---

## 2. Failing closed is an availability decision, and we have not priced it

Code rule 5 is unambiguous: unreachable status list means deny. The demo does this and
`spine.ts` tests it.

In production that sentence means: **if the status list host is down, every creator who published
there is treated as having revoked everything.** Consent goes to zero on an outage. For a creator
whose livelihood runs through licensing, an hour of hosting downtime is an hour of their work being
unusable by tools that were correctly authorised.

We are not changing the rule. Failing open would make revocation advisory, which ends the project.
But the cost is real and belongs on the page:

- **Mirrors, not fallbacks.** Multiple origins for the same signed object. A verifier tries several
  and denies only if all fail. This is not failing open: every mirror serves the same signed list
  and none of them can lie.
- **Short-lived signed heads, not long cache TTLs.** A verifier may serve a cached list for a stated
  window because the head says when it expires, so the *creator* sets the staleness budget rather
  than the verifier choosing one.
- **Publish the availability number.** If revocation is only as good as the host, the host's uptime
  is part of the guarantee and should be stated next to it rather than assumed.

---

## 3. Key management, which is the thing that actually ends badly

Today: `generateKeyPair('ES256')` at startup, in memory, gone on restart. Fine for a demo; the
questions it defers are the hardest ones in the project.

**Rotation.** A creator's signing key changes. Every credential signed by the old key must still
verify, or every pass a creator ever granted dies with the rotation. Answer: the DID document holds
the key history, the credential names the key that signed it, and verification resolves the key by
id rather than assuming the current one. Not built.

**Compromise.** A stolen key signs credentials the creator never agreed to. The status list does not
help: the thief can allocate indices and never flip them. Answer: key revocation has to be a
different mechanism from credential revocation, published in the DID document, and every credential
signed after the compromise timestamp is void. This is the one place where the transparency log is
not merely nice - without an ordered, non-equivocable log, "signed after the compromise" is not a
question anyone can answer.

**Loss.** The worst case and the most likely one. A creator loses their key. They can no longer sign
new consent, and **they can no longer revoke outstanding credentials**, because revocation means
republishing a signed status list. Every pass they ever granted runs to its own expiry with nothing
able to stop it.

The mitigation is unglamorous and it is why `DURATION_MS` in `src/verifier/passes.ts` matters more
than it looks: **the maximum duration is the maximum damage from key loss.** Ours caps at 30 days
for `permanent`, which is already the right instinct. Written down here so the next person to
propose a genuinely permanent pass has to argue against a specific number instead of a vibe.

---

## 4. Multi-creator, multi-verifier

| Concern | Today | Needed |
| - | - | - |
| Pass store | `Map` in one process | Row per pass, indexed by (app, category), with the status-list bit remaining authoritative |
| Status list allocation | `randomInt` with an in-memory `allocated` set | Persistent allocation, and the reason it is random rather than sequential (an index must not reveal ordering) written into the schema |
| Receipt log | Array, lost on restart | Append-only store, creator-partitioned, with a stated retention period. A log the creator cannot delete is a surveillance artifact; a log that deletes itself is not accountability. That tension needs a decision, and it does not have one yet |
| Inbox | In memory, `STUB:` marked | Whatever the real passport memory API turns out to be. We hold no credential for it and are not going to guess its shape |
| MCP card lookup | One live call per click | Cache with a short TTL. It is a public profile; nothing here fails closed on it, and the demo already shows a failed lookup as a failure |

## 5. Rate limiting and abuse

Not addressed anywhere in the current build and worth naming rather than discovering:

- **Request flooding as consent fatigue.** An app that sends 200 read requests makes the creator's
  screen unusable. T-5 in a new costume, and the mitigation is per-app request rate limits with the
  refusals still leaving receipts, because a suppressed request that leaves no trace is worse than
  an annoying one.
- **Index exhaustion.** 131,072 bits per creator. An app cannot allocate them - only a grant can -
  so this is bounded by creator action, which is the right place for it to be bounded.
- **Status list fetch amplification.** The list is public and signed. A verifier can fetch it as
  often as it likes, and we would rather it did.

## Honest gaps

- No capacity model. We do not know what a verification-per-second number looks like because we have
  never run two at once.
- The receipt retention tension in the table above is a genuine unresolved design question, not an
  implementation gap.
- Everything about DID resolution is asserted rather than tried. We use `did:key` because it needs
  no resolution at all, and every rotation and compromise answer above assumes a DID method that can
  actually express key history. Choosing one is a decision we have not made.
