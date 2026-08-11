# ADR-003 - Revocation via Bitstring Status List, not a chain

**Status:** accepted

## Context
Revocation must be checkable by a third party, not only inside the passport. Hackathon instinct
reaches for a chain.

## Decision
**Bitstring Status List v1.0** - a compressed bitstring where each credential holds an index, and
revocation flips a bit.

## Alternatives rejected
- **Blockchain:** revocation needs a *published, checkable, current* status. It does not need
  distributed consensus, immutability, or tokens. Reaching for a chain here would signal exactly the
  opposite of the engineering judgement we want to demonstrate.
- **Per-credential status endpoint:** simpler, but leaks which specific credential is being checked
  every time - a privacy regression.

## Consequences
- Privacy-preserving by construction: a verifier fetches the whole bitstring, so the issuer doesn't
  learn which credential was checked.
- Requires the status list to be hosted and current. Availability is a real dependency.
- Same primitive **Open Badges 3.0** uses for revocation - a useful precedent to cite.

## Expect to be asked
*"Why not on-chain?"* - Because nothing here needs consensus. The requirement is a current
published status, and a bitstring delivers it with better privacy and no token.
