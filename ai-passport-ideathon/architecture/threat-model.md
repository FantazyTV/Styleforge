# Threat model

Two audiences read this: the judge scoring "Privacy and Risk," and a co-founder whose PhD is in ML
security. It is written for the second.

**The section that matters most is "Unsolved."** Claiming completeness to a security researcher is
how you lose a room. Volunteering the limit is how you win one.

---

## Mitigated

### T-1 - Over-disclosure
*A verifier receives more than its purpose requires.*
**Mitigation:** SD-JWT selective disclosure driven by the declared purpose. Undisclosed fields are
cryptographically absent, not filtered at the client. The **Edit request** path lets the creator
narrow further before granting.
**Residual:** the disclosure matrix is our policy judgement. A wrong mapping over-discloses
correctly-signed data.

### T-2 - Scope escalation via prompt injection
*Poisoned content persuades an agent to request more than authorised.*
**Mitigation:** `purpose` and `read` live **inside the signed request envelope**. Widening scope
invalidates the signature. The escalation fails by construction, not by policy.
**Residual:** an agent can still make a *fresh, correctly signed* request for more. That surfaces
to the creator as a new consent prompt - which pushes the risk into T-5.

### T-3 - Stale permission
*A pass outlives its usefulness.*
**Mitigation:** every pass carries a duration; credentials carry `validUntil`. Nothing is
indefinite.

### T-4 - Silent writes
*A tool writes an inferred "fact" into the creator's passport.*
**Mitigation:** writes are `suggest:` proposals landing in an Inbox. Only creator approval
persists. Both steps produce receipts.
**Residual, and worth naming:** an inferred fact can be a **hallucination wearing a name badge** -
once approved, it carries the passport's authority. Provenance on suggestions (which tool, from
what) helps; it doesn't solve it.

### T-5 - Consent fatigue
*Approval screens become wallpaper; the creator clicks through.*
**Mitigation:** requests are scoped to one category, so prompts stay rare and legible. Purpose is
shown in plain language. The passes list makes accumulated grants visible in one place.
**Residual:** this is a **UX-and-incentives problem, not a cryptographic one.** No amount of
protocol design fixes a user who stops reading. Say so.

### T-6 - Audit log leaking what it audits
*The receipt log becomes a second copy of the private data.*
**Mitigation:** receipts are content-free - they record *which* fields were accessed, never their
values.

### T-7 - Passport as a new single point of failure
*Concentrating an intimate map of a person in one intermediary.*
**Mitigation:** this is Egoist's own stated hazard, and we don't pretend to solve it. Our layer
reduces exposure at the *edges* - verifiers get minimal disclosures rather than full records - but
the concentration risk at the centre is real and inherent to the product category.

### T-8 - The companion becomes a second data surface
*An ambient character that renders passport activity turns into a new place the creator's data can
leak from, or into a reward mechanism that makes consent fatigue worse.*
**Mitigation:** the companion consumes the content-free receipt stream and nothing else, so it
renders field names and never field values: it cannot leak what it cannot see. It has no vote in
verification and no code path from it reaches a verification result. It never celebrates an
approval, because turning consent into a pleasing interaction is how T-5 gets worse rather than
better.
**Residual:** an ambient signal that is present constantly is a signal people stop seeing. The
mitigation is that the companion moves only on real events, so movement stays rare enough to mean
something. Design law in `companion.md`.

---

## Unsolved - say these out loud

### U-1 - A verifier that caches and stops checking [key]
**Nothing cryptographic forces re-checking.** A party that stores a valid credential and ignores
the status list continues to hold a technically valid signature after revocation.

What we actually do: make freshness a **condition of compliance**, and record `statusCheckedAt` and
`fresh: false` in the receipt. A verifier acting on a stale check is **visible to the creator** -
turning an unenforceable rule into a detectable violation, which is a legal and reputational
instrument rather than a technical one.

This is the honest ceiling of the whole design. It is also the right place to note that
**revocation infrastructure fails in practice**: the Nikon Z6 III C2PA support suspension after a
Sept 2025 signing-key vulnerability required full certificate revocation, and the disruption was
substantial. Revocation is hard in the field, not just in theory.

### U-2 - A signature attests terms, not ownership
The credential proves *what the creator permits*. It proves nothing about whether the underlying
work is theirs. Someone could issue perfectly valid consent terms for work they don't own.

Solving this needs a rights registry, which is a different - and much larger - product. Naming the
boundary is better than blurring it.

### U-3 - Enforcement is out of scope
We make terms **checkable** and violations **detectable**. We cannot make a non-compliant party
comply. Anyone claiming otherwise is selling something.

### U-4 - Correlation across verifiers
SD-JWT presentations can be correlated by a determined set of colluding verifiers. **BBS+** gives
unlinkability and is the correct answer; we didn't implement it in the time available. Known gap,
known fix, not done.

### U-5 - Key loss and recovery
Self-issued credentials mean creator-held keys. Lose the key, lose the ability to revoke or reissue.
Recovery is unaddressed in v1.

---

## Deliberately not built

- **Watermarking / AI-detection.** Weak in the literature - the co-founder's own work shows LLM
  watermarking is more fragile than advertised. Building on it would invite the one critique he's
  best placed to make.
- **Blockchain.** Revocation needs a status list, not consensus.
- **Proof of personhood.** We consume a `humanAuthorized` assertion; building the mechanism is a
  different project.

---

## The one-slide version

| Risk | Status |
|---|---|
| Over-disclosure | Mitigated - selective disclosure + user narrowing |
| Prompt-injection scope escalation | Mitigated - purpose bound inside the signature |
| Silent writes | Mitigated - inbox proposals only |
| Log leaking data | Mitigated - content-free receipts |
| Companion as a second data surface | Mitigated - receipt stream only, no values, no vote |
| Consent fatigue | **Partial** - scoping helps; it's a UX problem |
| Verifier ignores revocation | **Unsolved** - made detectable, not preventable |
| Terms ≠ ownership | **Out of scope** - needs a rights registry |
| Cross-verifier correlation | **Known gap** - BBS+ is the fix, not implemented |
