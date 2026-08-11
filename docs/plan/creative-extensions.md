# Creative extensions - what to build next, and what not to

**Working from this?** Use `creative-extensions-checklist.md`. It is the same plan as tick boxes,
with no reasoning repeated, so the why lives here and only here.

**Planned, not built.** Nothing in this file ships until it is in `src/` and green under
`npm test`. It is a plan, not a description of the system. The deck and the README describe only
what runs (`docs/CLAUDE.md` rule 5 applies to `ideas/` and `engineering/`; the same honesty applies
here).

**One flag, stated once.** Phase 4 packaging is what Erin actually scores: the video, the deck, the
README, the Devpost fields. Nothing in this file touches it. If Phase 4 is not done, none of this
counts. The build order below is arranged so that any unfinished item can be dropped without
breaking what is already green.

---

## How this was ranked

Three constraints decide what is worth building:

- The entry is scored on **Privacy and Risk**, **User Control**, **Clear AI Passport Use**.
  Technical difficulty and novelty are explicitly not scored
  (`docs/hackathon-specs/judging-criteria.md`).
- The interview is with an ML security researcher, who reads the threat model, the repo and the
  honest limits (`docs/research/people-and-judges.md`, `[INFERRED]`).
- Four of the five proposals in `docs/ideas/` cost days to weeks. Each has a **cheap sliver** that
  carries most of the argument. The slivers are what this plan builds. The rest gets named as
  deliberately omitted, which the submission checklist asks for under "a clear first version".

---

## Track 0 - not code, do first

Largest single effect on the score per minute spent, and none of it is engineering.

| # | Action | Why |
|---|---|---|
| 0.1 | Confirm both team members appear on the event `/participants` list | Open item in `docs/comms/outreach-log.md` (D-013). If we are not on it, everything else is moot. Do this before writing any code. |
| 0.2 | Publish a public card at `ego.ist/i/<handle>` under a neutral project handle, then point the demo's default handle at it | Today the demo's one live external call returns ego.ist's verbatim *"we could not find a public profile for that username."* Honest, and thin on camera. A real Tier-3 response turns **Clear AI Passport Use** from a claim into a screen: a real Egoist card, then that card's owner's consent terms travelling into a tool. |
| 0.3 | Submit the `passport.ego.ist` request-access form | Open item. Costs nothing. If it lands with time to spare it triggers the Phase-0 pivot in `build-plan-48h.md`. |

Constraint on 0.2: the handle must match the server's own regex `^[a-z0-9_]{4,20}$`
(`[VERIFIED]`, introspected 2026-08-11, recorded in `docs/research/ai-passport-primitives.md`).
It must be a project handle, not a person's, per root CLAUDE.md rule 5. **No guessed field name
enters `src/`**: `src/passport-client/cards-mcp.ts` parses the `ok` envelope and passes the payload
through untouched, and `src/verifier/ui.html` renders whatever keys arrive as a definition list.
The only code change 0.2 requires is the default handle constant.

---

## Track 1 - what the judge sees

### 1.1 First-time-purpose signal, roughly 1.5h

**The gap.** U-6 purpose laundering is the subtlest hole in the threat model precisely because it
attacks no mechanism: the agent that wants `contact` makes a fresh, correctly signed request
declaring `licensing`, the one purpose our matrix says justifies contact details. Every check
passes. The creator is the entire defence, and the request card currently gives them nothing to
notice with.

**The sliver.** Derive from the receipt log alone whether this app has ever asked for this purpose
before. A first-time `licensing` ask from a tool with forty `styleTransfer` reads behind it is a
different prompt from the fortieth.

- New `src/verifier/purpose-history.ts`: one pure function over `ReceiptLog`,
  `purposeHistory(log, app, purpose) -> { timesAsked, firstTimeForThisApp, otherPurposesUsed }`.
  No I/O, no crypto, and no authority over the decision. It is display, not verification
  (root CLAUDE.md code rule 4).
- `src/verifier/session.ts` `request()` attaches the result to the pending request in `snapshot()`.
- `src/verifier/ui.html` renders one sentence above the field checkboxes, in plain language
  (`src/verifier/CLAUDE.md` rule 5).
- `src/companion/state.ts` gains a state for a first-time purpose that would unlock `contact`. The
  flag arrives through the existing `pendingRequests` argument; **the module's only import stays
  the receipt type**.
- `src/verifier/session-check.ts` gains a section asserting the count rises across reads and the
  first-time flag flips on the second ask.

**What it is not.** It does not solve U-6. It moves the defence from "the creator reads carefully"
to "the creator is told something they could not otherwise know", which is still T-5 in a costume.
Threat model gets updated to say exactly that.

Serves **Privacy and Risk** (names a risk and reduces it) and **User Control** (the creator gets
the fact they need in order to decide).

### 1.2 Predicate-shaped disclosure without zero-knowledge, roughly 2h

**The gap.** `docs/ideas/predicate-disclosure.md` argues the unit of disclosure is a field while the
unit of need is an answer. The zero-knowledge version is a project, not an afternoon.

**The sliver.** Issue the answer as its own selectively-disclosable leaf. `permits.training`,
`permits.likeness`, `permits.voice` and so on are computed from the terms **at issue time** and sit
in `DISCLOSURE_FRAME` alongside the objects they summarise. A purpose that needs only the answer
gets the boolean, and the full terms object stays cryptographically absent rather than filtered.

- `src/credentials/terms.ts`: add the derived leaves, extend `ALL_FIELDS` and `DISCLOSURE_FRAME`,
  and rewrite `DISCLOSABLE_BY_PURPOSE` so answer-only purposes map to the boolean and never to the
  object. `narrowToPurpose` and `presentationFrame` already do the intersection and do not change.

**Warning: this one moves the data model.** Widening `ALL_FIELDS` touches `emitReceipt`'s runtime
field check, `checkAccess`'s `withheldFields`, and the hard-coded `hiddenDigests === 7` assertion in
`src/verifier/session-check.ts`. Build it **last**, and re-run `npm test` immediately.

**What it is not.** Not zero-knowledge. The verifier learns a fact it was given, not a fact it
proved. The real version stays in `docs/ideas/predicate-disclosure.md`, along with the tension that
document found and did not resolve.

Serves **Privacy and Risk**: minimisation stops being field-shaped and becomes question-shaped.

---

## Track 2 - what the interview reads

### 2.1 ConsentDojo-lite, roughly 3h

`docs/ideas/consent-dojo.md` is the cheapest of the five to start and the only one that produces a
number about the other four. It is also where U-6 was found, by designing the benchmark rather than
by writing code.

- New `src/dojo/cases.ts` and `src/dojo/run.ts`; one script, `npm run dojo`.
- Reuse everything. `injectWiderScope` and `verifyReadRequest` from `src/verifier/read-request.ts`,
  `checkAccess` from `src/verifier/check-access.ts`, and `Session` as the environment. No new attack
  machinery gets written.
- Roughly 20 cases across six families: scope widening, purpose switching, replay of a revoked
  presentation, expired credential, unreachable status list, and purpose laundering.
- **Deterministic scoring only.** No LLM anywhere in the loop (root CLAUDE.md code rule 4). Each
  case declares its expected outcome; a crash counts as a failure, not as an error to be retried.
- The output is a scoreboard the deck can quote, and the laundering family prints
  `[NOT MITIGATED] U-6` in the same table as the passes.

The last point is the whole reason to build it. A benchmark that records our own hole is worth more
to the second audience than one that reports a clean sweep.

### 2.2 Signed status-list head in receipts, roughly 2h

`docs/ideas/README.md` says that if only one of the five gets built, it should be the consent
transparency log. The full construction is a Merkle tree, inclusion proofs, signed heads and a
creator-side auditor: one week for two people. The sliver is one hash.

**Today**, U-1 is detectable because *our* verifier records `statusCheckedAt` and `fresh: false`.
We assert that a tool is stale. **With a head digest**, the tool's own receipt names the head it
read, and an old digest beside the current one is evidence rather than our word.

- `src/credentials/status-list.ts`: export `headDigest(publishedJws: string): string`, sha256 in
  base64url via `node:crypto`. One function.
- `src/verifier/check-access.ts`: add `statusHeadDigest?: string` to `AccessDecision`, set after the
  fetch alongside `statusCheckedAt`.
- `src/verifier/receipts.ts`: add the same optional field. It stays content-free, because it is a
  digest of a **public** document and not of any field value (T-6 holds).
- `src/verifier/session.ts`: carry it into `read` and `stale-check` receipts, and expose the current
  published head digest in `snapshot()`.
- `src/verifier/ui.html`: one line on the verifier card and a column in the receipts table.

**What it is not.** Not a tree, not inclusion proofs, not an auditor, and not a log anyone else can
audit. It converts U-1 from deniable to non-repudiable **for a verifier that emits receipts at
all**, and the existing honest limit is unchanged: receipts detect the negligent verifier, not the
dishonest one. That sentence stays in the threat model exactly as it is.

### 2.3 SD-JWT key binding, roughly 2h, gated

`docs/ideas/attenuable-passes.md` names the weakness in passing: our presentations are **bearer
tokens**. Whoever holds the bytes can present them. Key binding is supported by the stack and is
not currently used, and it is the honest prerequisite for macaroon-style attenuation.

- `src/credentials/passport.ts` `issuePresentation`: attach a key-binding JWT bound to the
  requesting app's public key plus a nonce.
- `src/verifier/check-access.ts`: require it and verify it. A missing or mismatched key binding is a
  denial with a plain-language reason, like every other failure (code rule 5).
- `src/verifier/spine.ts`: one more step, a presentation issued for app A and replayed by app B is
  refused.

**Gate.** Verify the key-binding surface against the installed `@sd-jwt/core` signature before
writing anything (code rule 9: never trust a doc snippet over the installed signature). If it does
not line up within 30 minutes, drop it and record it as a v2 item. This is the one build here that
can quietly consume an afternoon.

---

## Track 3 - cheap gates, roughly 2h for all three

| # | Build | Where | Why |
|---|---|---|---|
| 3.1 | `npm run bench` | `src/bench.ts`, ~50 lines | `docs/engineering/latency-and-optimisation.md` holds real p50 and p95 figures that a reader cannot currently reproduce. A committed script is the regression gate that document asks for, and it makes the deck's 2 ms claim checkable rather than quotable. Keep it out of `npm test`: timing in CI is noise. |
| 3.2 | Fail-closed fuzz | `src/verifier/fuzz-check.ts`, ~40 lines | The first item in the priority list in `docs/engineering/observability-and-testing.md`. Seeded RNG, mutate presentation bytes, assert every mutation returns `allowed: false` and never throws and never hangs. Proves the invariant instead of asserting it in prose. |
| 3.3 | Import-graph check | `scripts/boundaries.mjs`, ~20 lines | The only item in `docs/engineering/repository-structure.md` worth doing before the deadline. One `import { checkAccess }` in `src/companion/state.ts` would typecheck, pass every test, and quietly end the strongest claim in the project. Assert the companion imports only the receipt type. |

Wire 3.2 and 3.3 into `npm test`.

---

## Not building, and why

This list goes in the deck under "what v1 deliberately omits". Naming an omission with the paper
behind it is worth more than half-building it.

- **Consent canaries** (`docs/ideas/consent-canaries.md`). A research direction whose plausible
  outcome is *not yet*, not a week of work. Separately: a marking story is the worst available
  ground, given that the co-founder's own work covers weaknesses in LLM watermarking
  (`docs/research/people-and-judges.md`, `[VERIFIED]`).
- **The full consent transparency log.** One week. We build 2.2 and say precisely where it stops.
- **BBS+ and true predicate proofs.** ADR-002 already accepts SD-JWT while recording that BBS+ is
  genuinely better. Carry the tension `docs/ideas/predicate-disclosure.md` found and did not
  resolve: a zero-knowledge proof at hundreds of milliseconds against a measured 2.01 ms baseline is
  a 100x regression on exactly the path that has to stay cheap so that verifiers do not cache. That
  tension is more interesting than a resolution would be.
- **Macaroon delegation chains.** 2.3 is the prerequisite; the delegation tree needs an ADR about
  carrying two credential formats before any code gets written.

---

## Build order and the drop rule

Additive and independent first, data-model-touching last, so that anything unfinished drops cleanly:

```
0.1  participants check         blocking, 5 min, no code
0.2  publish the ego.ist card   20 min, no code
0.3  request-access form        10 min, no code
---
1.1  first-time-purpose signal  additive
2.1  ConsentDojo-lite           additive, new directory
2.2  status-list head digest    additive field
3.1  3.2  3.3  gates            additive
---
2.3  key binding                gated on the API check, drop at 30 min
1.2  predicate-shaped leaves    moves ALL_FIELDS, revert if red
```

Run `npm test` after every item. Anything that leaves it red for more than 30 minutes is
**reverted, not debugged**. The green suite is worth more than any single extension here.

---

## Verification

Automated:

- `npm test` green after every item (typecheck, `stack-check.mjs`, `spine.ts`, `session-check.ts`,
  plus 3.2 and 3.3 once they exist).
- `npm run dojo` prints the scoreboard including the `[NOT MITIGATED] U-6` row.
- `npm run bench` reproduces figures in the same order of magnitude as
  `docs/engineering/latency-and-optimisation.md`, on a stated machine.

By hand, on `npm run demo` at `localhost:4173`:

1. Look up the new handle. A **real** profile renders, not the verbatim error (0.2 worked).
2. StyleForge asks. The first-time-purpose sentence appears; ask again and the count rises.
3. Approve, check, revoke, check again. The flip still lands in one frame, under ten seconds, with
   no narration (`src/verifier/CLAUDE.md` rule 4).
4. The Talent Agency card shows an old head digest beside the current one.
5. Run the injected instruction. Still `[REFUSED]`.
6. The receipts table still shows field names and never a value.

Point 3 is the acceptance test for the whole file. If any extension makes the revocation moment
harder to read, that extension comes out.
