# Outreach log

Contact: **Erin McGurk** - `emm214@cam.ac.uk` (listed hackathon manager; also CEO and sole listed
judge). No event Discord exists; this is the only channel the Devpost page offers.

---

## 10 Aug 2026 - Build-lane question · SENT · no reply

**Subject:** AI Passport Ideathon - building against the live MCP endpoints

Asked two things:
1. Whether building directly against the live `egoist-cards` MCP server
   (`ego.ist/api/cards/mcp`) is fair game.
2. Whether participant developer access to the memory connector (`passport.ego.ist/mcp`) exists
   during the event - and if not, whether a spec-faithful stub of the read/purpose/duration and
   receipt loop reads as faithful rather than as cutting a corner.

Closed with an offer to move the question to Discussions if she'd rather answer publicly.

**Reasoning:** signals we read the developer docs and found the live surface. Question 1 was
courtesy - a public endpoint needs no permission. Question 2 had real upside: access would have
upgraded the demo substantially.

**Outcome:** no reply as of 11 Aug.

**Decision:** do not chase (D-012). Neither question was blocking. The stub path was always the
plan, and a follow-up on a non-blocking question is a worse signal than silence.

---

## 10 Aug 2026 - Eligibility question · DRAFTED, NOT SENT

We received no invitation despite the event being invite-only. Drafted an email asking whether we
could register.

**Not sent, because** the Devpost submission form is reachable, which on invite-only events
normally means we're already accepted. Raising it would prompt someone to check a list they had no
reason to look at.

**Still open:** confirm we both appear on `/participants`. If we do, this stays unsent permanently.
If we don't and the form still works, it becomes a genuine judgement call - a quiet disqualification
after submitting is the worse outcome. (D-013)

---

## Open actions

Neither of these is an email, which is why they had been sitting as loose bullets. Both are Track 0
in `docs/plan/creative-extensions.md` and both come before any further code.

- [ ] **Confirm we both appear on `/participants`.** The one item here that can make everything else
      worthless. If we do, the drafted eligibility email stays unsent permanently (D-013). If we do
      not and the form still works, it becomes a real judgement call, because a quiet
      disqualification after submitting is the worse outcome.
- [ ] **Request-access form on `passport.ego.ist`** - submit under our own names. Routes to a queue
      rather than to her inbox, so it costs her nothing and might come through on its own. If it
      does and ≥12h remain, trigger the Phase-0 pivot.
- [x] **Publish a public card at `ego.ist/i/<handle>`** under a neutral project handle (D-029).
      **Attempted, 2026-08-11, and dropped**: the editor is unusably broken (the product is pre-GA
      and the team said as much themselves). This is the contingency `creative-extensions.md`
      already named for this exact case - keep the honest failure path the demo already shows.
      Not chasing it further; it is not worth the time against the deadline.

---

## After the deadline

If we win the track, the interview is with the company - plan for David as well as Erin
(`docs/research/people-and-judges.md`).

If we don't place, the project still works as a cold approach: a two-person pre-GA YC company, and
a working demo built against their live endpoint that identifies a real gap in their model. That
lands better than an application. The build isn't wasted either way - only the prize is.
