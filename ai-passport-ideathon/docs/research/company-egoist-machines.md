# Egoist Machines - the company and the contest

---

## The company

**[VERIFIED]** Two-person company, San Francisco, founded 2026. **Y Combinator Summer 2026** batch.
Primary YC partner: **Harshita Arora**. Product: **AI Passport**, described on YC as
*"user-owned memory and preferences that work across every AI app."*

**[VERIFIED]** Public launch announcement via GlobeNewswire, **13 July 2026**.

**[MARKETING]** The launch positions AI Passport as *"the only way to securely store and share your
personal data and preferences among AI assistants like ChatGPT, Claude, Gemini."* Also
**[MARKETING]**: "800+ connector sources" and general availability "later this summer" 2026. These
are the company's own promotional and forward-looking claims - do not restate them as verified fact
in the submission.

**[VERIFIED]** The product is **pre-general-availability**, waitlist-gated.

**[REPORTED]** One profile characterises the architecture as *"OAuth for the self"* - a useful
one-liner, and worth borrowing as framing rather than quoting as analysis.

## Public engineering output

**[VERIFIED]** GitHub org `Egoist-Machines` ships ML infrastructure, not passport SDKs:

- **LodeDB** - vector database
- **swift-lodedb** - Swift bindings
- **etchplan** - *"compile an AI agent's repeated workflows into deterministic, auditable routines,
  with a fallback to the agent"*

**[INFERRED]** "Deterministic" and "auditable" are house values. `etchplan`'s premise - that agent
behaviour should be pinned down and inspectable rather than trusted - is the same instinct behind
receipts and scoped passes. Our threat model and audit log should echo this vocabulary; it will
read as fluency rather than flattery.

**[VERIFIED]** **No public SDK, OpenAPI spec, or Passport schema exists on GitHub.** Anything we
build against the memory side is necessarily our own construction.

---

## The contest

**[VERIFIED]**

| | |
|---|---|
| URL | ai-passport-ideathon.devpost.com |
| Format | One week, online |
| Access | Invite-only, students only, accepted participants |
| Participants | **82** |
| Deadline | **12 Aug 2026, 11:45pm BST** |
| Organiser name | "egoist machines @ cambridge university" |
| Manager contact | `emm214@cam.ac.uk` (Erin McGurk's Cambridge address) |
| Tracks | Work, Creative, Agents, Identity |
| Prizes | Kindle / Sony headphones / a Pocket / a camera, + 1:1 mentorship + merch |
| Real prize | **Track winners interview with Egoist Machines; one winner or team gets an internship** |

**[VERIFIED]** No event Discord is linked on the Devpost page despite the rules text mentioning one.
The only Discord in the footer is Devpost's own community server. The page's actual support channel
is "Email the hackathon manager."

## What the field looks like

**[INFERRED]** 82 students, one week, non-cash prizes. Expect:

- Most entries in the **Concept lane** - the brief explicitly welcomes non-technical submissions,
  and a week is short.
- **Agents** to be the most crowded technical track (most on-brand for hackers, most obvious).
- **Identity** to be the most conceptually generic (everyone reaches for proof-of-personhood).
- **Creative** and **Work** to attract fewer *technical* builds, because the obvious framing for
  both is a memo.

**[INFERRED]** Therefore a genuinely working, cryptographically rigorous build in **Creative** is
differentiated on two axes at once: lane and track. That is the core of the strategy - see
`docs/plan/strategy-report.md`.

## Caveats

- Everything about the *field* above is inference from the contest structure, not observation. We
  cannot see other entries.
- Company details come largely from YC's directory, a GlobeNewswire release, and the company's own
  site. For a two-person pre-GA startup this is close to the full public record; treat gaps as
  genuinely unknown rather than as absence of activity.
