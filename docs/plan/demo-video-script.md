# Demo video script

**Target: under 3:00. Script it, don't improvise, record twice** (build-plan-48h.md, Phase 4).
Ends on the revocation moment - nothing gets cut before that (D-008). Record at `npm run demo`
(`localhost:4173`) or the live deployment; both run the identical `Session`.

Companion note throughout: Pica is the **second** signal, never the first. If you catch yourself
narrating what Pica is doing instead of what the verifier card says, the verifier view is not
carrying the moment on its own - cut back to it.

---

## 0:00-0:20 - The problem (cold open, voice over a still frame or the landing page)

> "A creator's consent has nowhere to live that a machine can check. Bartz versus Anthropic paid
> creators one and a half billion dollars for around 500,000 works - years after the fact, through
> a claims process. There was still no way, in advance, for a creator to say what they permit, in a
> form a tool would actually check."

Cut to: the landing page hero, or straight to the creator screen at `localhost:4173`.

## 0:20-0:55 - How it works (screen recording, narrated)

Show the creator screen. Point at, in order:

1. **The card.** "This is a real profile, read live from ego.ist over their own MCP server."
2. **The terms.** "The creator set these once: style transfer is allowed with attribution, training
   is not, likeness is not."
3. Click **StyleForge asks**. "An AI tool signs a request: which fields, for what purpose, for how
   long. Purpose and scope are inside the signature - an injected instruction later can't widen
   this without breaking it."
4. Uncheck one of the pre-checked fields, then click **Approve**. "Every justified field is a
   checkbox - striking one before approving is how the creator narrows the ask, not a separate mode
   they have to find."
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

Switch to Talent Agency's card, already holding a pass to the same creator.

> "Talent Agency does not re-check the status list. Its screen still says allowed - marked 'has not
> re-checked' - and if it acts anyway, that gets its own receipt: `fresh: false`. We can't force a
> verifier to look again. We can make it visible when one doesn't."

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
