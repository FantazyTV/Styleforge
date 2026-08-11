# Creative extensions

**Nothing in this directory is built, and nothing in it may be cited anywhere as though it were.**
Every file here is a proposal. The submission, the deck, and the README describe only what runs.
This is the answer to "where does this go next", written so that the answer is specific.

Every idea here is anchored to a published paper that we have checked against its primary source.
Citations carry `[VERIFIED]` only where we opened the venue's own record; our reasoning about how a
paper applies to consent is `[INFERRED]` and is marked as such in each file. This project is an
argument about honest provenance, so a laundered citation would be self-refuting.

**What is planned.** `docs/plan/creative-extensions.md` takes a cheap sliver of four of these five
and declines the fifth. Each file carries a Status line saying which part is planned and which part
is explicitly not, because a sliver is easy to mistake for the idea it came from. The slivers are
smaller than they sound on purpose: the head digest is one hash and not a Merkle tree, the boolean
leaf is not a zero-knowledge proof, key binding is not delegation, and ConsentDojo-lite is twenty
cases rather than a benchmark anyone else could run. Nothing here is built until it is in `src/`.

---

## The shape of the problem they share

The system we built does one thing well: it makes a creator's terms **checkable** by a third party,
and revocable by the creator. `architecture/overview.md` is explicit that it is not enforcement.
The threat model is explicit about where that ends. Read together, the gaps have a structure:

```
      the creator grants                        the tool acts
            │                                        │
   ┌────────┴─────────┐                    ┌─────────┴──────────┐
   │ 4. it learns too │                    │ 1. it can cache    │
   │    much          │                    │    the answer and  │
   │                  │                    │    deny it later   │
   │ 2. it can pass   │                    │                    │
   │    the grant on  │                    │ 3. it can just     │
   │    to something  │                    │    ignore the      │
   │    we never saw  │                    │    terms entirely  │
   └──────────────────┘                    └────────────────────┘
                            5. and we cannot currently
                               measure any of it
```

The five ideas are one each, and they are not five independent features. They are a chain:

**Minimise what is learned (4), constrain how it travels (2), make the state of consent
non-repudiable (1), make violation attributable when the first three fail (3), and measure whether
any of it holds under attack (5).**

Each one is weaker alone than in sequence. Attribution without a non-repudiable log gives you an
accusation nobody has to answer. A transparency log without delegation control tells you truthfully
which of ten agents in a pipeline you cannot identify. Minimisation without measurement is our
current position, which is that the policy matrix is unaudited and we say so.

---

## The five

| # | Idea | Closes | Anchored in |
| - | - | - | - |
| 1 | [Consent transparency log](consent-transparency-log.md) | **U-1**, the honest ceiling: staleness is detectable but deniable | Certificate Transparency (RFC 6962); CONIKS (USENIX Sec 2015) |
| 2 | [Attenuable passes](attenuable-passes.md) | Nothing. It closes a gap the threat model does not yet contain: agent-to-agent delegation | Macaroons (NDSS 2014) |
| 3 | [Consent canaries](consent-canaries.md) | The non-goal "not enforcement", partially: turns undetectable violation into attributable violation | Radioactive data (ICML 2020); Tardos codes (STOC 2003) |
| 4 | [Predicate disclosure](predicate-disclosure.md) | **T-1** residual: a verifier learns the terms when it only needs the answer | Zero-Knowledge Middleboxes (USENIX Sec 2022); BBS+ per ADR-002 |
| 5 | [ConsentDojo](consent-dojo.md) | **T-2** residual, and the whole of `evaluation-and-benchmarks.md` | AgentDojo (NeurIPS 2024 D&B) |

Read in order 1, 2, 4, 3, 5 for the argument. Read 1 alone if there is time for one.

---

## Which one, if only one

**The consent transparency log.** Reasons, in order:

1. It attacks the limitation we have spent the most words admitting. `architecture/threat-model.md`
   says receipts detect a negligent verifier and not a dishonest one. The log changes that specific
   sentence.
2. It is the only one of the five that is unambiguously buildable by two people in a week. It is a
   Merkle tree, signed heads, and inclusion proofs. No ML, no new cryptography, no participants.
3. The measurement in [latency-and-optimisation.md](../engineering/latency-and-optimisation.md)
   makes it necessary rather than nice. Caching is a 100x performance win, so verifiers will cache;
   the goal has to be making caching honest, not making it rare.

## Change Log

| Date | Author | What changed |
| - | - | - |
| 2026-08-11 | ghassenov | Initial five extensions, citations checked against primary sources |
