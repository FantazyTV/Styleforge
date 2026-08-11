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

Introspected live on 2026-08-11 by JSON-RPC over streamable HTTP (`initialize` then `tools/list`).
Server identifies as `egoist-cards` v1.0.0, protocol `2025-06-18`, capabilities `{tools}`. It is
**stateless**: it returns no `mcp-session-id`, so `tools/call` works without holding a session.

**[warning] Correction to an earlier assumption.** This server is **not** a passport data API. It is
the **waitlist card design tool**: an editor backend for the visual AI Passport card, described in
its own guide as `"product": "AI Passport waitlist card"`. Five of its six tools do graphic design.
Only one reads a profile.

#### Anonymous - callable with no credentials [VERIFIED]

| Tool | Input schema | Returns |
|---|---|---|
| `read_public_profile` | `{username: string}` **required**, pattern `^[a-z0-9_]{4,20}$` | `{ok, ...}` JSON in a text content block; see three-tier model below |
| `get_design_guide` | `{}` (no parameters) | The full v2 card design schema, ~11KB |
| `search_shapes` | `{query: string}` **required**; `source?: "gi"\|"lu"\|"geo"`; `limit?: int 1-50` | `{ok: true, shapes: [{id, name, tags}]}` |

#### Credentialed - 401 without an editor token [VERIFIED]

All three need `email` plus `designToken`, obtained from *"the editor's copy-prompt flow"*, i.e. a
human joins the waitlist and copies a token out of the browser editor. There is no programmatic way
to mint one.

| Tool | Input schema |
|---|---|
| `get_card_design` | `{email?, designToken?}` (nothing required, but returns 401 without both) |
| `save_card_design` | `{design}` **required**; `email?`, `designToken?` |
| `render_card_preview` | `{email?, designToken?, side?: "front"\|"back"\|"both", design?}` - renders to PNG |

Observed 401 body: `{"ok": false, "status": 401, "error": "provide the email and designToken from
the editor's copy-prompt flow."}`

#### Card design model, in brief [VERIFIED, from `get_design_guide`]

Version 2. Canvas 1000x1585 vertical (or 1585x1000 horizontal), origin top-left. A card has a
`base` (`black`/`white`), a `name`, a `front` (1-20 elements, exactly one `name` element required)
and a `back` (0-20 elements plus a mandatory `qr`). Element kinds: `name`, `text`, `shape`, `draw`.
Fixed 12-token palette (ink, paper, gold, coral, blue, purple, green, silver, red, cream, teal,
rose). Saves are **content-screened server-side**, text and rendered images both.

**[INFERRED] What this means for us.** The only live read we can perform is `read_public_profile`,
against a username that must already have a published public profile. The design half is real and
callable but gated behind a human waitlist token, and it decorates a card rather than exposing
passport data. Our creator card should be driven by `read_public_profile`; the design tools are at
most a nice-to-have for rendering a demo card, and only if someone on the team holds a token.

#### `read_public_profile` response model - three tiers

Probed live 2026-08-11. Two tiers verified, the third constrained by them.

**Tier 1 - malformed handle [VERIFIED].** A username failing the regex (`"ab"`) never reaches
profile logic. The MCP layer rejects it:

```jsonc
// content is flagged isError: true
"MCP error -32602: Input validation error: ... [
  { "origin": "string", "code": "invalid_format", "format": "regex",
    "pattern": "/^[a-z0-9_]{4,20}$/i", "path": ["username"], "message": "Invalid input" } ]"
```

This is a Zod issue array surfaced as a JSON-RPC `-32602`. It is a transport-level error, not a
profile result.

**Tier 2 - valid handle, no published profile [VERIFIED].** A well-formed username with no live
profile (`junokade`, `erinmeryl`: both are homepage mockups, both 404 on the web and return this)
is a **successful tool call** whose payload reports failure:

```jsonc
// no isError flag; this JSON is the content text
{ "ok": false, "error": "we could not find a public profile for that username." }
```

**Tier 3 - success [INFERRED].** Not yet observed: it needs one real published handle, which we do
not hold. But the shape is constrained, not guessed. `ok` is a discriminator and its `false` branch
is verified, so success is `{ "ok": true, <profile fields> }` in the same content-text envelope.
What stays genuinely unknown is only the **profile field names** - the product is "a better
Linktree, share your interests and links", so roughly `{ handle, displayName?, bio?, links[],
interests[] }`, but those keys are not committed to code from a marketing line.

**Design consequence.** The client does not need the field names. Split the response:

- **Envelope [VERIFIED]:** parse the content-text JSON, branch on `ok`. `ok: false` fails closed
  with their error string; `isError` surfaces as a validation error.
- **Payload [INFERRED]:** pass the parsed object through untouched. The creator view renders
  whatever keys are present rather than hardcoding a schema.

So no guessed field name enters `src/`. When a real handle is published, its profile renders as-is
and the only change is promoting Tier 3 to `[VERIFIED]` with one assertion.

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
