# Deck outline

**Status: content drafted, not laid out.** Structure per `docs/hackathon-specs/submission-checklist.md`:
problem -> the one demo -> architecture diagram -> misuse/mitigation table -> v1 scope. Ten slides,
built to be skimmed in the compressed window a judge reading ~82 entries actually has
(`docs/research/people-and-judges.md`). Paste into Slides/Canva; nothing here is final wording for
the video, which has its own script (`docs/plan/demo-video-script.md`).

Reminder while building this: Erin is a creator first, not a protocol engineer
(`docs/hackathon-specs/submission-checklist.md`, "Short summary" note). If a slide's first line
contains "SD-JWT," rewrite it. The cryptography is *how*, not *what*.

---

## 1. Title

**Consent Passport for Creators**
A creator's consent should travel with their work.

Altruistic Humans · AI Passport Ideathon, Egoist Machines · Track: Creative, Lane: Build

## 2. The problem

**Consent arrives as litigation, because it has nowhere else to live.**

- Bartz v. Anthropic: final approval 20 July 2026, N.D. Cal. `[VERIFIED]`
- ~$1.5B for ~500,000 works, ~$3,000/work, per the Authors Guild `[VERIFIED]`
- A class action pays creators *after* the harm. There is still no way to say, *in advance*, what
  is permitted, in a form a machine can check.

Visual: the Bartz citation card, pulled straight from the live site's Problem section.

## 3. Structurally, consent is attached to the wrong object

Three columns: **C2PA** (a file) · **RSL / robots.txt** (a site) · **A licence page** (prose).
None of them attach to the creator. Ours does - to the AI Passport.

## 4. The one demo

**A creator grants an AI tool a scoped, time-bound pass. The tool proves compliance. The creator
revokes it. The tool's next check fails.** Live, on screen, under ten seconds.

This slide is a placeholder for the embedded video, or a 3-frame storyboard: pass active ->
Revoke pressed -> verifier flips to `[REFUSED]`. Do not describe the flip in bullet points if the
video is on the slide; let it play.

## 5. How it works, in Egoist's vocabulary

Six steps as a horizontal strip: **Card -> Read request -> Decision -> Pass -> Receipt -> Revoke.**
One line each, taken directly from the live site's "How it works" section so the deck and the site
never say this two different ways.

## 6. Architecture at a glance

Reproduce the diagram in `architecture/overview.md` (creator's card / credential / passes -> SD-JWT
disclosure + status list -> requesting app -> receipt log -> companion). Caption: **what's real
(the card, the crypto) and what's a faithful stub (the pass/receipt vocabulary), stated once, in one
sentence** - pull verbatim from the site's honesty table so the deck and the artifact agree exactly.

## 7. Privacy and Risk - shown, not asserted

The one-slide table from `architecture/threat-model.md`: six mitigated, one partial, two unsolved,
one out of scope, one known gap. Lead with the two unsolved rows, not the six mitigated ones - a
judge who has read three decks that only list mitigations will notice the difference.

| Risk | Status |
|---|---|
| Over-disclosure | Mitigated |
| Prompt-injection scope escalation | Mitigated |
| Verifier ignores revocation | **Unsolved** - detectable, not preventable |
| Purpose laundering | **Unsolved** - intent is not verifiable |
| Terms are not ownership | Out of scope |
| Cross-verifier correlation | Known gap (BBS+) |

*(Full eleven rows on the live site and in the repo; six here keeps the slide legible.)*

## 8. Measured, not claimed

Three numbers, each reproducible by a named script:

- **23 adversarial cases, six families, 18 blocked** - `npm run dojo`. The five that escalate are
  all purpose laundering, printed as `[NOT MITIGATED]` in the tool's own output.
- **400 seeded single-byte edits of a presentation, all denied, every run** -
  `src/verifier/fuzz-check.ts`, in `npm test`. A one-off exhaustive sweep of all 1,530 byte
  positions (D-033) also denied at every one; that full sweep is not part of the routine gate
  because it takes ~4 seconds against the seeded run's ~1, so don't quote 1,530 as something
  `npm test` reproduces on every run - it doesn't, 400 does.
- **Under 2ms p50 to verify a presentation** (0.94ms reproduced on this machine, 11 Aug 2026; run
  `npm run bench` for the current number - it moves 25-40% run to run on sub-millisecond
  operations, D-032, which is why the deck says "under 2ms" and not a specific decimal). The only
  slow step is the network fetch of the status list, which is the thing that has to be a fact held
  by someone else.

## 9. What v1 deliberately omits

BBS+ unlinkability · a full transparency log (built a one-hash sliver instead) · macaroon-style
delegation · watermarking (deliberately, not for lack of time - the literature is weak and it is
directly in the interview's likely line of critique).

**Scope discipline is the point of this slide**, not an apology for one
(`docs/hackathon-specs/judging-criteria.md`, item 6).

## 10. Close

**Live:** `passport.ahmedxsaad.me` · **Repo:** `github.com/ghassenov/ai-passport-hackathon`

*"Egoist Machines carries permissioned memory. We built the proof layer it doesn't have yet."*

---

## Build notes

- Reuse the live site's own copy wherever a slide says the same thing the site does - two different
  wordings for one fact invites a judge to wonder which is accurate.
- No slide should introduce a claim that isn't already in the repo somewhere. If it's not written
  down elsewhere, it doesn't go in the deck first.
- Keep slide 7 and slide 8 in that order. The risk table first, the numbers second - the numbers
  back up the honesty, they don't substitute for it.
