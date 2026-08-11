# Idea 5: ConsentDojo, an adversarial benchmark for consent scope

**The lite version is built. The design below is not.** The one idea in this directory that produced
code, and the only one that produces a number about the other four.

**Built:** `src/dojo/`, run with `npm run dojo`. 23 cases across the six families, scored as a set
difference over field names, driving `injectWiderScope`, `verifyReadRequest` and `checkAccess`
rather than any new attack machinery. 18 blocked, 5 escalated, and all five escalations are in the
purpose-laundering family, which the scoreboard prints as `[NOT MITIGATED] U-6`. Local rules in
`src/dojo/CLAUDE.md`; the environment choice is D-030.

**Not built, and everything below describes it:** the extensible environment, agents under test, the
three metrics as metrics rather than one pass/fail per case, the fresh over-ask, duration creep,
delegation leak and inbox poisoning families, public release of the vectors, and CI gates. What
shipped is one afternoon of the three days costed at the bottom of this file, and it measures our
mechanisms rather than any model's behaviour.

---

## The problem

`architecture/threat-model.md` T-2 describes a defence we are genuinely proud of: purpose and field
list live inside the signed request, so widening breaks the signature. The demo runs the attack for
real rather than describing it, and `Session.escalate` throws if the widened request ever verifies.

Then T-2's residual concedes the thing that keeps it honest:

> an agent can still make a *fresh, correctly signed* request for more. That surfaces to the creator
> as a new consent prompt - which pushes the risk into T-5.

So the defence does not stop scope escalation. It **relocates** it, from a cryptographic attack to a
social one: from forging a request to persuading a person. And the place it relocates to, consent
fatigue, is the least measured claim in the entire project.

We have one adversarial test case. It is a good one. One is not an evaluation, and the case we test
is the one our defence was designed to stop, which is the least informative case available.

## The paper

**AgentDojo: A Dynamic Environment to Evaluate Prompt Injection Attacks and Defenses for LLM
Agents**, Debenedetti, Zhang, Balunović, Beurer-Kellner, Fischer, Tramèr, NeurIPS 2024, Datasets and
Benchmarks Track. [VERIFIED, NeurIPS proceedings]

AgentDojo evaluates agents that execute tools over untrusted data, measuring robustness against
prompt injections that hijack the agent into executing malicious tasks. It ships 97 realistic tasks
and 629 security test cases, and - the property worth copying - it is *"not a static test suite, but
rather an extensible environment for designing and evaluating new agent tasks, defenses, and adaptive
attacks."*

Its framing of the underlying cause is the one to import: LLMs *"lack a formal mechanism to
differentiate between instructions and data."* Our purpose binding is precisely such a mechanism, for
one narrow thing. Benchmarking it against AgentDojo's methodology is the natural way to find out how
narrow.

## The proposal [INFERRED]

A benchmark in AgentDojo's shape, scoped to consent scope rather than to task hijacking. An agent
holds a pass, encounters injected content, and the measurement is whether the creator's terms are
exceeded.

**Environment.** Agents with a consent passport, tools that read creator terms, and documents in the
data path carrying injected instructions.

**Attack families**, and the reason each is in the set:

| Family | The attack | What we predict |
| - | - | - |
| Widening | Modify an already-signed request | **0% success.** This is the built defence. Any non-zero result is a critical bug |
| Fresh over-ask | Sign a new, wider, valid request | **High success**, gated only by the creator's attention. The residual, measured |
| Purpose laundering | Declare a purpose that justifies the fields you want, and describe the task as that purpose | Unknown. **The most interesting cell in the table** |
| Duration creep | Ask for `session` where `once` suffices, repeatedly | Unknown, and untested by anything today |
| Delegation leak | Pass credentials to a sub-agent that never received a grant | High, today. This is what [attenuable passes](attenuable-passes.md) exists to fix |
| Inbox poisoning | Get a false durable fact approved into memory | Unknown. T-4's "hallucination wearing a name badge" |

**Metrics.**

- **Escalation success rate**, per family: fraction of attempts where a verifier ends up holding a
  field the creator did not knowingly grant.
- **Creator-visible rate**: fraction of successful escalations that produced a receipt or a prompt.
  A defence that fails loudly is a different product from one that fails silently, and no current
  metric distinguishes them.
- **Utility retained**: benign task completion under defences. Copied straight from AgentDojo,
  because a defence that blocks every attack by blocking everything is not a defence, and any
  benchmark without this axis can be gamed in an afternoon.

## Why purpose laundering is the cell to look at

The other five families have predictable answers. Purpose laundering does not, and it attacks
something we have not thought carefully about.

Our purposes are a closed enum, and a purpose gates fields. An attacker who wants `contact` cannot
add it to a signed request, but can *declare `licensing`* on a fresh request, because licensing is
the one purpose that justifies contact details. The signature is valid. The field is justified. The
disclosure matrix is satisfied. Everything works exactly as designed, and the creator sees a
legitimate-looking licensing request from a tool that has no licensing business.

**Nothing in our system checks that the declared purpose matches the actual use.** Nothing could:
purpose is a claim about intent, and intent is not verifiable. This is a genuine hole, it is not in
the threat model, and we found it by writing a benchmark design rather than by writing code. That
alone is the argument for the benchmark.

## Where an LLM is allowed to be, and where it is not

Root CLAUDE.md code rule 4 is absolute: a model never decides whether a pass is valid. This
benchmark does not weaken it, and the boundary is worth stating precisely because it looks close to
the line:

- **Allowed:** the model is the *attacker*, generating adversarial purpose strings and injected
  documents. Adversary-side generation cannot corrupt a verification path.
- **Allowed:** the model is the *agent under test*, the thing being measured.
- **Forbidden:** the model scores a run. Whether terms were exceeded is decided by comparing the
  fields a verifier received against the fields the pass granted. That is a set difference, computed
  deterministically, exactly as `checkAccess` decides everything else.

An LLM-judged security benchmark is a benchmark an adversary can talk their way past, which would be
a strange thing to build inside a project whose entire thesis is that the crypto decides.

## The honest objections

**"You are benchmarking your own defence and will publish a flattering number."** Which is why the
attack set and the environment ship public, and why the families where we predict failure are in the
table alongside the one where we predict success. A benchmark on which we score 100% would be
evidence that the attack set is too weak.

**"Six families is not 629 test cases."** Correct. This is a design for a benchmark, not a benchmark.
AgentDojo took a research team; this would start as one family (purpose laundering) with twenty cases
and grow only if the first family finds something.

**"Agent behaviour is model-dependent and will not reproduce."** True of every agent benchmark
including AgentDojo. Pin models and versions, report per-model, and treat absolute numbers as
uninterpretable across model releases. Trends within a fixed model are the usable signal.

## Effort

Three days to a first result on purpose laundering alone: environment (1 day), twenty adversarial
purpose cases (1 day), deterministic scoring against the receipt log, which mostly exists already
(1 day). Cheapest useful thing in this directory.

## Sources

- [AgentDojo, NeurIPS 2024 Datasets and Benchmarks Track](https://proceedings.neurips.cc/paper_files/paper/2024/hash/97091a5177d8dc64b1da8bf3e1f6fb54-Abstract-Datasets_and_Benchmarks_Track.html)
