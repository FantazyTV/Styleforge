# Submission Checklist - the Devpost form

Fill every field in **Egoist's own vocabulary** (card, pass, read request, purpose, duration,
suggest, inbox, receipt, category). The form fields map almost one-to-one onto the judging
criteria; treat each as a scored answer, not admin.

---

## Fields

- [ ] **Team name** - Altruistic Humans
- [ ] **Track and lane** - Creative / Build
- [ ] **Short summary** - one paragraph, no jargon, leads with the creator not the crypto
- [ ] **The problem you are solving**
- [ ] **The user or group affected** - one named persona, specific
- [ ] **How AI Passport is used**
- [ ] **What context, permission, proof, or access is involved**
- [ ] **Who controls access**
- [ ] **What can be revoked or changed**
- [ ] **Risks or misuse concerns**
- [ ] **File or link** to build / mockup / deck / memo

## Attachments

- [ ] Demo video, **under 3 minutes**, ending on the live revocation moment
- [ ] Repo link (public, README readable by a non-engineer)
- [ ] Deck: problem -> the one demo -> architecture diagram -> misuse/mitigation table -> v1 scope
- [ ] Threat model, linked not embedded (depth without bloating the main read)

---

## Drafting notes per field

**Short summary.** Erin is a creator with a 500K+ audience, not a protocol engineer. If the first
sentence contains "selective disclosure" we've lost her. Lead with the creator's experience; the
cryptography is *how*, not *what*.

**The problem.** Open with documented evidence, not a hypothesis. The Bartz v. Anthropic settlement
gives a real number and a real date. Cite it precisely and attribute it (see
`docs/research/problem-evidence.md` for the exact figures and their sources).

**The user.** Name one person. "Independent creator with a tutorial back-catalogue who licenses
selectively" beats "creators and rights-holders."

**How AI Passport is used.** Walk the loop in their words: card -> read request with purpose and
duration -> approve/edit/deny -> pass -> receipt -> revoke. Say explicitly which parts are live
integration and which are stubbed to spec.

**Who controls access.** One sentence: the creator, always, per-app and per-category, with no
default-on. Then show the passes screen.

**What can be revoked or changed.** Distinguish the two - *revoke* kills a pass; *change* issues a
new credential version that supersedes the old. Most entries will conflate them.

**Risks or misuse concerns.** Include at least one risk we did not fully solve, stated plainly.
Candidates: a downstream system that caches a credential and ignores revocation; consent fatigue
turning approval screens into wallpaper; a signed claim that is precise about *terms* but says
nothing about whether the underlying work is really the creator's.

---

## Before submitting

- [ ] Every statistic labelled with its source and its type (vendor report, court record, company
      claim, founder estimate)
- [ ] No claim that we called an API we did not call
- [ ] Video renders and plays from the link, on someone else's machine
- [ ] Repo clones and runs from a clean checkout
- [ ] Submitted **well before** 11:45pm BST on 12 Aug - Devpost cutoffs are hard and the queue is
      worst in the final hour
