# Build plan - the remaining hours

**Now:** 11 Aug 2026. **Deadline:** 12 Aug, 11:45pm BST. **Realistic working time: ~30 hours across
two people.** This plan is scoped to that, not to 48.

Two engineers. Split by **A = integration/backend**, **B = credentials/frontend**. Sync at each
checkpoint.

---

## Phase 0 - Ground truth (1.5h, both)

The one phase where being wrong is expensive later.

- [x] **A:** Add the MCP server and **introspect the six tools' real parameter schemas.**
      `claude mcp add --transport http egoist-cards https://ego.ist/api/cards/mcp`
      Write what you find into `docs/research/ai-passport-primitives.md`. Do not code against
      guesses.
- [x] **A:** Confirm `read_public_profile` returns something usable for a real creator card.
- [x] **B:** Pick the credential stack and verify the libraries actually work before committing -
      VC 2.0 + SD-JWT (RFC 9901) + Bitstring Status List v1.0. Get one credential signed and one
      selective disclosure verified end-to-end in a scratch file.
- [ ] **Both:** Submit the `passport.ego.ist` request-access form. Costs nothing, might land.
- [x] **Decision gate:** if the SD-JWT library fight exceeds 90 minutes, fall back to plain signed
      JWS with per-field hashes and *say so* in the docs. The concept scores; the library doesn't.

**Met**, 2026-08-11, except the request-access form, which stays open in
`docs/comms/outreach-log.md`. Introspection is recorded in D-016 and corrected one standing
assumption: `egoist-cards` is the waitlist card design tool, not a passport data API, and only
`read_public_profile`, `get_design_guide` and `search_shapes` are anonymous. The credential stack
verified inside the 90-minute gate (D-017), so the signed-JWS fallback never fired. On the second
box: `read_public_profile` returns usably, and for the handles we have it returns the *no public
profile* branch, which is why publishing a real card is Track 0 in `creative-extensions.md`.

**Exit condition:** a real MCP call returning real data, and one signed credential verifying.
If Phase 0 doesn't exit by hour 2, cut scope immediately - see Contingencies.

---

## Phase 1 - The spine (5h)

Build the loop end to end, ugly. No styling.

- [x] **A:** Verifier service - issues a read request carrying `read:[...]`, `purpose`, `duration`.
- [x] **A:** Pass store - a pass is (app, category, duration, status). In memory is fine.
- [x] **B:** Consent credential schema - allowed uses, attribution required, no-training flag,
      likeness/voice scope, expiry. See `architecture/data-model.md`.
- [x] **B:** Issue -> hold -> present, with selective disclosure driven by the request's declared
      purpose.
- [x] **Both:** Status list wired so a pass can be marked revoked and a verifier check reads it.

**Exit condition: the revocation flip works in a terminal.** Nothing else matters until this does.

**Met**, 2026-08-11. `npm run spine` runs issue -> request -> narrow -> grant -> disclose -> verify
-> revoke -> refuse, and asserts each step rather than printing a transcript. Also covered there:
fail-closed on an unreachable status list, an expired credential and a wrong signing key; a widened
request breaking its own signature; per-app revocation leaving a second app's pass valid; and
receipts carrying field names with no values.

---

## Phase 2 - The demo surface (6h)

Now make it visible. This is what the judge actually sees.

- [x] **B:** Creator view - the card (real, from MCP), the terms, the live passes list.
- [x] **B:** The **request screen**: company, fields, purpose, duration, and
      **Approve / Edit request / Deny**. The *Edit request* path is the highest-value UI detail in
      the build - it is the clearest possible expression of "user control." Do not skip it.
- [x] **A:** Verifier view - what the tool asked for, what it received, what it did *not* receive.
      Showing the withheld fields as withheld is the whole data-minimisation argument, visually.
- [x] **A:** **Receipt log** - content-free, one entry per read and per proposed write.
- [x] **B:** The revocation button, and the verifier's check flipping to invalid on screen.

**Exit condition:** you can perform the ten-second revocation moment for a stranger without
narrating what they're supposed to be seeing.

**Met**, 2026-08-11. `npm run demo` serves both screens in one frame at a laptop viewport: creator
on the left, the tools asking on the right, receipts across the bottom. Revoke on the left and the
verifier's verdict flips from `[ALLOWED]` to `[REFUSED] Access revoked by the creator.` on the
right, with two receipts appended, in one action. `npm run demo:check` asserts the same sequence
without a browser. The card lookup is a real MCP call whose failure is shown verbatim (D-020); the
verifier re-checks on republication (D-021); a spent `once` pass flips its own bit (D-022).

Carried into Phase 3: the receipt log has no `write-proposed` entries yet, because the inbox does
not exist yet. The log itself is built and every read, refusal and revocation writes to it.

---

## Phase 2.5 - The companion (3h, B) [gated]

Pica. Design law and the twelve states are in `architecture/companion.md`; the choice is ADR-005.

**Preconditions, all three required before this phase starts.** If any is unmet, skip to Phase 3
and cut the companion entirely (D-015, option 1). It is the designated cut path and dropping it
costs nothing that is scored.

- [x] The revocation flip works end to end
- [x] Receipts are emitted on every read and proposed write
- [x] At least 12 hours remain

Then:

- [x] **B:** State machine over the receipt stream. Ten of the twelve states are enough for the
      demo; `stale` and `unverifiable` are not optional, they are the two that carry the argument.
- [x] **B:** Subscribe to the receipt stream only. No second data path, no access to field values.
- [x] **B:** Transition log, so any state can be traced back to the receipt that caused it. This is
      what makes the design law checkable rather than claimed.
- [x] **B:** Verify the companion holds no code path to a verification result (root CLAUDE.md, code
      rule 4).

**Exit condition:** the companion moves only when a receipt lands, and going offline produces the
translucent state rather than a calm one.

**Met**, 2026-08-11, after Phase 3 rather than before it. `src/companion/state.ts` is one pure
function from the receipt log to one state; `Session.snapshot()` calls it and the page draws it in
the sticky header, so Pica is in frame during the revocation moment without competing with it. All
twelve states are built. Eleven are derived server-side from receipts; `translucent` is set by the
page when the stream drops, because that blindness is a thing only the reader can observe (D-026).
There is no separate transition log: the state names the receipt id under it and `demo:check`
replays the whole log asserting that every state traces to a row that is actually in it.

## Phase 3 - The inbox and the adversarial layer (4h)

- [x] **A:** `suggest:` proposal -> inbox -> approve/reject. Nothing writes silently.
- [x] **A:** **Purpose-binding**: the purpose is inside the signed request, so injected text cannot
      widen scope. Build the attempted-escalation case and show it failing.
- [x] **B:** Freshness requirement - a verifier that doesn't re-check the status list produces a
      stale-check receipt, making non-compliance *visible* even though it can't be prevented.
- [x] **Both:** Write `architecture/threat-model.md` properly, including the risks you did **not**
      solve.

**Met**, 2026-08-11. The inbox is live on the creator screen: a tool suggests, the proposal sits
there doing nothing, and rejecting leaves no memory (D-023). The poisoned-document case runs for
real rather than being described - a request StyleForge already signed is widened and restated as
`licensing`, and verification fails with `signature verification failed` before any consent prompt
is raised (D-024). Talent Agency is a verifier that does not re-read the status list, so revoking
its pass leaves it holding a visibly stale allow and its next read logs a `stale-check` receipt
carrying `fresh: false` (D-025). The threat model now records what each of those actually buys,
including the part where receipts detect a negligent verifier and not a dishonest one.

`npm run demo:check` asserts all three without a browser.

---

## Phase 3.5 - Creative extensions (variable) [gated]

Detail in `creative-extensions.md`, tick boxes in `creative-extensions-checklist.md`. Read it
there; this block only says when the phase may run.

**Precondition:** Phase 4 still starts no later than 8 hours before the deadline, whatever state
this phase is in. That is not negotiable and this phase does not borrow against it. Every item in
`creative-extensions.md` is ordered so that an unfinished one drops without breaking what is green,
and anything that leaves `npm test` red for more than 30 minutes is reverted rather than debugged.

- [ ] **Both:** Track 0, none of which is code. Confirm we are on `/participants`; publish a public
      card at `ego.ist/i/<handle>` under a neutral project handle so the demo's one live call
      returns a real profile; submit the request-access form.
- [ ] **A:** First-time-purpose signal, so U-6 purpose laundering becomes something the creator can
      see rather than something only the threat model knows about.
- [ ] **A:** ConsentDojo-lite (`npm run dojo`), deterministic, roughly 20 cases, printing
      `[NOT MITIGATED] U-6` alongside the passes.
- [ ] **B:** Status-list head digest carried on receipts, the cheap sliver of the transparency log.
- [ ] **B:** The three gates: `npm run bench`, fail-closed fuzz, import-graph check.
- [ ] **B:** SD-JWT key binding. Gated on checking the installed API first; drop at 30 minutes.
- [ ] **B:** Predicate-shaped boolean leaves. Last, because it moves `ALL_FIELDS`.

**Exit condition:** the ten-second revocation moment is no harder to read than it was before this
phase started. If any extension makes it harder, that extension comes out.

---

## Phase 4 - Packaging (6h)

Start this **no later than 8 hours before the deadline.** Teams lose here, not in the build.

- [ ] **B:** Demo video, **under 3 minutes**, ending on the revocation flip. Script it; don't
      improvise. Record twice. The companion is the second signal in that moment and never the
      first: if it is doing the explaining, the verifier view is not clear enough.
- [ ] **A:** Deck - problem -> demo -> architecture diagram -> misuse/mitigation table -> v1 scope and
      what v1 deliberately omits.
- [ ] **A:** README readable by a non-engineer. Clean clone, runs.
- [ ] **B:** Fill every Devpost field per `docs/hackathon-specs/submission-checklist.md`, in
      Egoist's vocabulary.
- [ ] **Both:** Source-check pass. Every figure labelled by type. No claim of an API call we didn't
      make.

---

## Phase 5 - Submit (2h buffer, mandatory)

- [ ] Submit with **at least two hours to spare.** Devpost cutoffs are hard and the final hour is
      the worst time to discover an upload problem.
- [ ] Verify from a logged-out browser that the links resolve.

---

## Contingencies

| If | Then |
|---|---|
| MCP introspection fails entirely | Build against the public card *page*, document the blocker honestly, keep everything else |
| SD-JWT libraries eat >90 min | Signed JWS + per-field hashes; explain the tradeoff in the docs |
| Running >4h behind at Phase 2 exit | Cut the companion first (Phase 2.5), then the inbox. Keep revocation, receipts, purpose-binding |
| Running >8h behind | Cut to: real MCP read + revocation flip + receipts + threat model. That still scores on all three criteria |
| Erin replies granting memory API access | Pivot the memory half to real calls - but only if ≥12h remain. Otherwise note it and keep the stub |
| Phase 3.5 is still running 8h before the deadline | Stop it mid-item and start Phase 4. Revert anything that is not green. Phase 3.5 is entirely upside and cutting it costs nothing that is scored |
| The `ego.ist` card in Track 0 cannot be published | Keep the honest failure path the demo already shows, and say in the deck that the live call returns the vendor's own *no public profile* response verbatim |

## The three things that must ship

If everything else burns:

1. **The revocation flip**, demonstrated live
2. **Content-free receipts** for every access
3. **The threat model**, including unsolved risks

Those three map one-to-one onto the three judging criteria. Everything else, the companion
included, is upside.
