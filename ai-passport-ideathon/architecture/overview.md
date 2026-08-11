# Architecture overview

## The problem, structurally

A creator's consent today is attached to the **wrong object**.

- **C2PA** attaches provenance to a *file* - it dies when the file is re-encoded or re-uploaded.
- **RSL / robots.txt** attaches terms to a *site* - it only governs crawlers, and only ones that
  comply.
- **A licence page** attaches terms to *prose* - no machine reads it.

All three attach consent to the artifact or the domain. None attaches it to **the creator**. So
when a creator's work, style, or likeness moves into an AI tool - often a tool the creator is
using themselves - the terms don't come with it.

**Our move: attach consent to the passport.** Consent becomes a property of the person, travels
wherever their passport travels, and can be checked, narrowed, expired, and revoked.

---

## Components

```
┌─────────────────────────────────────────────────────────────────┐
│  CREATOR                                                        │
│                                                                 │
│  ┌───────────────┐   ┌──────────────────┐   ┌────────────────┐  │
│  │ Card          │   │ Consent          │   │ Passes         │  │
│  │ (public)      │   │ Credential       │   │ (live grants)  │  │
│  │               │   │                  │   │                │  │
│  │ ▸ REAL: MCP   │   │ VC 2.0, signed   │   │ app+category   │  │
│  │   egoist-cards│   │ allowed uses,    │   │ +duration      │  │
│  │               │   │ attribution,     │   │ revocable      │  │
│  │               │   │ no-training,     │   │                │  │
│  │               │   │ likeness scope   │   │                │  │
│  └───────┬───────┘   └────────┬─────────┘   └───────┬────────┘  │
└──────────┼────────────────────┼─────────────────────┼───────────┘
           │                    │                     │
           │            ┌───────▼─────────┐   ┌───────▼────────┐
           │            │ Disclosure      │   │ Status List    │
           │            │ (SD-JWT)        │   │ (Bitstring)    │
           │            │ purpose-scoped  │   │ revoked = 1    │
           │            └───────┬─────────┘   └───────┬────────┘
           │                    │                     │
┌──────────▼────────────────────▼─────────────────────▼───────────┐
│  REQUESTING APP / AGENT                                         │
│                                                                 │
│  read: [...]  purpose: "..."  duration: "session"               │
│         │                                                       │
│         ▼                                                       │
│  ┌──────────────────────────────────────────┐                   │
│  │ Approve  │  Edit request  │  Deny        │  ← creator decides│
│  └──────────────────────────────────────────┘                   │
│         │                                                       │
│         ▼  verify signature -> check status list -> enforce terms │
└─────────────────────────┬───────────────────────────────────────┘
                          │
                  ┌───────▼────────┐
                  │ RECEIPT LOG    │  content-free, append-only
                  │ every read     │  every proposed write
                  └───────┬────────┘
                          │  field names only, never values
                  ┌───────▼────────┐
                  │ COMPANION      │  renders state, decides nothing
                  │ (Pica)         │  see architecture/companion.md
                  └────────────────┘
```

---

## What's real and what's stubbed

| Component | Status |
|---|---|
| Card read | **Real** - `egoist-cards` MCP, live public endpoint |
| Consent credential | **Ours** - VC 2.0, our own schema, genuinely signed and verified |
| Selective disclosure | **Ours** - SD-JWT, real crypto |
| Status list / revocation | **Ours** - Bitstring Status List, real |
| Pass model, read request, inbox, receipts | **Stub, faithful to Egoist's documented shapes** |
| Companion (Pica) | **Ours** - renders the receipt stream, holds no data of its own |

The stubbed row mirrors vocabulary published on ego.ist's developer page. Those shapes are
*illustrative examples*, not a verified API contract - see
`docs/research/ai-passport-primitives.md`. We say this in the submission rather than blurring it.

---

## The layer we're adding

Egoist's passport carries **permissioned memory**. It does not carry **cryptographic proof**.

| | Memory | Proof |
|---|---|---|
| Trust basis | The passport asserts it | A signature attests it |
| Verifiable by a third party offline? | No | Yes |
| Revocation checkable outside the passport? | No | Yes, via status list |
| Unlinkable across verifiers? | No | Possible (BBS+) |

The pitch - and the interview opener - is: *here is the next primitive your model needs, built in
your vocabulary, on your live surface.*

---

## Explicit non-goals

- **Not a wallet.** The world has wallets.
- **Not a blockchain.** Revocation needs a status list, not consensus.
- **Not watermarking or AI-detection.** Weak, and directly in the co-founder's line of critique.
- **Not proof of personhood.** We consume a human-authorisation assertion; we don't build one.
- **Not enforcement.** We make terms checkable and violations detectable. We cannot make a
  non-compliant party comply, and we don't pretend to.
