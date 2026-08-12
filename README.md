<p align="center">
  <img src="media/thumbnail.png" alt="Consent Passport for Creators: a creator's consent should travel with their work, and when they revoke it, every tool checking finds out in seconds. A bitstring status list panel shows one bit flipped to 1, revoked." width="100%">
</p>

# Consent Passport for Creators

**AI Passport Ideathon - Egoist Machines**
Team: Altruistic Humans · Track: Creative · Lane: Build

**Live:** [passport.ahmedxsaad.me](https://passport.ahmedxsaad.me) - the pitch, and a
[working demo](https://passport.ahmedxsaad.me/demo) of the loop below, deployed to Cloudflare
Workers (one Durable Object per visitor, so two people trying it at once do not share a session).

---

A creator's consent should travel with their work.

Today it doesn't. A creator can post terms on their site, add Content Credentials to a file, or
put a licence in a footer - and none of it survives contact with the AI tools and agents that
actually consume the work. Consent is stated once, in one place, and then decays.

This project attaches consent to the **AI Passport** instead of to the file or the site: a
verifiable credential describing what may be done with a creator's work, style, and likeness,
which a requesting app can check, which discloses only the fields relevant to the stated purpose,
which expires, and which the creator can **revoke** - with the revocation visibly taking effect
downstream.

## Try it

- **Live, no install:** [passport.ahmedxsaad.me/demo](https://passport.ahmedxsaad.me/demo)
- **Locally, from a clean clone:**

  ```bash
  npm install
  npm test        # the whole loop, plus the fail-closed and boundary gates
  npm run demo    # both screens at localhost:4173
  ```

  Node 20+ (types are stripped natively, no build step). `npm run dojo` runs the adversarial
  benchmark; `npm run bench` reproduces the latency table.

## The demo, in one line

A creator grants an AI tool a scoped, time-bound pass; the tool proves compliance; the creator
revokes it; the tool's next check fails - live, on screen, in under ten seconds.

<p align="center">
  <img src="media/screenshot-revocation.png" alt="The revocation moment: the creator's passes list shows StyleForge revoked, and StyleForge's verifier card flips live to REFUSED, access revoked by the creator, while Talent Agency's separate pass stays allowed but is marked has not re-checked." width="100%">
</p>
<p align="center"><sub>The moment the whole submission is built around: one revocation, two independent verifier cards, no reload.</sub></p>

A companion called Pica sits beside the receipt log and moves only when something actually
happened: a read, a proposal, a revocation, a verifier that acted without re-checking. It never
moves on a timer, and when it cannot see the status list it goes translucent rather than looking
calm.

## Where to start reading

- `architecture/overview.md` - how the pieces fit
- `architecture/companion.md` - the companion, its design law, and its thirteen states
- `architecture/threat-model.md` - how it fails, and what we did about it
- `architecture/decisions/` - the ADRs behind the choices with a real alternative
- `docs/decision-log.md` - every significant decision made building this, with options and reasons
- `src/dojo/` - the adversarial benchmark, `npm run dojo`: 23 attacks in six families, five of
  which succeed, all five in the one family we cannot close
- `npm test` - the loop end to end, plus two gates: every single-byte edit of a presentation is
  refused, and the companion cannot import anything but the receipt type
- `npm run bench` - reproduces the latency numbers cited in the threat model

## Status

Prototype built for a one-week ideathon. The Egoist memory API is pre-GA and not self-serve, so
the memory half of the loop runs against a spec-faithful stub of the documented shapes. The public
card surface is a real MCP integration. See `docs/research/ai-passport-primitives.md` for the
line between the two.
