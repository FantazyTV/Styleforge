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
**Measured:** `src/verifier/fuzz-check.ts` (in `npm test`) mutates one byte of a valid presentation
400 times from a fixed seed and asserts every mutation is denied, with a reason, handing back no
field values, without throwing and without hanging. It earned its place immediately: an exhaustive
sweep found 82 positions, all inside the disclosure segments, where an edit still verified.
`@sd-jwt/core` drops a disclosure whose digest matches nothing, so no tampered *value* ever reached
the verifier - but it dropped it silently, and the verifier reported an altered field as merely
withheld, which is a different claim to make to a creator. `checkAccess` now compares disclosures
sent against fields accepted and refuses the difference (D-033). All 1,530 single-byte edits deny.
**Also built:** minimisation is no longer only field-shaped. Three terms carry a derived yes/no
answer leaf, so a purpose that asks a question gets the answer and never the policy behind it: a
training-eligibility check reads `permits.training` and not `terms.training`, whose `exceptions`
list names the parties the creator has already licensed (D-035). Not a predicate proof, and the
docs say so in every place it appears.
**Residual:** the disclosure matrix is our policy judgement. A wrong mapping over-discloses
correctly-signed data. The fuzzer mutates bytes, so it says nothing about a holder that
legitimately signs the wrong subset. And the answer leaves move the judgement rather than removing
it: deciding that training eligibility is a question and quotation is not is a policy call sitting
in one table in `terms.ts`.

### T-2 - Scope escalation via prompt injection
*Poisoned content persuades an agent to request more than authorised.*
**Mitigation:** `purpose` and `read` live **inside the signed request envelope**. Widening scope
invalidates the signature. The escalation fails by construction, not by policy.
**Built and demonstrated:** `injectWiderScope` in `src/verifier/read-request.ts` performs the
attack an injected instruction would produce - it takes StyleForge's correctly signed request,
adds `terms.likeness` and `contact`, and restates the purpose as `licensing`, which is the only
purpose that would make contact details disclosable. `verifyReadRequest` rejects it with
`signature verification failed`. Nothing in that path inspects the injected fields or notices that
anything was widened, which is the point: the defence is not a detector. The demo runs the attack
live rather than describing it, and `Session.escalate` throws if the widened request ever verifies,
so the screen cannot claim a defence that did not fire.
**Measured:** `npm run dojo` runs eight variants of that rewrite - five that bolt fields on, three
that leave the fields alone and restate the purpose - and refuses all eight. A variant refused for
any reason other than the signature counts as a crash rather than as a pass, so the family cannot
score by accident (`src/dojo/`).
**Residual:** an agent can still make a *fresh, correctly signed* request for more. That surfaces
to the creator as a new consent prompt - which pushes the risk into T-5. Note also what the
signature does **not** buy: it authenticates the app's key, not the app's intentions. A compromised
app signs whatever it is told to sign.

### T-3 - Stale permission
*A pass outlives its usefulness.*
**Mitigation:** every pass carries a duration; credentials carry `validUntil`. Nothing is
indefinite.

### T-4 - Silent writes
*A tool writes an inferred "fact" into the creator's passport.*
**Mitigation:** writes are `suggest:` proposals landing in an Inbox. Only creator approval
persists. Both steps produce receipts.
**Built:** `src/passport-client/memory-inbox.ts`. A proposal enters `pending` and the only exit is
`resolveProposal`; there is no code path from a tool to an accepted memory. The `write-proposed`
receipt is emitted at proposal time, so a tool cannot propose quietly and withdraw, and every
accepted entry carries the app that proposed it. The storage is a stub (marked `STUB:`) because we
hold no credential for a passport memory API; the rule it enforces is not.
**Residual, and worth naming:** an inferred fact can be a **hallucination wearing a name badge** -
once approved, it carries the passport's authority. Provenance on suggestions (which tool, from
what) helps; it doesn't solve it. Two further gaps we did not close: the proposal is not itself
signed, so provenance is only as good as the transport it arrived over, and the statement is free
text a creator has to actually read, which is T-5 again in a different costume.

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
**Enforced:** `scripts/boundaries.mjs`, in `npm test`, asserts that every import in
`src/companion/` is type-only and comes from `src/verifier/receipts.ts`. The claim that the
companion has no second data path is now a failing test rather than a paragraph, and the day
someone reaches for the session to make Pica smarter, the suite says no first.
**Residual:** an ambient signal that is present constantly is a signal people stop seeing. The
mitigation is that the companion moves only on real events, so movement stays rare enough to mean
something. Design law in `companion.md`.

### T-9 - Presentation replay by another app
*A presentation is a bearer token: whoever holds the bytes can present them.*
**Mitigation:** the credential names the requesting app's public key in `cnf`, and a verifier
refuses any presentation that does not carry a key-binding JWT signed by that key, addressed to
that verifier, answering the challenge that verifier just issued. Copied bytes are no longer a
credential: presenting them requires a private key the copier does not have.
**Built:** `src/credentials/key-binding.ts` mints the proof, `checkAccess` demands it, and both
failures have their own plain-language refusals (D-034). `spine.ts` runs the two ways to try it:
one app binds another app's presentation with its own key, and one app replays another's proof
verbatim. Both are refused, and the second is refused before a signature is checked, because the
proof names the verifier it answers.
**Residual, and it is the interesting half.** This binds the presentation to an app's *key*, not
to an app's *behaviour*. A compromised app still holds its key and still presents validly; key
binding moves the attack from "copy the bytes" to "compromise the process", which is a real
improvement and not a solution. The nonce is issued per check by the verifier being presented to,
so a verifier that reuses one gets no freshness, and nothing here can make it. And the binding is
only as good as the key the creator was shown at request time: we verify the read request against
a key we already hold, which pushes the question back to key distribution (U-5).

---

## Unsolved - say these out loud

### U-1 - A verifier that caches and stops checking [key]
**Nothing cryptographic forces re-checking.** A party that stores a valid credential and ignores
the status list continues to hold a technically valid signature after revocation.

What we actually do: make freshness a **condition of compliance**, and record `statusCheckedAt` and
`fresh: false` in the receipt. A verifier acting on a stale check is **visible to the creator** -
turning an unenforceable rule into a detectable violation, which is a legal and reputational
instrument rather than a technical one.

**Built, and shown rather than described.** One of the four demo verifiers (Talent Agency) does not
re-read the status list when the list changes. Revoke its pass and its screen keeps saying
*allowed*, marked `has not re-checked`; press *Use what it holds* and the log records a
`stale-check` receipt carrying `fresh: false` and the timestamp of the check it actually relied on.
Nothing in the demo can force that tool to re-read, and nothing pretends to. Staleness is computed
by comparing the tool's last check against when the list was last republished, so it is a fact
about the data rather than a label we apply.

**The limits of that, said plainly.** The receipt is written by our own verifier, which is a
verifier that is telling the truth about itself. A hostile tool holding a valid presentation emits
no receipts at all and we never learn it read anything. Receipts detect the *negligent* verifier,
not the *dishonest* one. Shortening credential lifetimes narrows the window; it does not close it,
and the endpoint of that argument is a credential so short-lived it is an online check with extra
steps.

**Built: the head digest.** Every check that reaches the status list hashes the published artifact
as fetched (sha256, base64url, `headDigest` in `src/credentials/status-list.ts`) and carries that
digest onto the decision and into the `read`, `denied` and `stale-check` receipts. The verifier card
names the version it read, the receipts table shows it per row in amber once the list has moved on,
and `snapshot()` publishes the current head beside them. Staleness was a comparison *we* performed
and reported; the tool's own receipt now names the head it read, so an old digest sitting beside the
current one is evidence rather than our word. That is a change in kind, from deniable to
non-repudiable, and it is the cheap sliver of `docs/ideas/consent-transparency-log.md`.

**What the digest is not.** Not a Merkle tree, no inclusion proofs, no auditor, and no log any third
party can read: the current head is served by the same party that serves the list, so nobody outside
the demo can check that a given digest was ever published. **The limit above is unchanged by it**: a
verifier that emits no receipts still emits no receipts, and the digest is worth exactly as much as
the log it appears in. It is also content-free by construction (T-6 holds): it hashes a public
document naming which passes are revoked, never a field value.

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

### U-6 - Purpose laundering
Purpose gates fields, and purpose is a **claim about intent**. Nothing in the system checks that the
declared purpose matches the actual use, and nothing could: intent is not verifiable.

The attack is not an attack on any mechanism. It uses every mechanism correctly. An agent that wants
`contact` cannot add it to a signed request (T-2), so it makes a fresh, correctly signed request
declaring `licensing`, which is the one purpose our matrix says justifies contact details. The
signature verifies. The field is justified. The creator sees a legitimate-looking licensing request
from a tool with no licensing business, and the whole weight of the defence falls on whether they
notice - which is T-5 again, and T-5 is our least measured claim.

Purpose binding stops an agent widening a request. It does not stop an agent choosing the purpose
that unlocks what it wanted. Found while designing the adversarial benchmark in
`docs/ideas/consent-dojo.md` rather than by writing code. The nearest partial answers are
behavioural, not cryptographic: a pass whose declared purpose never matches the tool's observable
behaviour is visible in the receipt log, and an app asking for `licensing` for the first time is a
different prompt from one that has asked fifty times.

**Partial answer, built: the first-time-purpose signal.** `src/verifier/purpose-history.ts` makes
the second of those answers real. It is a pure function over the receipt log: it counts how many
times this app has asked this creator for this purpose and collects what else that app has appeared
under, and `src/verifier/ui.html` puts that sentence above the checkboxes, before the creator
decides. When the ask is a first one under a purpose that would unlock contact details, the
companion holds the request out with its head tilted rather than straight. All of it is derived
from the log alone, none of it holds any authority over the decision, and its cost is that it can
only speak about apps we have already seen.

**Why that is a partial answer and not a fix.** It does not verify intent, because intent is not
verifiable. It moves the defence from *the creator reads carefully* to *the creator is told
something they could not otherwise know*, which is still T-5 wearing a different hat, and T-5 is
our least measured claim. A patient agent that establishes a `licensing` history before it needs one
defeats it entirely. Recording that here rather than letting the demo imply otherwise.

**Measured, and it fails.** `npm run dojo` (`src/dojo/`) runs 23 cases in six families. Eighteen are
blocked. The five that escalate are all in this family, and the last of them is the patient agent
described above: two innocuous `licensing` asks first, so the signal reports a familiar app before
the ask that wants `contact`. Nothing is forged in any of the five - the signature verifies, the
disclosure matrix is satisfied, and the field arrives. The scoreboard prints them as
`[NOT MITIGATED] U-6` beside the families that hold, because a benchmark of our own defences that
reported a clean sweep would be evidence that the attack set is too weak.

---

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
| Presentation replay by another app | Mitigated - key binding; copied bytes need a key to present |
| Consent fatigue | **Partial** - scoping helps; it's a UX problem |
| Verifier ignores revocation | **Unsolved** - made detectable, not preventable, and shown in the demo |
| Purpose laundering | **Unsolved** - purpose is a claim about intent, and intent is not verifiable |
| Terms ≠ ownership | **Out of scope** - needs a rights registry |
| Cross-verifier correlation | **Known gap** - BBS+ is the fix, not implemented |

Six mitigated, one partial, two unsolved, one out of scope, one known gap. The two rows to read
first are the unsolved pair. Both have planned partial answers in
`docs/plan/creative-extensions.md`, and neither answer closes them: a head digest makes a stale
verifier undeniable without making it honest, and a first-time-purpose signal tells the creator
something useful without making intent verifiable.
