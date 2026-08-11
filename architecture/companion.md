# Pica, the in-app companion

A small character living inside the verifier UI, driven entirely by the receipt stream. It exists to
make user control visible: passes and receipts are invisible by nature, and a log nobody opens is
not control, it is paperwork.

Name is a placeholder. Pica is the magpie genus, a bird that watches its nest and notices what
comes near it, and a pica is also a typographic unit, which suits a tool for creators. Change it in
one line if something better lands.

## Design law, inherited from Argos

1. **Every state is an event that actually happened.** No timers, no idle animation, no state the
   system did not observe. If a state can appear without a receipt behind it, it is decoration and
   it comes out.
2. **Never cheerful when blind.** When the receipt stream or the status list is unreachable, the
   companion goes translucent and says so. A contented pet on a broken watch is the lie that gets
   ambient status displays switched off, and it would be a much worse lie in a consent tool than in
   a monitoring one.
3. **The companion reports, it never decides.** It renders state derived from receipts. It has no
   vote in whether a pass is valid, and no code path from the companion reaches a verification
   result. Root CLAUDE.md, code rule 4.
4. **Silence is a state, not an absence.** "Nobody holds access right now" is information and gets
   its own posture, distinct from "we cannot tell".

## States

Thirteen states, each keyed to a real event in the receipt stream or the verification path.

| Event that produced it | State | What it tells the creator |
| --- | --- | --- |
| No active passes, no pending requests | Nesting, settled | Nobody holds access right now |
| One or more passes active, no traffic | Perched, watching | Someone can read, nothing is reading |
| Read request received, awaiting a decision | Head up, request held out | A decision is waiting for you |
| That request is the first this app has made under a purpose that would unlock contact details (U-6) | Head tilted, request held out | A decision is waiting, and this app has not asked for this reason before |
| Creator used Edit request to narrow it | Trimming | You granted less than was asked for |
| Request denied | Turns away | Nothing was granted |
| Disclosure made under an active pass | Glance toward the reader, field named | A read just happened, and which field |
| Suggest proposal landed in the inbox | Carries something to the nest | Something wants to become memory |
| Pass reached its duration and lapsed | Feather drops, settles | Access ended without you doing anything |
| Creator revoked a pass | Wings close, sharp | Access ended because you ended it |
| Verifier acted on a stale status check (`fresh: false`) | Agitated, marked | Someone used your terms without re-checking |
| Signature verification failed on a widened request | Braced | Something tried to ask for more than it was granted |
| Receipt stream or status list unreachable | Translucent, greyed | We cannot see what is happening. This is not all clear |

## The two states that carry the argument

**Stale check.** Threat model U-1 is the honest ceiling of the whole design: we cannot force a
verifier to re-check a status list, only record that it did not. That limitation is abstract in a
log and immediate in a companion that visibly reacts. This is the single most valuable state to
build, because it turns the weakest part of the design into the most memorable part of the demo.

**Translucent.** The inherited ghost. It is what stops the companion from being a comfort object,
and it is the state most entries in this contest would not think to build.

## Demo choreography

The companion is the second signal in the revocation moment, never the first. Creator taps revoke,
companion closes, verifier check flips to invalid. Both screens in one frame, under ten seconds. If
the companion is doing the explaining, the verifier view is not clear enough.

If time allows, the stale-check state gets its own fifteen seconds after the revocation moment,
because it is the part a security researcher will want to talk about.

## As built

`src/companion/state.ts` is one pure function, `companionState`, from `(receipts, activePasses,
pendingRequests)` to one state. Its only import is the receipt type, so there is no code path from
here to a verification result. `Session.snapshot()` calls it; `ui.html` draws the posture, the
sentence, and the id of the receipt underneath it.

Three things the table above did not say, discovered by building it:

1. **Precedence.** A request awaiting a decision outranks every finished event, because it is an
   obligation on the creator rather than a report to them. Below that, the state is the newest
   receipt and nothing else, with one exception: a grant is always chased by the verifier's own
   first read, so the grant wins that pairing. Without it, `Trimming` could never appear and would
   be a state that cannot happen, which by design law 1 means it comes out.
2. **`pass-lapsed` had to become a receipt.** A pass ending on its own terms was previously
   indistinguishable in the log from one the creator revoked. Since the companion may only render
   what the log holds, `Feather drops` could not exist until the log could tell them apart. The
   state forced the log to get more honest, which is the right direction for that pressure to run.
3. **A refusal speaks in the verifier's words.** `Wings close` carries the reason from the receipt,
   so a denial caused by an unreachable revocation list is never narrated as something the creator
   did.

There is no separate transition log. The receipt log is the transition log: each state carries the
`receiptId` that produced it, and `npm run demo:check` replays every suffix of the log and asserts
that each resulting state either names a receipt present in that log or is one of the two idle
states, which are the absence of an event rather than an event.

`Translucent` is the one state the page sets for itself, on `EventSource.onerror`. The blindness it
reports is the browser losing the receipt stream, and a server that is still running cannot observe
that. Deriving it server-side would have meant simulating it, which is the decorative failure this
design law exists to prevent. Cost, stated plainly: the status-list-unreachable half of that row is
not separately reachable in the demo, because no demo path makes the list unreachable. A refusal for
that reason renders as `Wings close` carrying the verifier's own "the revocation list could not be
reached" text, which is honest but is not the greyed-out posture.

## What it must never do

1. Move on a timer, breathe, blink, or idle-animate. Motion implies an event.
2. Look content while the status list is unreachable.
3. Celebrate an approval. The companion is not a reward mechanism, and turning consent into a
   pleasing interaction is how consent fatigue gets worse rather than better. See `threat-model.md`
   T-8.
4. Show a field value. Receipts are content-free and so is the companion.
