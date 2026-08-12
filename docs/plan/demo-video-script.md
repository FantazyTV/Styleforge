# Demo video script

**Target: under 3:00. Script it, don't improvise, record twice** (build-plan-48h.md, Phase 4).
Ends on the revocation moment - nothing gets cut before that (D-008). Record at `npm run demo`
(`localhost:4173`) or the live deployment; both run the identical `Session`.

Companion note throughout: Pica is the **second** signal, never the first. If you catch yourself
narrating what Pica is doing instead of what the verifier card says, the verifier view is not
carrying the moment on its own - cut back to it.

**A silent screen recording exists** following this script almost exactly, driven by an automated
script against every real button in `src/verifier/ui.html` (not staged screenshots), at 3840x2160.
Actual runtime at natural reading pace: 3:15, a little over the 3:00 target - trim by speaking
slightly faster than the pacing here, or cut the stale-check beat (still marked optional below).
Two corrections the recording surfaced that this script did not originally have right:

1. **The card lookup is honest on screen, not just in prose.** Clicking "Look up card" shows
   ego.ist's own real "no public profile" response, tagged `no live profile`. Say so on camera
   rather than narrating past it - it is the single most convincing proof that the MCP call is
   real, precisely because it is not a polished success.
2. **Contact is struck through before the creator ever decides.** StyleForge's declared purpose
   (style transfer) does not justify `contact`, so the checkbox never appears as checkable -
   it shows pre-struck with a "not justified by this purpose" tag. The narrowing demonstration
   should uncheck **attribution** instead (the one field that *is* offered and checked), and the
   struck-through contact row is its own beat worth a sentence.
3. **The stale-check badge on Talent Agency appears for free.** The instant StyleForge is revoked,
   the status list republishes, and Talent Agency's *last* check - untouched, on a completely
   different pass - is now stale by comparison. No second action needed to show `has not
   re-checked`; only "Use what it holds" is needed to also produce the receipt line.

---

## 0:00-0:20 - The problem (cold open, voice over a still frame or the landing page)

> "A creator's consent has nowhere to live that a machine can check. Bartz versus Anthropic paid
> creators one and a half billion dollars for around 500,000 works - years after the fact, through
> a claims process. There was still no way, in advance, for a creator to say what they permit, in a
> form a tool would actually check."

Cut to: the landing page hero, or straight to the creator screen at `localhost:4173`.

## 0:20-0:55 - How it works (screen recording, narrated)

Show the creator screen. Point at, in order:

1. Click **Look up card**. "This box calls a real, live endpoint on ego.ist. Right now it honestly
   returns their own 'no public profile' response, because we haven't been able to publish a card
   there yet." Let the `no live profile` tag sit on screen for a beat - it is proof precisely
   because it isn't a polished success.
2. **The terms.** "These are the creator's terms, set once. Every line is individually disclosable
   to a tool that asks."
3. Click **StyleForge asks**. "An AI tool signs a request: which fields, for what purpose, for how
   long. Purpose and scope are inside the signature - an injected instruction later can't widen
   this without breaking it." Point at the struck-through **My contact details** row: "Notice
   contact is already struck through. StyleForge's purpose doesn't justify it, so it's not even
   offered as a checkbox to accidentally grant."
4. Uncheck **How to credit me** (attribution), then click **Approve**. "The creator can narrow the
   ask further before granting - striking this is the edit request path, not a separate mode they
   have to find."
5. Cut to the verifier screen. "StyleForge sees exactly what it asked for and was justified -
   everything else is marked withheld, not just absent."

## 0:55-1:05 - The companion, ten seconds only

Let Pica be visible in frame throughout the above without comment. Here, one line:

> "Pica moves only when something real happens in the log - never on a timer."

Do not linger. This is confirmation, not a feature tour.

## 1:05-1:35 - THE MOMENT: revocation

This is the whole submission. Both the creator's passes list and the verifier's card must be
visible in one frame (side by side or split screen) before you press anything.

1. Point at the pass: "StyleForge holds an active pass right now."
2. Press **Revoke**.
3. Hold the shot. The verifier card flips from `[ALLOWED]` to `[REFUSED] Access revoked by the
   creator` live, no reload, no narration needed to explain what happened - a stranger should be
   able to tell from the screen alone.
4. One line after it lands: "That flip is under ten seconds, and it is checkable by any verifier,
   not only inside our own passport."

If a second take is needed, do the whole revocation beat again clean rather than trying to patch
one clip - the flip has to read as one continuous action.

## 1:35-1:55 - The stale-check verifier (if time allows)

Talent Agency, holding a separate active pass to the same creator, needs no extra click here - the
moment StyleForge was revoked, the status list republished, and Talent Agency's own last check
went stale by comparison. Its card already shows `has not re-checked`.

> "Talent Agency never re-checks the status list on its own. Its card already shows it hasn't
> re-checked, just from that one revocation republishing the list."

Press **Use what it holds** to also produce the receipt line.

> "If it acts anyway, that gets its own receipt, marked stale. We can't force a verifier to look
> again. We can make it visible when one doesn't."

Cut this whole beat first if the video is running long. It is upside, not the centerpiece.

## 1:55-2:15 - The escalation, refused (if time allows)

> "One more thing worth fifteen seconds."

Press **Run the injected instruction**. Show the refusal.

> "A poisoned document just told this agent to also ask for likeness and contact details. It tried
> to widen a request it had already signed. The signature broke, and the creator was never even
> shown a prompt - the request didn't survive long enough to reach them."

## 2:15-2:40 - The honest limits (say it, don't bury it)

> "Two things we did not solve, on purpose, because pretending otherwise would be worse than
> admitting it. We can't force a verifier to re-check revocation - we make it detectable, not
> preventable. And purpose is a claim about intent, which nothing can verify - an agent that wants
> contact details can make a fresh, correctly signed request under the one purpose that justifies
> them. Our own adversarial benchmark finds exactly that gap, and prints it."

## 2:40-3:00 - Close

> "This is Consent Passport for Creators - Altruistic Humans, Creative track. The card is real. The
> proof layer is ours. The line between the two is in the repo, not hidden."

Show: the repo URL and/or the live URL on screen for the last few seconds.

---

## Shot list checklist

- [ ] Both screens (creator + verifier) visible in one frame for the revocation beat specifically
- [ ] Revocation flip recorded as one continuous, unedited action
- [ ] No dead air - if a step doesn't advance the argument, cut it, not pad it
- [ ] Under 3:00 including the cold open and close
- [ ] Captions/on-screen text for the two honest-limits lines, since they're easy to miss on
      first watch and are the sentences most likely to matter to a security-minded viewer
- [ ] Final render plays from the submitted link, tested on a machine that isn't the one that
      recorded it (submission-checklist.md)
