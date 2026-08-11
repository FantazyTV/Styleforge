# Repository structure

**Status: proposed, not built.** The current layout is fine for a two-person, two-day build. This is
what it becomes when the goal stops being "ship the demo" and starts being "let a third party
implement a verifier against us."

## The argument for changing it

Not "monorepos are tidy." The current structure has one real weakness:

**The design laws are enforced by review.** Root CLAUDE.md code rule 4 says an LLM never sits in a
verification path. `src/companion/CLAUDE.md` rule 5 says no import from the companion may reach a
verification result. Both are true today because we wrote them down and then paid attention. Neither
is checked by anything. A single `import { checkAccess }` in `src/companion/state.ts` would pass
typecheck, pass the tests, and quietly end the strongest claim in the project.

A package boundary makes it a build error. That is the entire justification, and it is enough.

## Proposed layout

```
packages/
  consent-core/           terms, purposes, the disclosure matrix. Pure, no I/O, no crypto.
  consent-credentials/    issue, selectively disclose, verify, status list. Depends on core.
  consent-verifier/       checkAccess. The only module in the repository that decides anything.
  consent-receipts/       the receipt type, the append-only log, exporters.
  consent-passport/       egoist-cards MCP client (real) + memory inbox (stub). Boundary is the file.
  consent-companion/      the pure state function. May depend on receipts. May not depend on verifier.
apps/
  demo/                   the server and the two screens. The thing a judge opens.
  bench/                  the benchmark harness (latency-and-optimisation.md, item 1).
  conformance/            the verifier conformance vectors (evaluation-and-benchmarks.md).
architecture/  docs/      unchanged
```

## The dependency rules, which are the point

| Rule | What it protects |
| - | - |
| `consent-companion` may not depend on `consent-verifier` | The companion reports, it never decides. Code rule 4, companion rule 5 |
| `consent-core` depends on nothing | The disclosure matrix stays auditable as data, not as behaviour |
| Only `consent-verifier` may import `checkAccess` | One decider, findable by anyone reviewing us |
| No package may depend on `apps/*` | The demo is a consumer of the system, never part of it |
| Nothing outside `consent-passport` may import an MCP or network client | Real and stubbed calls stay separable, `src/CLAUDE.md` rule 3 |

Enforcement is a twenty-line script over the import graph run in CI, not a framework. If it needs a
dependency to check the dependencies, it has failed its own test.

## What this costs

Stated plainly, because the shortest path to done is usually the current one:

- One `npm install` and one run command is a hard local rule (`src/CLAUDE.md` rule 5). Workspaces
  keep that true; a build step per package would break it. So: workspaces, no per-package build,
  Node keeps stripping types.
- Six packages for roughly 1,400 lines of source is a genuinely high ratio. The honest defence is
  that the boundaries are not there to organise the code, they are there to be violations. Five of
  the six exist to make one import illegal.
- It is the wrong move before the deadline and we are not doing it before the deadline. It is item 3
  in the ordering in [README.md](README.md), behind two things that find bugs rather than prevent
  them.

## Staging

1. **Now, nearly free:** the import-graph check, run over the current `src/` layout with the same
   rules expressed as path globs. It buys the enforcement without the restructure. This is the only
   part worth doing under deadline.
2. **After the deadline:** `packages/` and `apps/`, moving files, no logic changes, one commit.
3. **When a third party asks to implement a verifier:** publish `consent-core` and
   `apps/conformance` and nothing else. What we would hand someone is the definition of the terms
   and the tests they must pass, not our implementation of either.
