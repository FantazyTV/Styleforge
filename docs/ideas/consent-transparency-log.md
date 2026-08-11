# Idea 1: the consent transparency log

**Proposed. Not built.** Turns U-1 from "detectable if the verifier is honest" into "detectable
whether or not it is."

**Status:** one sliver is **built** (extension 2.2, D-031) - `headDigest` in
`src/credentials/status-list.ts`, the sha256 of the published status list carried on `read`,
`denied` and `stale-check` receipts, so a verifier's own receipt names the head it read. Not built,
and still a week's work: the Merkle tree, inclusion proofs,
signed heads, the creator-side auditor, and the extended conformance vectors. The sliver makes a
stale verifier undeniable; only the full construction makes it detectable without the verifier's
cooperation.

---

## The problem, in our own words

`architecture/threat-model.md`, U-1: we cannot cryptographically force a verifier to re-check a
status list. The demo shows this on purpose - Talent Agency caches its answer, keeps a visibly stale
allow, and its next read emits a `stale-check` receipt carrying `fresh: false`.

But look at who computes that flag. **We do.** In `Session.act`, our own code compares the
verifier's last check against our own publication time. A real verifier is a different company's
process, and a real verifier that wanted to hide a stale read would simply not emit the receipt, or
emit one claiming a check it never made. The threat model already concedes this in a sentence that
is easy to read past: *receipts detect a negligent verifier, not a dishonest one.*

There is a second problem underneath it, and it is worse because it is ours rather than theirs. A
status list is served from a URL. Nothing stops that URL from **equivocating**: serving a list with
the bit set to one verifier and a list with the bit clear to another. In our design the creator
publishes the list, so the party who could equivocate is the party the whole system is meant to
empower. A creator could deny having revoked. A hosting provider could do it on their behalf without
asking.

Neither problem is fixable with a better status list. Both are fixable with a log.

## The paper

**Certificate Transparency**, B. Laurie, A. Langley, E. Kasper, RFC 6962, June 2013. [VERIFIED, RFC
Editor] The web had exactly this problem for certificate authorities: a CA could issue a certificate
and nobody could prove it had. CT's answer is *"a single, ever-growing, append-only Merkle Tree"*
whose structure makes equivocation detectable: *"if a log attempts to show different things to
different people, this can be efficiently detected by comparing tree roots and consistency proofs."*

**CONIKS: Bringing Key Transparency to End Users**, Melara, Blankstein, Bonneau, Felten, Freedman,
USENIX Security 2015, pp. 383-398. [VERIFIED, USENIX] CT is the wrong shape for our case on its own,
because it assumes global third-party monitors and it logs public certificates. CONIKS is the right
shape. It *"obviates the need for global third-party monitors and enables users to efficiently
monitor their own key bindings for consistency, downloading less than 20 kB per day to do so even
for a provider with billions of users"*, while *"preserving the level of privacy offered by today's
major communication services."*

Read those two properties against our design and the mapping writes itself. **A creator monitoring
their own consent history is exactly a CONIKS user monitoring their own key binding.**

## The mapping [INFERRED]

| CONIKS / CT | Here |
| - | - |
| Key directory | The creator's consent state: which passes exist, which bits are set |
| Signed tree head (STH) | Signed consent head: a Merkle root over the current status list plus the passes that produced it |
| Inclusion proof | Proof that a specific revocation is in the log the verifier read |
| Consistency proof | Proof that today's head extends yesterday's, so no revocation was silently removed |
| User self-monitoring | The creator's own client checks that the published history matches what they did. 2.5 kB per day, per CONIKS's own auditing figure |
| Non-equivocation auditing | Verifiers gossip heads. Two different heads for the same creator at the same index is a proof of misbehaviour by whoever signed both |

## What changes in the receipt

This is the part that does the real work, and it is one field.

Today a receipt carries `statusCheckedAt`, a timestamp the verifier asserts. Under the log, a
receipt carries **the signed consent head the verifier actually read, and the verifier's signature
over the receipt**.

That single change converts the guarantee:

- **Before:** the verifier says it checked at 14:02. Nothing corroborates that, and a dishonest
  verifier writes any timestamp it likes, or writes no receipt at all.
- **After:** the verifier presents a head signed by the creator. Either it is the current head, or
  it is an older one, and *which* is arithmetic rather than a claim. The verifier has signed a
  statement about what it saw. It cannot later deny the read, and it cannot claim a fresher read
  than the head it holds supports.

Caching becomes legitimate and legible at the same time. A verifier may serve from cache for as long
as it likes, and the age of what it served is a number anyone can compute from bytes the verifier
signed. **We stop asking verifiers to be prompt and start making them specific.** That is a far
weaker demand and a far stronger property.

## Why this is the one to build first

- It is the only extension of the five that a security researcher would call *load-bearing*. The
  others improve the system; this one changes what the system can claim.
- No new cryptography. A Merkle tree, `sha256`, and the signing we already do. The `jose` dependency
  is already present.
- It composes with everything else here: [attenuable passes](attenuable-passes.md) log their caveat
  chain, [canary](consent-canaries.md) evidence needs an ordered log to date a violation against,
  and key compromise recovery (see `../engineering/production-and-scale.md`) is unanswerable without
  a non-equivocable ordering of what was signed when.

## The honest objections

**"This is a blockchain with extra steps."** No, and ADR-003 already argued the difference. A
transparency log has no consensus, no ordering across creators, no tokens, and no global agreement.
It is an append-only Merkle tree signed by one party, exactly like CT, which the entire web TLS
ecosystem runs on without a chain. The property we need is non-equivocation, not distributed
agreement.

**"Gossip is the hard part, and CT has never fully solved it."** Correct, and this is the real
objection. Non-equivocation detection requires that the parties reading heads compare them with each
other. CT's deployment history shows how difficult that is in practice. Our position is materially
better than CT's on exactly one axis: **there is a party with a strong personal incentive to audit
each log, and it is the creator whose consent it records.** CONIKS is built on that same
observation, and it is why CONIKS rather than CT is the primary reference here.

**"A creator who loses their key can no longer sign heads."** True, and it makes key loss worse
rather than better. It belongs in the same paragraph as the duration cap in
`../engineering/production-and-scale.md`.

**"Verifiers have no incentive to attach a head to a receipt."** The strongest objection on the
page, and it is not a cryptographic problem. The answer is procurement, not mathematics: a
verifier's willingness to sign what it read is a thing a creator, a platform, or a regulator can
require, and the log is what makes such a requirement checkable rather than contractual. We should
say that plainly instead of implying the crypto compels anyone.

## Effort

One week, two people. Merkle tree and inclusion proofs (1 day), signed heads replacing the bare
status list (1 day), receipts carrying and verifying heads (2 days), a creator-side auditor that
checks its own history (2 days), the conformance vectors from
`../engineering/evaluation-and-benchmarks.md` extended to cover head verification (1 day).

## Sources

- [RFC 6962: Certificate Transparency](https://www.rfc-editor.org/rfc/rfc6962.html)
- [CONIKS: Bringing Key Transparency to End Users, USENIX Security 2015](https://www.usenix.org/conference/usenixsecurity15/technical-sessions/presentation/melara)
