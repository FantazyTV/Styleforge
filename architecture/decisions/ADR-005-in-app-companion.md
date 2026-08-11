# ADR-005 - In-app companion rather than a desktop window

**Status:** accepted

## Context
Passes and receipts are invisible. The entry is scored on User Control, and a log the creator never
opens does not demonstrate control. A previous project by this team (Janus) shipped Argos, a desktop
watchdog whose states were driven by real detector events, and it worked.

## Decision
Build the companion **inside the verifier UI**, driven by the receipt stream.

## Alternatives rejected
- **No companion.** Safest against the deadline and the strongest option if the crypto slips. Kept
  as the cut path: the companion is cut before the revocation demo, the receipts, or the threat
  model.
- **Desktop window, closest to Argos.** Strongest impression, but a separate binary is a lift the
  remaining hours do not support, and it would compete with the revocation moment for time in a
  three minute video.

## Consequences
- Rides inside the existing demo recording, so it costs no extra video time.
- Shares the receipt stream the verifier already consumes, so no second data path exists and the
  companion cannot show something the log does not.
- Loses the ambient property that made Argos work: it is only visible while the app is open. We are
  trading persistence for delivery, knowingly.
- Adds a consent-fatigue risk that the desktop version would not have had, because the companion
  sits next to the approval button. Recorded as T-8.

## Expect to be asked
*"Is this not just decoration on a crypto demo?"* - It is decoration if any state can appear without
an event behind it. Every state maps to a receipt or a verification outcome, there are no timers,
and the two states we care most about are the two that report failure: a verifier that skipped its
status check, and a receipt stream we cannot read.
