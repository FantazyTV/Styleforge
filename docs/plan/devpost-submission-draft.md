# Devpost submission - field drafts

**Status: draft, not submitted.** Ready to copy into the Devpost form. Written to the letter of
`docs/hackathon-specs/submission-checklist.md`: Egoist's vocabulary, one named persona, at least
one risk we did not solve, and a plain distinction between revoke and change.

Read this once against the live form before pasting - field character limits and exact labels are
Devpost's, not this repo's, and are not verified here.

---

## Team name

Altruistic Humans

## Track and lane

Creative / Build

## Short summary

A creator's consent should travel with their work, not decay at the app boundary. This project
attaches a verifiable, revocable consent credential to a creator's AI Passport: any tool that wants
to use their work, style, or likeness has to check it first, sees only the fields its stated
purpose actually needs, and loses access the instant the creator revokes it - visibly, on screen,
in under ten seconds.

## The problem you are solving

Consent for creative work currently has nowhere to live that a machine can check. A creator can
post terms on their site, embed Content Credentials in a file, or write a licence in a footer - and
none of it survives contact with the AI tools and agents that actually consume the work. The result
is that consent arrives as litigation instead of as a setting: the Bartz v. Anthropic settlement
(final approval 20 July 2026, N.D. Cal., Case No. 3:24-cv-05417-AMO) paid roughly $1.5B for
approximately 500,000 works, years after the fact, through a claims process - not because creators
had no terms, but because there was no form in which those terms could be checked before the harm
happened.

## The user or group affected

An independent creator with a body of work online - tutorials, art, writing, a recognisable style
or voice - who is willing to license some uses and not others, and currently has no way to say so
in a form an AI tool actually reads. They can permit style transfer with attribution, refuse
training, keep their likeness off-limits, and allow quotation up to a stated proportion - today
that has to be a paragraph on a webpage nobody parses; here it is a set of terms a tool is
cryptographically required to check.

## How AI Passport is used

The full loop, in the product's own vocabulary: a tool reads the creator's real public **card**
(live, via the `egoist-cards` MCP server), then issues a signed **read request** naming the
fields it wants, a **purpose**, and a **duration**. The creator sees who is asking, for what, and
for how long, and chooses **Approve, Edit request, or Deny** - Edit request lets them strike fields
before granting rather than facing a binary. Approval mints a **pass** (one app, one category, one
duration, revocable) and a **receipt** is written for every read, content-free: it proves a field
was accessed, never what it said. Revoking a pass flips a bit on a published status list; the next
time any verifier checks, the answer changes.

**What is live and what is a stub, stated plainly:** the card read is a real integration against
`egoist-cards`. The read-request, pass, and receipt loop runs against a spec-faithful stub of the
shapes Egoist's own developer page documents, because the app-requesting side of AI Passport is
pre-GA and not currently self-serve. We built the layer AI Passport does not yet have - cryptographic
proof, not just permissioned memory - and we say exactly where our own build stops.

## What context, permission, proof, or access is involved

A self-issued W3C Verifiable Credential (VC 2.0) describing what may be done with the creator's
work, style, and likeness - training, style transfer, likeness, voice, remix, quotation - each
individually disclosable via SD-JWT (RFC 9901) selective disclosure, so a tool asking about
quotation learns nothing about the likeness policy. Revocation is checked against a Bitstring
Status List (W3C, the same primitive Open Badges 3.0 uses), so any third party can verify a pass is
still live without asking us. Presentations are key-bound: a copied set of bytes cannot be replayed
by a different app, because the verifier demands a fresh proof of key possession on every check.

## Who controls access

The creator, always. Every pass is scoped to one app, one category, one duration, and nothing is
granted by default. The creator's live passes are listed in one place, and any one of them can be
revoked independently - revoking one app's access never touches another's.

## What can be revoked or changed

Two different things, kept distinct on purpose. **Revoke** kills a pass outright; the next check
by that verifier fails, and the flip is visible on screen in under ten seconds. **Change** means
the creator edits their terms, which issues a new credential version that supersedes the old one -
existing passes keep the terms they were granted under until they expire or are revoked, so
changing a policy is never silently retroactive.

## Risks or misuse concerns

Named and mitigated where we could, named and left open where we could not:

- **A verifier that caches a credential and stops checking.** Nothing cryptographic can force a
  re-check. We make that detectable rather than preventable: every check records whether the status
  list was actually re-read, and one of the four demo verifiers deliberately does not re-check, so
  the gap is shown on screen rather than only described.
- **Purpose laundering.** Purpose gates which fields a tool sees, and purpose is a claim about
  intent - nothing can verify intent. An agent that wants contact details can make a fresh,
  correctly signed request under the one purpose that justifies them, and every mechanism works
  correctly while doing something the creator did not mean to allow. Our adversarial benchmark
  (23 cases, six attack families) finds this is the one family that gets through, and says so in
  its own output rather than hiding it.
- **Prompt-injection scope escalation is mitigated, not eliminated.** Purpose and requested fields
  live inside the signed request, so an injected instruction cannot widen a request that is already
  signed - but a compromised agent can still make a fresh request for more, which surfaces as an
  ordinary consent prompt rather than a silent escalation.
- **A signed credential proves terms, not ownership.** Anyone could self-issue consent terms for
  work that is not theirs. That is a rights-registry problem, not a consent-expression one, and we
  say so rather than implying our signature proves authorship.

## File or link

- Live: `https://passport.ahmedxsaad.me` (pitch and architecture) and
  `https://passport.ahmedxsaad.me/demo` (the interactive loop, isolated per visitor)
- Repository: `https://github.com/ghassenov/ai-passport-hackathon` (public, README runs from a
  clean clone)
- Demo video: _link once recorded, see `docs/plan/demo-video-script.md`_
- Threat model, linked not embedded: `architecture/threat-model.md` in the repository

---

## Before pasting into the form

- [ ] Confirm both team members appear on the event `/participants` list (open item,
      `docs/comms/outreach-log.md`)
- [ ] Record the video link once it exists
- [ ] Re-read every figure above against its source one more time; nothing here should be quoted
      without the confidence tag it carries in `docs/research/problem-evidence.md`
- [ ] Submit with at least two hours to spare, per
      `docs/hackathon-specs/submission-checklist.md`
