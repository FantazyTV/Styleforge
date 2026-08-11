# Data model

Four objects: the **consent credential**, the **read request**, the **pass**, the **receipt**.

Shapes below are **our design**, illustrative and subject to change once the real MCP schemas are
introspected. Egoist-derived field names are marked; the rest are ours.

---

## 1. Consent credential

A W3C VC 2.0 credential the creator holds, describing what may be done with their work, style and
likeness. Signed at issue; fields individually disclosable via SD-JWT.

```jsonc
{
  "@context": ["https://www.w3.org/ns/credentials/v2"],
  "type": ["VerifiableCredential", "CreatorConsentCredential"],
  "issuer": "<creator's DID>",          // self-issued: these are their terms, not a third party's
  "validFrom": "...",
  "validUntil": "...",                   // consent expires by default
  "credentialStatus": {
    "type": "BitstringStatusListEntry",  // revocation, checkable by any verifier
    "statusPurpose": "revocation",
    "statusListIndex": "...",
    "statusListCredential": "..."
  },
  "credentialSubject": {
    "id": "<creator's DID>",
    "card": "ego.ist/i/<handle>",        // links to the REAL public card
    "terms": {
      "training":     { "allowed": false, "exceptions": ["Internet Archive"] },
      "styleTransfer":{ "allowed": true,  "attribution": "required" },
      "likeness":     { "allowed": false },
      "voice":        { "allowed": false },
      "remix":        { "allowed": true,  "commercial": false, "shareAlike": true },
      "quotation":    { "allowed": true,  "maxProportion": 0.1 }
    },
    "permits": {                         // the answers, derived at issue time
      "training":  false,                // and disclosable without the object above
      "likeness":  false,
      "voice":     false
    },
    "attribution": { "name": "...", "url": "...", "required": true },
    "contact": "..."                     // disclosed only for licensing purposes
  }
}
```

**Design notes.**

- **Self-issued.** These are the creator's own terms - a third-party issuer would be claiming
  authority it doesn't have. Be ready for the interview question: *what does this signature
  actually attest?* Answer: it attests the **terms**, not **ownership** of the underlying work.
  Those are different claims and we're explicit about it.
- **Expires by default.** Consent that never lapses isn't consent, it's a transfer.
- **Every leaf is individually disclosable.** A tool asking about quotation learns nothing about
  the likeness policy.
- **Some purposes are questions, and get the answer instead of the object.** `permits.*` holds the
  bare yes/no for the three terms that are ever asked that way, computed from the terms at issue
  time and signed alongside them. A training-eligibility check gets `permits.training` and never
  `terms.training`, whose `exceptions` list names the parties the creator has already licensed. It
  is **not** a predicate proof and must never be called one: the verifier learns a fact it was
  handed, not one it verified anything about (`docs/ideas/predicate-disclosure.md`). Only
  `training`, `likeness` and `voice` have answer leaves; style transfer needs to know whether
  attribution is required and quotation needs the proportion, so neither is answerable alone.
- `contact` exists specifically to be *withheld* in most flows - a visible demonstration of
  minimisation.

---

## 2. Read request

Issued by an app or agent. Mirrors Egoist's documented shape (field names marked **[Egoist]**).

```jsonc
{
  "app": { "id": "...", "name": "...", "key": "<public key>" },
  "read": ["terms.training", "terms.styleTransfer", "attribution"],  // [Egoist]
  "purpose": "Check whether this work may be used for style transfer", // [Egoist]
  "duration": "session",                                              // [Egoist]
  "onBehalfOf": { "principal": "<creator DID>", "humanAuthorized": true },
  "requestedAt": "...",
  "signature": "..."   // purpose and scope are INSIDE the signature
}
```

**The critical property:** `purpose` and `read` are **inside the signed envelope**. Text arriving
later - an injected instruction in a document, a poisoned tool result - cannot widen the scope,
because widening it would invalidate the signature. This is the direct answer to the
prompt-injection question. See `threat-model.md` T-2.

---

## 3. Pass

A granted permission. Scoped exactly as Egoist scopes it: **one app, one category, one duration.**

```jsonc
{
  "id": "...",
  "app": "...",
  "category": "terms.styleTransfer",   // ONE category [Egoist]
  "grantedFields": ["terms.styleTransfer", "attribution"],
  "purpose": "...",
  "grantedAt": "...",
  "expiresAt": "...",
  "status": "active",                  // active | expired | revoked
  "narrowedByUser": true               // set when the creator used "Edit request"
}
```

`narrowedByUser` exists to be surfaced in the UI. When a creator narrows a request rather than
accepting it wholesale, that's the clearest evidence of real user control in the whole system, and
it should be visible in the passes list.

---

## 4. Receipt

Content-free. Append-only. One per read and per proposed write.

```jsonc
{
  "id": "...",
  "type": "read",              // read | write-proposed | write-approved | revocation | stale-check
  "app": "...",
  "fieldsAccessed": ["terms.styleTransfer"],  // WHICH fields, never their VALUES
  "purpose": "...",
  "passId": "...",
  "statusCheckedAt": "...",    // when the verifier last checked the status list
  "fresh": true,               // false ⇒ verifier acted on a stale status check
  "at": "..."
}
```

**Content-free** means: the log proves *that* `terms.styleTransfer` was accessed, never *that it
said false*. An audit log that leaks the data it audits is a second copy of the problem.

`fresh` is the enforcement-visibility mechanism. We cannot force a verifier to re-check the status
list. We can record that it didn't, and show the creator. Unenforceable becomes detectable.

---

## Field-level disclosure matrix

What a verifier receives, by declared purpose. The point of the demo's verifier view is showing the
blanks as blanks.

`terms.*` is the policy object, `permits.*` is the bare answer. A purpose gets one or the other,
never both, except licensing, which is the conversation where everything is on the table.

| Purpose | terms.training | terms.styleTransfer | terms.likeness | terms.voice | terms.remix | terms.quotation | permits.training | permits.likeness | permits.voice | attribution | contact |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Style transfer check | - | [yes] | - | - | - | - | - | - | - | [yes] | - |
| Training eligibility | - | - | - | - | - | - | [yes] | - | - | [yes] | - |
| Likeness/voice use | - | - | - | - | - | - | - | [yes] | [yes] | [yes] | - |
| Quotation in output | - | - | - | - | - | [yes] | - | - | - | [yes] | - |
| Licensing enquiry | [yes] | [yes] | [yes] | [yes] | [yes] | [yes] | [yes] | [yes] | [yes] | [yes] | [yes] |

Only the last row justifies `contact`. Everything else gets a blank - and the verifier view shows
it as a blank, not as an absence. Note the second row: training eligibility gets the answer and not
the policy, so the exceptions list stays cryptographically absent rather than filtered out.
