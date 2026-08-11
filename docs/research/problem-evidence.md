# Problem evidence - citable, per track

The brief scores "a real problem." Open the submission with documented harm, not a hypothesis.
**Every figure here carries its source and its type.** Laundering a vendor survey into a hard number
would undercut the entire thesis of this project.

---

## CREATIVE - our track

### Bartz v. Anthropic

**[VERIFIED]**

- Final approval granted **20 July 2026** by **U.S. District Judge Araceli Martínez-Olguín**,
  N.D. Cal., **Case No. 3:24-cv-05417-AMO**.
- Per the **Authors Guild**: **~$1.5B** for **~500,000 works** sourced from LibGen/PiLiMi, at
  **~$3,000 per work**.
- Lead plaintiffs' attorney **Justin Nelson** called it *"the largest known copyright recovery in
  history."*
- As of April 2026, claims had been filed for **91.3%** of listed works.
- Judge Alsup had earlier held that **training itself was fair use**, but that **pirated acquisition
  was "irredeemably infringing."**

**[VERIFIED]** Disney and Universal are suing Midjourney.

**Why this is the right opener for this judge.** It is recent, precise, court-documented, and it
establishes that the *acquisition* of creative work - not its use - is where the legal system
located the harm. That is exactly what a consent credential addresses. And Erin is herself a
large-scale creator; this is not an abstraction to her.

**The framing to use:** the settlement compensates creators *after* the fact, at $3,000 a work,
through a class action that took years. There is still no mechanism for a creator to say in advance
what they permit, in a form a machine can check. Consent arrives as litigation because it has
nowhere else to live.

### Supporting

**[REPORTED]** ~70% of training datasets lose licence information at the source. AI-bot robots.txt
non-compliance rose ~4× (3.3% -> 13.26%) between Q4 2024 and Q2 2025.

**[VERIFIED]** Midjourney does not embed C2PA Content Credentials - provenance coverage is partial
even among major generators.

---

## AGENTS - informs our threat model

**[VERIFIED]** **Prompt injection is #1 on the OWASP Top 10 for LLM Applications (2025).**
**[REPORTED]** Attack success rates cited between **50-84%**.

**[VERIFIED]** Real incidents:

- **EchoLeak** - CVE; zero-click data exfiltration from M365 Copilot.
- **Devin AI** - manipulated to expose ports, leak tokens, install C2 (Rehberger, ~$500 test).
- **Clinejection** - **17 Feb 2026**; a malicious GitHub issue led to an npm supply-chain compromise
  of Cline.

**[REPORTED]** Gravitee's *State of AI Agent Security 2026*, a survey of **919 executives and
practitioners**: **88% of organisations reported confirmed or suspected AI-agent security incidents
in the past year** (92.7% in healthcare); **82% of executives feel confident** existing policies
protect them from unauthorised agent actions, while **only 21% have runtime visibility** into what
their agents do. Attribute as a vendor survey - the confidence-reality gap is the interesting part,
not the headline percentage.

**[REPORTED]** Adversa AI: ~35% of real-world incidents triggered by simple prompts, some causing
>$100K damage, with no exploit code involved.

**Use:** this is David's home turf, and it justifies why our design binds purpose into the signed
request and emits receipts. Cite it in the threat model, not the opening.

---

## WORK - the fallback track

**[REPORTED]** North Korean IT-worker infiltration:

- Thousands of operatives; **hundreds of Fortune 500 companies** have unwittingly hired them;
  hundreds of millions of dollars per year funnelled to the regime since 2018.
- **[VERIFIED]** US Treasury sanctioned a network tied to ~**$800M** in 2024.
- **[REPORTED]** CrowdStrike tracked a **220% rise in 2025**. SentinelOne tracked **360 fake DPRK
  personas** applying to it in one period.
- **[REPORTED - one person's estimate, not a measured rate]** Crypto-startup founder Harrison Leggio
  estimates ~**95% of résumés** to his job posts come from DPRK engineers. Do **not** cite this as a
  statistic.
- **[REPORTED]** Workers use AI face and voice changers to pass live interviews.

**Use:** the most visceral documented problem of the four tracks. If we pivot to Work, this opens
the submission and `prior-art-landscape.md` §5 supplies the solution shape.

---

## IDENTITY - context only

**[REPORTED]** Imperva's 12th annual **2025 Bad Bot Report** (Thales), *"The Rapid Rise of Bots and
the Unseen Risk for Business"*:

- Automated traffic **surpassed human for the first time in a decade, at 51%**.
- Bad bots rose for a sixth consecutive year to **37%** of all traffic (from just over 30% in 2023).
- **44%** of advanced bot traffic targets APIs.
- **ByteSpider Bot** alone accounted for **54%** of all AI-enabled attacks.
- Financial services was the most-targeted sector for account takeover.

Deepfake-driven fraud and Sybil attacks are the backdrop to the proof-of-personhood surge.

**Use:** background only. Strong problem, most conceptually crowded track - see
`docs/plan/strategy-report.md` for why we're not entering it.

---

## Citation discipline

| Type | How to phrase it |
|---|---|
| Court record | "Final approval was granted on 20 July 2026 in *Bartz v. Anthropic*…" |
| Vendor survey | "A 2026 vendor survey of 919 practitioners reported…" |
| Company claim | "The company says…" / "According to its launch announcement…" |
| One person's estimate | "One founder estimates…" - never as a rate |
| Our inference | "We think…" - and only in the plan, not the submission |

Getting this right is itself an argument for our competence on a project about provenance.
