# Idea 2: attenuable passes, so consent survives delegation

**Proposed. Not built. Its one prerequisite, key binding, now is (D-034).** Closes a gap the threat
model does not currently contain, which is the main argument for writing it down.

**Status:** the prerequisite is now built. SD-JWT key binding shipped as D-034
(`src/credentials/key-binding.ts`), closing the presentation-replay gap this document surfaced in
passing: it is threat-model T-9 rather than a known gap. That removes the objection that a macaroon
construction here would be a bearer credential layered on a bearer credential, and it removes
nothing else. Still not planned: the HMAC caveat chain, narrowing-only
enforcement, the delegation tree in the passes list, and the ADR about carrying two credential
formats that has to come before any of it.

---

## The problem we have not admitted yet

Every flow in `architecture/flows.md` has two parties: a creator and an app. Every threat in
`architecture/threat-model.md` is about that pair. `architecture/CLAUDE.md` design principle 1 says
apps and agents act *on behalf of*, never *as*, and `ReadRequest.onBehalfOf` encodes it.

Real agent systems do not have two parties. They have a chain. A creator grants StyleForge a pass
for style transfer. StyleForge is an orchestrator: it calls a rendering service, which calls a model
host, which calls a captioning tool. **What does the fourth party in that chain hold, and what may
it do with it?**

Our current answer is that we have no answer. There are exactly two ways the chain can go today, and
both are bad:

1. **StyleForge passes the presentation bytes down the chain.** The captioning tool now holds the
   creator's disclosed terms with full scope, indefinitely, and the creator has no receipt for it
   and no name for it in their passes list. Two things limit the damage and neither fixes it. The
   status-list bit is checked by whoever holds the bytes, so revocation still reaches down the
   chain. And since D-034 the sub-agent cannot *present* what it holds: the proof a verifier
   demands needs StyleForge's key. What it can still do is simply read the disclosed values, which
   are plaintext in the bytes it was handed. Key binding stops a sub-agent claiming consent; it
   does not stop it learning what the consent said.
2. **StyleForge does not pass anything down**, and every sub-agent operates with no consent
   information at all, which is how terms get ignored by tools that never knew they existed.

The creator's screen shows one pass to one app. The reality is a fan-out the creator cannot see, and
a receipt log that records one read where four happened.

## The paper

**Macaroons: Cookies with Contextual Caveats for Decentralized Authorization in the Cloud**,
Birgisson, Politz, Erlingsson, Taly, Vrable, Lentczner, NDSS 2014. [VERIFIED, NDSS Symposium]

Macaroons are bearer credentials built on *"nested, chained MACs (e.g., HMACs) in a manner that is
highly efficient, easy to deploy, and widely applicable."* The property that matters here: they
*"embed caveats that attenuate and contextually confine when, where, by who, and for what purpose a
target service should authorize requests"*, and they *"support efficient, widely-applicable forms of
decentralized delegation."*

Read that against our vocabulary. `when` is duration. `for what purpose` is purpose. **The macaroon
caveat model and our pass model are describing the same object, and one of them already solved
delegation in 2014.**

## The mapping [INFERRED]

A pass becomes a macaroon-shaped object. The key property is that **any holder can add a caveat
without talking to the creator, and a caveat can only ever narrow.**

```
creator issues:   pass(app=StyleForge, fields=[styleTransfer, attribution],
                       purpose=style-transfer, until=T)

StyleForge, before calling the renderer, attenuates without asking anyone:
                  + caveat(fields ⊆ [styleTransfer])
                  + caveat(until = T-50min)
                  + caveat(delegate = renderer)

the renderer holds a strictly weaker pass, and can weaken it again for the model host
```

Because attenuation is an HMAC chained over the previous state, **no holder can remove a caveat**:
doing so breaks the chain, and the pass stops verifying. This is the same structural property as our
purpose binding in T-2, applied to delegation instead of to injection. In both cases the defence is
that the bytes stop matching, not that someone noticed an attack.

What the creator's screen gains, and this is the part that is worth the demo time: **a pass becomes
a tree instead of a row.** "StyleForge, and the three things StyleForge handed it to, each holding
less than the one above." Revoking the root revokes the subtree, because every derived pass chains
back to the same status-list bit.

## Why this belongs in this project specifically

Egoist's passport is a portable memory for **agents**. The delegation chain is not an edge case in
that world, it is the normal case, and it is the case where a consent system attached to a person
either survives or does not. A consent model that only works between two parties is a consent model
for an API, not for an agent ecosystem.

It is also the extension that most directly serves the interview audience. Multi-agent delegation
with attenuation-only authority is a live ML security problem, and macaroons are a twelve-year-old,
boring, well-understood answer to it. Reaching for the boring correct answer instead of inventing
one is the argument.

## The honest objections

**"Bearer credentials with no proof of possession."** The real weakness, and it is the paper's
weakness too. A stolen macaroon works for whoever stole it. Macaroons have third-party caveats
(discharge from an external service) that address this, and the shape that would fit here is a
caveat requiring the holder to demonstrate possession of a key. That is SD-JWT key binding, which
our stack supports and which we now use (D-034). So the honest version of this idea is
"macaroon-style attenuation over key-bound presentations", and the layer it needs underneath it is
the one thing here that exists. What a chain would still have to answer: each hop needs a key of
its own for the caveat to mean anything, and issuing those keys is the delegation problem the
caveat chain was supposed to solve.

**"You now have two credential formats."** Yes, and it needs an ADR before a line is written. The
alternative reading is that attenuation belongs *inside* the SD-JWT presentation as a chained set of
narrowing statements, which avoids the second format at the cost of doing something non-standard
with a standard. Genuinely unresolved.

**"Sub-agents can just leak what they received."** True, and out of scope for this idea. That is
[consent canaries](consent-canaries.md), which is why the two are next to each other.

**"Does the creator understand a tree of passes?"** Probably not, and T-5 says so. A delegation tree
is more information on a screen whose whole design problem is that it already asks for too much
attention. The mitigation is that the default view stays one row per app and the tree is an
expansion, which is a UI claim we would have to test rather than assert - see the human comprehension
eval in `../engineering/evaluation-and-benchmarks.md`.

## Effort

Three to four days for the mechanism (HMAC chain, caveat verification, narrowing-only enforcement,
the delegation tree in the passes list). Longer for the ADR arguing the two-format question, which
should come first.

## Sources

- [Macaroons: Cookies with Contextual Caveats for Decentralized Authorization in the Cloud, NDSS 2014](https://www.ndss-symposium.org/ndss2014/ndss-2014-programme/macaroons-cookies-contextual-caveats-decentralized-authorization-cloud/)
