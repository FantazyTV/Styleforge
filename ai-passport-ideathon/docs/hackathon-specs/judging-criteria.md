# Judging Criteria - and how we score against each

Three published criteria. Below each: what it literally asks, and the specific thing in our build
that answers it. If a feature doesn't map to a row here, it is not load-bearing for the score.

---

## 1. Privacy and Risk

> *"The entry avoids collecting more information than needed. It names the main risks or misuse
> concerns and explains how the design reduces them."*

Two separate asks: **minimisation** and **named risks with mitigations**.

| What we show | Where |
|---|---|
| Verifier receives only the fields its stated purpose requires - selective disclosure, not full-record sharing | `src/credentials`, demo step 3 |
| Verifier learns *whether* terms permit a use, not the creator's whole licence file | Predicate-style disclosure |
| Receipts are content-free - the log proves access happened without restating what was read | `src/verifier`, activity view |
| The companion reads the receipt stream only, so it renders field names and never values | `src/companion`, threat model T-8 |
| Named misuse table with a mitigation per row, including ones we did *not* fully solve | `architecture/threat-model.md` |

**The differentiator:** most entries will list risks. Few will name a risk they failed to mitigate
and say so. Do that - it reads as engineering maturity to both the judge and the security-researcher
co-founder, and it is the honest position.

---

## 2. User Control

> *"The entry shows how the person stays in control. It explains who can access what, what can be
> changed, and what can be revoked."*

Three sub-questions, answered literally and on screen.

| Sub-question | Our answer |
|---|---|
| Who can access what? | A pass scoped to one app, one category, one duration. Visible list of live passes. |
| What can be changed? | Terms are editable; an edit issues a new credential version and supersedes the old. Requests can be *edited before approval*, not just accepted or denied. |
| What can be revoked? | Any pass, instantly, with the downstream verifier's next check flipping to invalid **on screen**. |

The companion (`architecture/companion.md`) is the ambient half of this criterion. A log nobody
opens is not control, it is paperwork; a character that moves only when a real receipt lands turns
the same information into something the creator notices without looking for it. The `stale` state
matters most: it makes the one limitation we cannot engineer away (U-1) visible instead of buried.

**The differentiator:** revocation that is *demonstrated*, not asserted. Almost every entry will
have a "Revoke" button in a mockup. Ours has to actually change a verifier's answer live. That
ten-second moment is the single highest-value thing we build.

---

## 3. Clear AI Passport Use

> *"The entry explains exactly how AI Passport is used. It should be clear what context,
> permission, proof, or access is being carried, checked, granted, or revoked."*

This criterion rewards **fluency in Egoist's own model**, not invention. Use their vocabulary
exactly: card, pass, read request with purpose and duration, suggest/inbox proposal, content-free
receipt, category.

| Their primitive | Our use |
|---|---|
| Card / public profile | Real `egoist-cards` MCP read - the creator's public passport |
| Pass (one app, one category, one duration) | The consent grant; scoped and revocable |
| Read request (`read:` + purpose + duration) | Verifier asks for named consent fields, with purpose |
| Suggest / Inbox | New inferred terms land as a proposal, never auto-written |
| Receipt | Emitted per read and per proposed write |
| **What we add** | Cryptographic *proof* - Egoist today carries permissioned memory, not verifiable claims |

**The differentiator:** stating plainly which half is real integration and which half is a
spec-faithful stub, and why. Judges can tell. Pretending otherwise loses more than it gains.

---

## The six things judges look for

From the brief, mapped to where we answer them:

1. **A real problem** -> documented, cited evidence (`docs/research/problem-evidence.md`) - not a
   hypothetical
2. **A specific user or group** -> one named creator persona, not "creators" in general
3. **A clear use of AI Passport** -> criterion 3 above
4. **A reason the solution should travel across tools** -> consent that dies at the app boundary is
   the whole problem; this is our strongest structural argument
5. **A privacy-aware design** -> criterion 1 above
6. **A clear first version** -> an explicit "v1 is exactly this, and here is what v1 deliberately
   omits" section

Item 6 is the one teams forget. Scope discipline is itself a judged quality.

---

## What is *not* scored

There is no criterion for technical difficulty, novelty, visual polish, or market size. Effort
spent there buys interview credibility, not points. Budget it as such.
