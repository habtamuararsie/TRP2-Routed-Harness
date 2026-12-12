# Routed Harness Design

**Status:** Offline core, versioned policy/pricing, Pi subtask-dispatch path, Harbor agent adapter, and A/B/Best runner are implemented. Runtime integration remains unverified. Pi `@earendil-works/pi-coding-agent@1.8.0` and Harbor `0.28.0` are the documented target versions; the current shell could not verify their runtime behavior.

## Components and policy boundary

`src/plugin/index.mjs` registers Pi's virtual model `routed/auto` and adapts lifecycle events to the shared routing coordinator. `src/engines/interface.mjs` defines advisory engine output. `deterministic-engine.mjs` is non-LLM; `model-backed-engine.mjs` accepts an injected caller and is not a live hosted engine. Both pass recommendations through the same `src/policy/enforcer.mjs` after engine evaluation.

Policy enforcement owns the model allowlist, cost/latency constraints, path floors, step-up/down and no-switch rules, and manual off state. Task text is not policy input. Floors apply after engine output. `policy/policy.json` and `policy/pricing-catalog.json` provide the initial versioned configuration; numerical operational limits are operator defaults and need review before a benchmark.

## Routing levels and context

1. **Between calls:** Pi retains its normal session history and tool results. The virtual route evaluates runtime signals, engine advice, policy, and stay/switch economics for the next LLM call. The plugin does not rewrite ordinary Pi request history.
2. **Fresh-context subtask:** `createSubtaskContext()` builds a context from a written task specification and explicitly selected inputs; parent history and thinking blocks are excluded. `/route subtask <spec>` dispatches through the Pi SDK into a new in-memory child session on the policy-approved model/effort. The dispatcher validates Pi model availability/auth before prompting, does not copy parent messages, disposes the child session, records provider usage when returned, and marks cumulative cost unknown after an unpriced attempt. Offline tests inject a fake dispatcher; live provider dispatch is not verified.

## Signals and controls

Tool failures/test failures and repeated edits can feed step-up signals. `turn_end` adds a clean-turn or no-progress event when the event explicitly supplies a no-progress flag; otherwise it is classified as clean. Policy uses signals/cooldown to govern step-up and explicit step-down. `session_compact` advances the context generation and invalidates prefix/cache warmth. `/route` summarizes recent decisions; `/route off` pins the configured selection and disables automatic routing while retaining safety checks; `/route on` re-enables it.

These lifecycle paths have mock integration coverage, not a recorded live Pi event trace. If Pi does not supply the expected no-progress fields, semantic no-progress is not inferred.

`/route off` starts baseline A/B sessions in pinned mode through the Harbor adapter's `routing_disabled` option. Policy floors and budget enforcement remain active. The Best preset starts auto-routing.

## Switch economics and cache integrity

Before a switch, the estimator compares next-call stay and switch costs using the current prefix size, per-provider uncached input/output and cache read/write rates, TTL and modeled warmth, and any cache creation premium. Unknown price/TTL inputs stay unknown. A model/provider change is treated as a cold target cache; a same-model cache estimate is not a promise of a hit. After a call, provider-reported cached input, uncached input, output and cost are recorded separately from estimates when present.

Switching may lose provider-specific thinking blocks and can require translation or omission of tool/reasoning structures. The context tracker excludes incompatible thinking blocks instead of fabricating them. Compaction invalidates the former prefix assumption and is modeled as cold. The economics and context behavior have synthetic unit tests; provider cache retention, reasoning-effort effects and actual cost reconciliation have not been observed.

## Traces, receipts, and replay

JSONL is append-only: a routing decision is followed by linked actual-usage data. Missing provider usage is recorded as unavailable, never backfilled from an estimate. Receipts aggregate model mix, actual cost/cache hit rate when known, and a clearly labelled Config A pinned-cost estimate only when inputs support it. Offline replay reapplies a changed policy to saved recommendations and does not rerun engines, mutate source traces or call providers.

Current diagnostic traces are not held-out results. They contain unavailable actual usage. `runs/` has no A/B/Best results; therefore no task outcome, benchmark comparison, or final replay impact is claimed.

## Pi/Harbor verification limits

Mock tests exercise virtual model registration, `setModel`/effort calls, errors, usage mapping, signals, compaction, controls, receipts and traces. They do not prove that a model change affects the next real LLM request. Historical records document Pi 1.8.0 extension-load smoke tests and Harbor 0.28.0 install-only verification; there is no Harbor trial trace proving this extension loaded. No provider calls were made. See `docs/reports/TRP2_Runtime_and_Evaluation_Evidence.md` for commands and current blockers.
