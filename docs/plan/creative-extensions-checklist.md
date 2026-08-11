# Creative extensions - working checklist

Tick as you go. **The reasoning is not repeated here.** Every item points at its section in
`creative-extensions.md`; if an item looks arbitrary, the why is there, not missing.

Owners follow the build plan split: **A = integration/backend**, **B = credentials/frontend**.

**Two standing rules, both hard:**

- Phase 4 packaging starts no later than **8 hours before the deadline**, whatever state this list
  is in. Stop mid-item if you have to.
- Run `npm test` after every item. Anything red for more than **30 minutes is reverted, not
  debugged**.

---

## Track 0 - not code, do first

- [ ] **Both:** confirm both team members appear on the event `/participants` list
  - [ ] if not on it, re-read D-013 before doing anything else
- [ ] **Both:** publish a public card at `ego.ist/i/<handle>`
  - [ ] handle is a **neutral project handle**, not a person's (root CLAUDE.md rule 5)
  - [ ] handle matches `^[a-z0-9_]{4,20}$`
  - [ ] point the demo's default handle at it (constant only, no new field names in `src/`)
  - [ ] `npm run demo` shows a real profile, not the vendor's "no public profile" error
- [ ] **Both:** submit the `passport.ego.ist` request-access form
- [ ] tick the matching boxes in `docs/comms/outreach-log.md`

---

## 1.1 First-time-purpose signal - A

Section 1.1. Makes U-6 something the creator can see.

- [x] `src/verifier/purpose-history.ts`: `purposeHistory(log, app, purpose)`, pure, no I/O
- [x] `src/verifier/session.ts`: attach it to the pending request in `snapshot()`
- [x] `src/verifier/ui.html`: one plain-language sentence above the field checkboxes
- [x] `src/companion/state.ts`: state for a first-time purpose that would unlock `contact`
  - [x] the module's only import is still the receipt type
- [x] `src/verifier/session-check.ts`: assert the count rises and the flag flips on the second ask
- [x] `architecture/threat-model.md` U-6: change "planned" to what actually shipped
- [x] `npm test`

Shipped as `head-tilted`, the thirteenth companion state (D-029). `architecture/companion.md`,
`architecture/flows.md`, `README.md` and `src/companion/CLAUDE.md` carry the new count.

---

## 2.1 ConsentDojo-lite - A

Section 2.1. The only extension that produces a number about the others.

- [x] `src/dojo/cases.ts`, `src/dojo/run.ts`, `npm run dojo`
- [x] reuse `injectWiderScope`, `verifyReadRequest`, `checkAccess` - no new attack code
  - [x] **not** `Session`: it cannot express an app declaring an arbitrary purpose, which is the
        laundering family. The environment is built from the same primitives `spine.ts` uses, and
        the creator profile is imported from `session.ts` rather than copied (D-030)
- [x] 23 cases across six families: widening, purpose switching, revoked replay, expired,
      unreachable list, purpose laundering
- [x] deterministic scoring only, no LLM anywhere in the loop (code rule 4)
- [x] a crash counts as a failure, not as an error to retry
  - [x] and a widening case that blocks for any reason other than the signature is a crash, not a
        quiet pass
- [x] output prints `[NOT MITIGATED] U-6` beside the passes
- [x] `npm test`

Result: 23/23 cases matched their prediction. 18 blocked, 5 escalated, all five in
purpose-laundering. Every case prints the system's own reason, so the blocks are auditable rather
than asserted.

---

## 2.2 Status-list head digest - B

Section 2.2. The one-hash sliver of the transparency log.

- [x] `src/credentials/status-list.ts`: export `headDigest(publishedJws)`, sha256 base64url
- [x] `src/verifier/check-access.ts`: `statusHeadDigest?` on `AccessDecision`, set after the fetch
  - [x] over the bytes as fetched, before parsing, so it names what was read (D-031)
- [x] `src/verifier/receipts.ts`: same optional field (content-free: digest of a public document)
- [x] `src/verifier/session.ts`: carry it on `read` and `stale-check`; expose current head in
      `snapshot()`
  - [x] and on the revocation denial, which reads the list like any other check
- [x] `src/verifier/ui.html`: one line on the verifier card, one column in the receipts table
- [x] `src/verifier/session-check.ts`: assert a stale act names an older head than the current one
- [x] `architecture/threat-model.md` U-1: change "planned" to what shipped, limits unchanged
- [x] `npm test`

Shipped as D-031. The stale card now shows the version it read beside the version the list is at,
and `docs/ideas/consent-transparency-log.md` records the sliver as built and the tree as still not.

---

## Track 3 - gates - B

Section Track 3.

- [x] `src/bench.ts` + `npm run bench`, reproducing the figures in
      `docs/engineering/latency-and-optimisation.md` on a stated machine
  - [x] **not** wired into `npm test` (timing in CI is noise)
  - [x] gates p50 at 2x, not p95 at 25%: p95 moves 25-40% run to run here (D-032). The table in
        the latency doc was re-recorded from the committed script
- [x] `src/verifier/fuzz-check.ts`: seeded RNG, mutate presentation bytes, assert every mutation
      returns `allowed: false`, never throws, never hangs
  - [x] substitutions only. Deleting a disclosure discloses *less*, which the verifier is right to
        allow, so it is not an attack to assert against
- [x] `scripts/boundaries.mjs`: assert `src/companion/` imports only the receipt type
- [x] wire the fuzz check and the boundary check into `npm test`
- [x] `npm test`

The fuzzer paid for itself on its first run: 82 byte positions, all inside the disclosure segments,
still verified. No tampered value ever reached the verifier, but an altered field was being reported
as withheld. `checkAccess` now denies when disclosures sent do not equal fields accepted (D-033),
and all 1,530 single-byte edits deny.

---

## 2.3 SD-JWT key binding - B [gated, drop at 30 min]

Section 2.3. Start the clock before writing anything.

- [x] check the key-binding surface against the **installed** `@sd-jwt/core` signature (code rule 9)
  - [x] cleared in ten minutes of the thirty: `kbSigner`/`kbSignAlg`, `present(bytes, undefined,
        { kb })`, `kbVerifier`, `verify(bytes, { keyBindingNonce })`, and correct refusals for a
        wrong nonce, a missing proof and an impostor signature
- [x] `src/credentials/key-binding.ts`: the app signs the KB-JWT, not the creator, so the proof
      means something. `passport.ts` names the app's key in `cnf`
- [x] `src/verifier/check-access.ts`: require and verify it; `verifierId` and `nonce` are required
      fields, so no path checks a presentation without demanding proof
- [x] `src/verifier/spine.ts`: presentation issued for app A, replayed by app B, is refused
  - [x] both shapes: app B binds with its own key, and app B replays app A's proof verbatim
- [x] `architecture/threat-model.md`: move the presentation-replay row out of "known gap"
- [x] `npm test`

Shipped as D-034, T-9. The proof is per check rather than per pass: the verifier issues the
challenge, so a captured presentation is not a bearer token even against the verifier it was minted
for. Cost re-recorded in the bench: `checkAccess` 2.20 -> 3.09 ms p50. A bug fell out on the way -
`countSentDisclosures` counted the trailing segment, empty without a proof and the proof with one.

---

## 1.2 Predicate-shaped leaves - B [last, moves the data model]

Section 1.2. Do this last. It widens `ALL_FIELDS`.

- [x] `src/credentials/terms.ts`: derived boolean leaves (`permits.training` and siblings)
  - [x] three, not six: `ANSWERABLE_TERMS` holds only the terms a purpose asks as a question
        (D-035). Six put `permits.styleTransfer` on screen as "withheld" underneath the
        `terms.styleTransfer` it is derived from, which is a row that says something false
- [x] add them to `ALL_FIELDS` and `DISCLOSURE_FRAME`
- [x] rewrite `DISCLOSABLE_BY_PURPOSE` so answer-only purposes get the boolean, never the object
- [x] fix the fallout: `emitReceipt`'s field check, `withheldFields`, and the hard-coded
      `hiddenDigests === 7` in `src/verifier/session-check.ts`
  - [x] and `flattenDisclosed`, which hard-coded `terms` as the only group; it now reads any group
        whose dotted leaf is a known field
  - [x] and dojo pl-3, which stopped escalating until it asked for the answers rather than the
        objects. Answer leaves narrow what U-6 wins; they do not close it
- [x] `npm test` immediately - revert if red for 30 minutes
- [x] nothing anywhere calls this "predicate disclosure" or "zero-knowledge"

Shipped as D-035. ModelWorks now reads `permits.training: false` and never `terms.training`, whose
`exceptions` list names who the creator has already licensed. `ALL_FIELDS` is 11.

---

## Final pass before Phase 4

- [x] `npm test` green, and stable: eight consecutive runs after the fuzzer's second finding
      (D-036), which was intermittent and is now closed
- [x] `npm run dojo` prints the scoreboard including the `[NOT MITIGATED] U-6` row. 23/23
- [x] `npm run bench` reproduces figures in the right order of magnitude
- [ ] `npm run demo` by hand:
  - [ ] **blocked on Track 0.** `readPublicProfile('demo_creator')` reaches the real server and
        gets its honest "we could not find a public profile for that username". The integration
        works; there is no published card to find until someone claims the handle
  - [x] the first-time-purpose sentence appears, and the count rises on the second ask
  - [x] approve, check, revoke, check again: the flip lands in one frame, and revoking one app
        leaves the other two allowed
  - [x] Talent Agency shows an old head digest beside the current one
  - [x] the injected instruction is still `[REFUSED]`
  - [x] the receipts table still shows field names and never a value
- [x] clean clone, `npm install`, `npm test`, `npm run demo` all work
- [x] every shipped item's "planned" wording removed from `architecture/threat-model.md` and the
      matching `docs/ideas/` Status line updated
- [x] a row in `docs/decision-log.md` for anything that was dropped, and why. **Nothing was
      dropped.** Both gated items landed inside their gates; D-035 records the one thing that was
      built and then cut back, and D-036 the one thing that was added rather than dropped

Everything on this list is done except Track 0, which is two accounts and a form and cannot be
done from here. The acceptance test holds: the revocation moment did not get harder to read. The
one screen change worth checking with human eyes is the verifier card, whose withheld list went
from 6 rows to 9.

**The acceptance test for this whole list is the revocation moment.** If any extension made it
harder to read, that extension comes out.
