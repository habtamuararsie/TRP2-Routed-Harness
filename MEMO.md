# Recommendation to Copperline's VP of Engineering

**Recommendation: Do not deploy this router for production decisions or claim cost savings yet.** The offline routing core is implemented and the latest recorded full offline suite passed 87 tests (0 failures). There is no verified provider execution, Harbor trial proving this extension loaded, tuning data, or held-out A/B/Best result. Policy and reference-pricing files exist, but their live model availability and billing alignment are unverified.

**What routing saved:** unknown. No evaluated task has measured savings, pass rate, cache-hit rate, or latency. The synthetic diagnostic estimates in local traces are not bills or benchmark results.

**What it cost in failed tasks:** unknown. No official tasks ran. One Pi integration diagnostic safely stopped because its configured synthetic target was absent from Pi's model registry; it did not reach a provider. The evidence does not support a production failure-rate estimate.

**Uncertainty:** the 20-task held-out draw and A/B/Best runs do not exist in this workspace, so there is no paired confidence interval or detectable pass-rate-drop estimate. The current tests use synthetic models and mock Pi events.

**What an engineer sees:** `/route` explains a recent decision; task receipts and JSONL distinguish estimates from provider-reported usage. Current receipt files are diagnostics with unavailable actual usage, not a completed task's billing record. `/route subtask <spec>` has a Pi SDK dispatcher implementation for an isolated in-memory session; only a fake dispatcher has been exercised in offline tests, so real SDK dispatch and provider response remain unverified. Invocation with credentials may incur provider charges.

**How to turn it off:** `/route off` disables automated selection and pins the configured model while sensitive-path floors remain active. Use `/route on` to re-enable routing when policy configuration exists.

Before reconsidering deployment, verify a no-credential Harbor extension-load trace, exact Pi model availability and next-call behavior, a concrete versioned policy/pricing catalog, then complete authorized tuning and the official held-out A/B/Best evaluation. Do not make paid provider calls without explicit authorization.
