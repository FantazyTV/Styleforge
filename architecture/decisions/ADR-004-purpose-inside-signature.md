# ADR-004 - Purpose and scope bound inside the signed request

**Status:** accepted

## Context
Prompt injection is #1 on the OWASP Top 10 for LLM Applications. An agent's context can be poisoned
by any document it reads. If scope is enforced by policy checks over unsigned fields, injected text
can widen a request.

## Decision
`read[]`, `purpose`, `duration` and `onBehalfOf` all live **inside the signed request envelope**.

## Alternatives rejected
- **Policy enforcement at the verifier over unsigned fields:** works until the agent constructing
  the request is itself compromised - which is the actual threat.
- **Allow-listing per app:** static, coarse, and useless against an agent behaving within its
  allow-list but beyond the user's intent.

## Consequences
- An injected instruction cannot widen an existing request: modifying it invalidates the signature.
  **The escalation fails by construction, not by policy.**
- A compromised agent can still issue a *fresh, correctly signed* request for more - which surfaces
  to the creator as a new consent prompt. The risk moves to consent fatigue (`threat-model.md` T-5),
  which we mitigate by scoping but do not eliminate.
- This is the flow worth demoing to a security audience: 15 seconds, and it shows the failure being
  structural rather than discretionary.
