# AI Passport - what it actually exposes

**The most important file in this repo.** Everything we build must sit correctly on the line drawn
below. Getting this wrong - claiming an integration we don't have - costs more than any feature
gains.

---

## The model, in Egoist's own words

**[VERIFIED - from ego.ist]**

### Card / EGO / public profile
A free public profile at `ego.ist/i/you`, positioned as a better Linktree. The private memory graph
grows behind it. **This is the public, readable surface.**

### Read loop
An app issues a request naming the fields it wants, with a **purpose** and a **duration**:

```
read: ["style.preferences", "profile.sizes", "commerce.budget"]
purpose: "..."
duration: "session"
```

The user sees the requesting company, the fields, the purpose and the duration, then chooses
**Approve / Edit request / Deny**.

Note the middle option. *Edit request* - the user can narrow what was asked for rather than facing
a binary. That is the most user-respecting detail in their whole model and we should mirror it.

### Write loop
Durable facts an app learns become a **`suggest:` proposal** that lands in a private **Inbox**. The
user approves or rejects before anything becomes memory. **Nothing is written silently.**

### Passes
*"An app can read a category of your data only after you approve an exact, revocable pass for that
category."* A pass is scoped to **one app, one category, one duration**, and is revocable at any
time at `my.ego.ist/passes`.

### Receipts
**Content-free activity receipts** at `my.ego.ist/activity`. Every read and every proposed write is
inspectable - e.g. *"Ralph Lauren accessed your Passport."* Content-free means the log proves the
access without restating the data.

### Categories
Goals, Knowledge, Purchases, Preferences, Taste, Apps.
Developer-facing context types: saved facts, preferences/constraints, active project, availability,
taste, receipts.

---

## The line: what is live vs. what is not

### [yes] LIVE AND PUBLIC - build against this

**[VERIFIED]** The **`egoist-cards` MCP server**:

```
claude mcp add --transport http egoist-cards https://ego.ist/api/cards/mcp
```

Six tools:

| Tool | Purpose |
|---|---|
| `read_public_profile` | Read a creator's public passport/card |
| `search_shapes` | Search design shapes |
| `get_design_guide` | Retrieve design guidance |
| `get_card_design` | Fetch a card's design |
| `save_card_design` | Persist a card design |
| `render_card_preview` | Render a preview |

**[warning] [UNVERIFIED] The parameter schemas for these six tools could not be extracted** - the endpoint
blocks automated fetching. **Introspect them with a live MCP client as the first build task**, then
update this file. Do not write code against guessed signatures.

No permission is required to use a public endpoint. This is our real integration.

### [no] NOT AVAILABLE - stub to spec, and say so

**[VERIFIED]** A **memory connector** exists at `https://passport.ego.ist/mcp`, usable inside
Claude/ChatGPT/Gemini via OAuth. But the **app-requesting side is not self-serve** - it sits behind
a *"Request access"* form, and the product is pre-GA.

**[VERIFIED]** **No public SDK, OpenAPI spec, or schema exists.**

**[warning] [MARKETING] The `read` / `purpose` / `duration` / `suggest` / receipt JSON blocks above are
illustrative examples from ego.ist's developer page.** They are *not* a verified live API contract.
We mirror their vocabulary because fluency is scored - but we never claim we called them.

---

## The gap we exploit

**[INFERRED]** AI Passport today carries **permissioned memory**. It does not carry **cryptographic
proof**.

That distinction matters:

| | Memory (what Egoist has) | Proof (what's missing) |
|---|---|---|
| Trust basis | The passport asserts it | A signature attests it |
| Verifiable offline? | No | Yes |
| Selectively disclosable? | By field, by policy | By field, cryptographically |
| Revocable in a way a third party can check? | Within the passport | Via a status list, anywhere |
| Unlinkable across verifiers? | No | Possible (BBS+) |

**Nobody has cleanly married portable AI context with cryptographically verifiable, selectively
disclosed, revocable claims.** That is the white space, and it's where a technical team can visibly
out-think the brief rather than merely restating it.

Our build adds a thin proof layer on top of their model - using their vocabulary, filling their
gap. That framing ("here is the next primitive your model needs") is also the best possible
interview opener.

---

## Rules for building on this

1. Introspect the real MCP tools before coding. Update this file with actual schemas.
2. Mirror their vocabulary exactly. Card, pass, read request, purpose, duration, suggest, inbox,
   receipt, category. Do not invent synonyms.
3. Preserve **Approve / Edit request / Deny**. The edit path is the differentiator.
4. Never write to memory without an inbox proposal step.
5. Emit a receipt for every read and every proposed write, with no exceptions and no content.
6. In the submission, state which half is live and which is stubbed, in one plain sentence.
