# ADR-001 - Self-issued consent credentials

**Status:** accepted

## Context
A consent credential needs an issuer. The obvious instinct is a third-party authority that
"verifies" the creator - but what would it be verifying?

## Decision
The **creator self-issues**. The credential is signed with their own key and describes their own
terms.

## Alternatives rejected
- **Platform-issued** (e.g. a passport provider signs): makes the provider an authority over the
  creator's terms, which inverts the entire premise of user-owned data.
- **Rights-registry-issued**: would let the credential attest *ownership* as well as terms - much
  stronger, and a much larger product. Out of scope for a one-week build.

## Consequences
- **What it proves:** the terms. **What it does not prove:** that the underlying work is theirs.
  We state this explicitly rather than letting a verifier assume otherwise (see `threat-model.md`
  U-2).
- Key loss means loss of revocation and reissue ability. Unaddressed in v1 (U-5).
- Trust in the terms rests on the creator's identity being linkable to their card - which is why
  binding to the **real public card via MCP** matters beyond being a nice integration.

## Expect to be asked
*"So anyone can issue consent for work they don't own?"* - Yes. That's a rights-registry problem,
not a consent-expression problem, and conflating them is how these systems become unbuildable.
