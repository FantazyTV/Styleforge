# Idea 3: consent canaries, or attributing a violation to a pass

**Proposed. Not built.** The most speculative of the five and the one to be most careful about
claiming.

**Status:** deliberately not planned. `docs/plan/creative-extensions.md` declines it for two
reasons. It is a research direction rather than a week of work, so there is no sliver of it that
would be honest to ship. And a story that rests on marking is the worst available ground for the
second audience, whose own published work covers weaknesses in LLM watermarking. Declining it is
recorded rather than left implicit, because the temptation to build the most impressive-sounding of
the five is real.

---

## The problem

`architecture/overview.md` lists a non-goal in plain language: *"Not enforcement. We make terms
checkable and violations detectable. We cannot make a non-compliant party comply."*

Look closely at "violations detectable" and it is narrower than it sounds. What we detect is a
verifier that **checked badly** - a stale status read, a widened request. What we cannot detect at
all is a verifier that checked correctly, received `terms.training: not allowed`, and trained on the
creator's work anyway. That is the violation creators actually fear. It is the one the whole project
is motivated by. And our answer is currently that we would never know.

This idea does not fix that. Nothing fixes that. It proposes something weaker and still worth
having: **if a violation is ever discovered, make it attributable to a specific pass.**

## The papers

**Radioactive data: tracing through training**, Sablayrolles, Douze, Schmid, Jégou, ICML 2020.
[VERIFIED, PMLR v119] The technique *"makes imperceptible changes to these samples such that any
model trained on them will bear an identifiable mark"*, and detects that mark *"with high confidence
(p < 0.0001) when only 1% of the data used to train a model is radioactive"*, on ImageNet with
ResNet-18, VGG-16 and DenseNet-121.

The number that matters is the p-value. This is a **statistical hypothesis test with a stated
confidence**, not a watermark that a human squints at. It produces the kind of evidence that could
be put in front of somebody.

**Optimal probabilistic fingerprint codes**, Gábor Tardos, STOC 2003. [VERIFIED, ACM] Codes for n
users that are epsilon-secure against c colluding pirates, with length O(c² log(n/epsilon)),
improving on Boneh-Shaw by roughly a square. Tardos proved matching lower bounds, so the length is
optimal within a constant.

**Extracting Training Data from Diffusion Models**, Carlini, Hayes, Nasr, Jagielski, Sehwag, Tramèr,
Balle, Ippolito, Wallace, USENIX Security 2023, pp. 5253-5270. [VERIFIED, USENIX] Establishes the
premise the whole idea rests on: diffusion models *"memorize individual images from their training
data and emit them at generation time"*, with over a thousand training examples extracted from
state-of-the-art models. Cited here not as a method but as the evidence that a creator's work does
persist inside a trained model in a recoverable form.

## The mapping [INFERRED]

Radioactive data marks a dataset so you can test whether a model trained on it. Tardos codes assign
each recipient a distinct mark so that a leak identifies the recipient, even when several collude.
Compose them and the result is **per-pass marking**:

```
creator's work
      │
      ├── pass A (StyleForge, style-transfer)   → carrier marked with code word A
      ├── pass B (Talent Agency, licensing)     → carrier marked with code word B
      └── pass C (QuoteBot, quotation)          → carrier marked with code word C
```

Each grant delivers a copy carrying its own code word. If a model later tests positive for code word
B, the creator has a statistical result naming **which pass** the training data came through. Not
which company breached a contract in general terms: which grant, on which date, for which declared
purpose, with the receipt for it already in the log.

Tardos codes are the reason this survives the obvious counter. An adversary who obtains copies
through two passes and averages them to wash out the mark is exactly the *collusion* case Tardos
codes are designed against, with a proven bound on how many colluders it takes.

## What this composes with

- **The receipt log** already records which pass disclosed what, and when. The canary supplies the
  other half: which pass the leaked material travelled through. Together they are a dated,
  attributable claim rather than a suspicion.
- **[The transparency log](consent-transparency-log.md)** supplies the ordering. "This code word was
  issued under a pass that existed between these two signed heads" is a statement about time that
  the creator cannot have fabricated after the fact, which is the first thing anyone would allege.
- **[Attenuable passes](attenuable-passes.md)** extends the marking down the delegation chain: each
  attenuation gets its own code word, so a leak points at a node in the tree rather than at its root.
  This is the strongest single argument for building both.

## The honest objections, which are serious

**"This only works if you deliver the work through the passport."** The largest limitation by a wide
margin. Our system discloses *terms*, not files. Marking a carrier means the creator's actual work
flows through a pass, which is a substantially bigger product than the one we built. Anyone reading
this idea should read that sentence twice before getting excited.

**"Radioactive data is demonstrated on image classifiers."** The ICML result is ImageNet
classification with ResNets and VGG. Generative models, text, and audio are not that, and the
transfer is an open research question rather than a deployment detail. `[INFERRED]`, and weakly.

**"You are proposing that a creator sue somebody."** Attribution is only as useful as the forum that
would hear it. A p-value is not a court and we have no standing to claim it is. What the technique
genuinely provides is *evidence*, and evidence has value in negotiation, in platform enforcement,
and in journalism long before it has value in litigation. Claiming more than that would be exactly
the overreach this project's threat model exists to avoid.

**"Marking is a modification of the creator's work."** Imperceptible is not unmodified. A creator
who cares about their work at the pixel level has a legitimate objection, and the answer has to be
consent: marking is opt-in per pass, visible on the request screen, and never a default.

**"An adversary who knows the scheme can strip the mark."** Sometimes. This is the ordinary
robustness arms race and we should not pretend to be outside it.

## Why include it at all

Because it is the only idea of the five that addresses the violation creators actually care about,
and because saying "we cannot detect that, here is the nearest thing that exists in the literature,
here are its four serious limitations" is a better answer than the silence currently in
`overview.md`.

## Effort

Not a week's work. This is a research direction with a prototype at the end of it, and the correct
first step is a two-day literature review on radioactive-data transfer to generative models, whose
plausible outcome is "not yet."

## Sources

- [Radioactive data: tracing through training, ICML 2020](https://proceedings.mlr.press/v119/sablayrolles20a.html)
- [Optimal probabilistic fingerprint codes, Tardos, STOC 2003](https://www.renyi.hu/~tardos/fingerprint.pdf)
- [Extracting Training Data from Diffusion Models, USENIX Security 2023](https://www.usenix.org/conference/usenixsecurity23/presentation/carlini)
