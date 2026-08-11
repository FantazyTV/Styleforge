# ADR-002 - SD-JWT for selective disclosure; BBS+ acknowledged as better

**Status:** accepted

## Context
Selective disclosure has two credible options in the VC 2.0 ecosystem: **SD-JWT** (RFC 9901,
Nov 2025) and the **BBS cryptosuite** (unlinkable, predicate-capable).

## Decision
**SD-JWT** for this build.

## Alternatives rejected
**BBS+** is genuinely better: it gives **unlinkability across verifiers** and supports predicate
proofs ("terms permit this" without revealing the terms). We are not choosing SD-JWT because it's
superior. We're choosing it because tooling maturity makes it achievable in the hours available,
and a working demo beats a superior design that doesn't run.

## Consequences
- Presentations are **correlatable** by colluding verifiers. Logged as a known gap
  (`threat-model.md` U-4).
- No predicate proofs - a verifier learns the field value, not just whether a condition holds.
- Migration to BBS+ is a swap at the disclosure layer; the credential schema doesn't change.

## Expect to be asked
*"Why not BBS+?"* - Because we had 30 hours and BBS+ tooling would have eaten them. It's the right
answer, it's in the threat model as a known gap, and the schema doesn't need to change to adopt it.
Saying this is better than pretending SD-JWT was the ideal choice.
