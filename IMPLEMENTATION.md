# TRP2 Routed Harness — Technical Implementation Report

**Evidence date:** December 12, 2026  
**Repository:** `trp2-routed-harness`  
**Status:** Source implementation and offline verification are present; live routing and benchmark outcomes are not established.

This report describes the implementation and evidence recorded for this repository. It does not claim that tests or external workloads were run while preparing this document.

## 1. Executive Summary

The TRP2 Routed Harness implements an offline-first routing layer for the Pi coding-agent runtime. It presents a virtual model (`routed/auto`), obtains an advisory model-and-effort recommendation, applies policy independently, estimates the economic effect of staying or switching, and records decisions and available usage as JSONL. A Harbor adapter and paired A/B/Best runner provide evaluation infrastructure.

The core contribution is the combined design: an interchangeable decision-engine boundary, independent policy authority, context-aware switch economics, and evidence-oriented telemetry and replay, with explicit separation between simulation and actual provider usage. The implementation has deterministic and injected model-backed engines. The latter requires a caller function (`decisionCaller`); no hosted decision service is configured by default.

The full offline suite was run during this submission-preparation task and passed **90 tests, 0 failed** on December 12, 2026. The tests use mocks and synthetic data. A deterministic demonstration trace records a policy decision and explicitly unavailable provider usage, so it demonstrates local routing and identifier propagation, not a model call. The previously recorded no-provider Harbor custom-agent trial completed without exceptions but produced zero routing decisions and zero provider calls. No benchmark improvement, live provider execution, billed-cost result, or held-out outcome is established.

## 2. Problem Statement and Objectives

Coding-agent sessions can have different model needs across calls: a routine lookup may tolerate a lower-cost model, while repeated failures, sensitive files, or difficult changes may call for a stronger model or reasoning effort. Switching can also affect context continuity and provider prompt-cache costs. A useful router therefore needs more than a model-selection heuristic: it needs policy controls, an account of context and estimated costs, a runtime integration boundary, and records that distinguish predictions from observed usage.

The harness addresses these engineering objectives:

- Recommend a model and effort from structured task/session signals.
- Keep recommendation logic separate from authoritative policy enforcement.
- Enforce sensitive-path floors, allowed-model rules, budget/latency controls, and routing disable/pinning behavior.
- Estimate stay-versus-switch cost without representing reference prices as actual bills.
- Track context changes, compaction, and subtask boundaries that affect switching assumptions.
- Record decisions, usage availability, controls, and receipts in inspectable artifacts.
- Supply a Pi extension and Harbor evaluation path, while labeling what requires external runtime verification.

## 3. Original Contribution

The original contribution evidenced by the code is a coherent routing harness rather than a standalone chooser. It combines:

1. A common advisory engine contract, implemented by a deterministic engine and a model-backed engine with an injected caller.
2. A policy stage that remains authoritative regardless of which engine recommends a route.
3. Context-aware economics and policy handoff, including conservative treatment of unknown costs and estimates kept separate from reported usage.
4. A Pi virtual-model plugin, route controls, subtask-dispatch support, trace/receipt writing, and offline replay.
5. Harbor adapter and A/B/Best evaluation infrastructure with task-manifest and held-out safeguards.

These are implementation and design contributions supported by repository source and offline tests. This report does not assert that any individual technique is unprecedented, or that the harness improves success rate, cost, latency, or cache hit rate. Those claims need controlled task and provider evidence that is not present here.

## 4. Requirements and Engineering Methodology

The engineering approach separates five concerns: **recommendation**, **policy**, **context/economics**, **runtime application**, and **evidence collection**. Engine output is advisory. Policy consumes structured trusted fields such as touched paths and session signals, and independently determines whether a proposed model/effort may be used. Runtime integration resolves an approved physical model through Pi’s registry. Telemetry distinguishes a proposed or selected route from actual usage.

The repository reflects an offline-first development method:

1. Define shared engine inputs and validated recommendations in `src/engines/interface.mjs`.
2. Implement deterministic and injected model-backed recommendation engines.
3. Apply policy and cost/context logic in the coordinator before runtime selection.
4. Exercise component contracts with Node’s built-in test runner, mocks, synthetic policy/pricing, and fake dispatchers.
5. Record dated audits and gaps separately from implementation source; keep provider and benchmark claims conditional on external evidence.

Machine-readable policy, pricing, runtime, and evaluation settings are in `policy/` and `routed-harness-config.json`. The project uses offline implementation and verification with synthetic fixtures; it has not connected the interim scenario artifacts to Pi runtime fault injection.

## 5. System Architecture

The main source boundaries are `src/plugin/`, `src/routing/`, `src/engines/`, `src/policy/`, `src/context/`, `src/economics/`, `src/resilience/`, `src/telemetry/`, and `evaluation/`.

```mermaid
flowchart TD
  subgraph Pi[Pi runtime — integration behavior needs live verification]
    Events[Session events and virtual model request]
    Plugin[src/plugin/index.mjs]
    Registry[Pi ModelRegistry and model selection]
    Provider[Physical provider call]
    Events --> Plugin
    Plugin --> Registry
    Registry -. approved selection is intended to affect a later call .-> Provider
  end

  subgraph Core[Routing core — exercised offline]
    Signals[src/routing/signals.mjs + src/context/tracker.mjs]
    Coordinator[src/routing/router.mjs]
    Det[Deterministic engine]
    MB[Model-backed engine + injected decisionCaller]
    Policy[src/policy/enforcer.mjs]
    Economics[src/economics/estimator.mjs]
    Signals --> Coordinator
    Coordinator --> Det
    Coordinator --> MB
    Det --> Policy
    MB --> Policy
    Policy <--> Economics
  end

  Plugin --> Signals
  Coordinator --> Plugin
  Plugin --> Registry
  Coordinator --> Trace[JSONL telemetry and receipts]
  Provider -. returned usage when available .-> Trace
  Replay[evaluation/replay.mjs] --> Trace

  subgraph Eval[Evaluation infrastructure]
    Harbor[Harbor RoutedPiAgent]
    Runner[evaluation/runner.mjs — paired A/B/Best]
    Harbor --> Plugin
    Runner --> Harbor
  end
```

The diagram distinguishes the offline core from runtime claims. Source and mock tests cover contracts across boundaries; the dashed Pi/provider behavior is not established by those tests. The Harbor adapter and runner are implemented, but benchmark task execution and outcomes are not evidenced in the repository.

## 6. Routing and Decision-Making Implementation

`src/routing/router.mjs` exports `createRoutingCoordinator`. It validates run/task identity, the engine contract, policy, pricing catalog, and initial selection. On a decision, it creates a normalized `EngineInput`, calls the engine safely, validates the recommendation, evaluates it against policy and economics, updates coordinator state where permitted, and appends a routing decision record. It supports between-call routing and isolated subtask decisions. Actions include stay, model switch, effort change, denied switch, request-more-information, and pinned routing-disabled outcomes.

The deterministic implementation in `src/engines/deterministic-engine.mjs` uses structured scope and live-session signals. It can recommend escalation after stress signals and lower tiers for routine work; it intentionally ignores `untrustedTaskText` as authority for lowering a route. This engine is usable without a provider call.

`src/engines/model-backed-engine.mjs` validates a JSON/object response from an injected `decisionCaller`, applies a safe fallback for malformed output or caller errors, and returns the same recommendation shape. `src/engines/pi-decision-caller.mjs` contains an optional Pi-oriented helper, but it is not automatically connected by the plugin factory or Harbor adapter. `src/engine-adapters/model-backed-adapter.mjs` and `src/runtime/adapter.mjs` also expose a simulated local fallback; this is not a hosted model-backed decision call.

The identifier propagation behavior was verified through the deterministic CLI-to-adapter path. `tests/critical-integration.test.mjs` checks nested and top-level `runId`/`taskId`, with top-level values taking precedence. The recorded demonstration produced a routing-decision event followed by a usage event marked unavailable because the deterministic runtime makes no provider call. It demonstrates local decision execution and trace linkage only, not model execution, billing, or savings.

## 7. Policy Enforcement and Model Eligibility

`src/policy/loader.mjs` validates and loads policy configuration. `policy/policy.json` defines the allowed model pool, effort ordering, fallback, sensitive path floors, budget and latency thresholds, and step-up/step-down rules. `src/policy/enforcer.mjs` evaluates engine output independently. Among its checks are allowed model/effort, trusted touched-path floors, cost ceiling, latency target, routing disable and pinning, live-signal governance, and economic/context gates. Untrusted task text is explicitly not treated as policy authority.

The plugin’s `resolveAndVerifyPhysicalModel` path uses the Pi `ModelRegistry` to check the selected provider/model against registered physical models and relevant auth/reasoning capability before returning a model for Pi. Registry and auth outcomes are covered by mock integration tests, not by a verified production account. `src/resilience/model-eligibility.mjs` provides additional allowlist, tier, effort, and budget eligibility helpers.

The values in policy are operator-selected configuration. They are not empirically tuned task thresholds. Likewise, `policy/pricing-catalog.json` holds reference estimation inputs; it does not establish runtime availability, account discounts, or actual billing.

## 8. Context Tracking and Economics

`src/context/tracker.mjs` tracks model/provider context, call boundaries, compaction, content-block categories, thinking blocks, and fresh subtask context. It prepares between-call context and guards outgoing prefixes. These mechanisms help the router avoid assuming that context or cache state is unchanged after compaction or a switch. Actual Pi lifecycle behavior remains a runtime verification item.

`src/economics/estimator.mjs` validates the pricing catalog and estimates stay and switch costs from token forecasts, provider pricing, cache status/TTL, and horizon assumptions. It represents unknown pricing/cache facts explicitly and hands an economics context to policy through `toPolicyEconomicsContext`. Estimates are marked as estimates; provider-reported usage/cost is handled separately. Unknown cumulative or projected cost can fail closed rather than being treated as free.

Pricing and cache parameters in `policy/pricing-catalog.json` are versioned reference data. Actual cache hits, cache lifetime in a Pi request, token-accounting equivalence, account-specific rates, and invoice reconciliation have not been verified. Horizon calculations also rely on assumptions about later calls and cache warmth.

## 9. Resilience and Failure Handling

The codebase contains failure classification, eligibility, retry/backoff, and cooldown utilities in `src/resilience/` and `src/routing/provider-resilience.mjs`. The utilities distinguish, for example, non-retryable authorization failures from retryable rate-limit or temporary failures, and provide bounded retry/cooldown behavior. `tests/critical-integration.test.mjs` includes offline checks for classification, bounded retries, and cooldown behavior.

This code-level capability should not be read as a verified provider failover service. No provider outage, retry billing, or alternate-model dispatch was exercised against Pi or a provider. The presence of helpers does not establish that every Pi call path uses them; runtime failure semantics and integration remain to be verified. The plugin’s policy and model-resolution paths are intended to fail closed when a target is not approved or available, rather than silently choosing an unverified alternative.

## 10. Pi Plugin Integration

`src/plugin/index.mjs` exports `createRoutedHarnessExtension` and a default extension factory. It registers the virtual model `routed/auto`, connects routing to Pi extension events and commands, resolves approved physical models through Pi’s registry, and writes routing and usage telemetry. Runtime configuration is handled by `src/runtime/runtime-config.mjs` and `src/runtime/adapter.mjs`, using `routed-harness-config.json`, policy/pricing files, plugin options, and documented environment overrides.

The extension includes routing controls such as `/route`, routing enable/disable behavior, and subtask dispatch. `src/engines/pi-subtask-dispatcher.mjs` describes a fresh in-memory child session for an explicit subtask; tests use injected dispatchers. A real Pi child session and its provider response have not been verified. Optional Pi SDK module resolution is also not pinned by this repository’s `package.json`, which declares no npm dependencies.

Mock `ExtensionAPI` and `ModelRegistry` tests establish source-level integration contracts. They do not establish that a Pi 1.8.0 model change applies to the next actual LLM call, that an authenticated provider responds, or that live compaction/thinking-block behavior matches the adapter assumptions. Extension loading alone is not evidence of dispatch.

## 11. Telemetry, Traces, and Receipts

`src/telemetry/trace-writer.mjs` validates and appends JSONL routing decisions, actual-usage events, and control audit events. It includes schema validation and checks intended to prevent prohibited raw fields or secret-like content from being written. Decision and usage records are separate so an estimate or selected model cannot be mistaken for observed provider usage. `src/commands/receipt.mjs` produces end-of-task receipts with available decisions, estimates, and usage state.

`evaluation/replay.mjs` and `evaluation/replay-cli.mjs` re-evaluate recorded decisions against an alternative policy without calling an engine, Pi, or provider. Replay can establish the effect of a policy change on recorded inputs; it cannot establish task performance or actual savings. The existing diagnostic traces and receipts contain synthetic or unavailable usage and are not benchmark results. Preserve them as historical evidence.

## 12. Harbor Evaluation Integration

`evaluation/routed_pi_agent.py` defines `RoutedPiAgent`, a Harbor custom Pi agent that prepares the extension bundle and runtime options for pinned A/B or auto-routed Best configurations. `evaluation/runner.mjs` validates task manifests and reserved IDs, runs paired task/config combinations, retains job evidence, and aggregates available results, timings, traces, and receipts. `policy/evaluation-configs.json` describes the evaluation presets. `evaluation/heldout-audit.mjs` checks held-out readiness.

The previously recorded no-provider Harbor custom-agent trial completed without exceptions. It recorded zero routing decisions and zero provider calls/usage/cost; that is limited adapter-execution evidence and did not prove a routing event or coding task. No official Week 1 task or 20-task held-out benchmark run is present. The runner’s manifest/provenance checks validate supplied inputs, not organizer authenticity by themselves.

The Harbor adapter defaults to deterministic routing. Its model-backed option does not provide the required `decisionCaller`, so that mode cannot be treated as a functioning model-backed Harbor integration. Harbor, Python dependencies, the registered dataset, exact task provenance, and actual task outputs remain external prerequisites. No benchmark improvement or task success claim is made.

## 13. Testing and Verification Results

The full-suite command was run for this submission-preparation task on December 12, 2026: `npm.cmd test` completed with **90 passed, 0 failed, 0 skipped, 0 cancelled**, exit code 0, in **887.4904 ms**. This is an offline suite using local code, mock Pi interfaces, fake dispatchers, synthetic catalogs/policies, and temporary output locations; it is software test evidence, not provider or benchmark evidence.

Earlier dated reports record different historical suite sizes, including 75 and 79 tests, while other status material records 87. These were snapshots from earlier runs and should not be combined with or substituted for the latest recorded 90-test result. The documentation is not fully synchronized: reports and status files retain older totals, so cite the dated command output when making a test-count claim.

Relevant test files include:

- `tests/critical-integration.test.mjs` — runtime adapters, configuration, identifier propagation and precedence, resilience utilities, deterministic trace output.
- `tests/plugin-integration.test.mjs` — virtual model/plugin behavior, mock registry resolution, controls, and usage/dispatch contracts.
- `tests/routing-coordinator.test.mjs` — recommendation-to-policy coordinator behavior.
- `tests/policy-boundary.test.mjs` — policy rules, floors, and fail-closed cases.
- `tests/engine-swap.test.mjs` — interchangeable engine contract.
- `tests/economics-estimator.test.mjs` — synthetic stay/switch and pricing scenarios.
- `tests/context-integrity.test.mjs` — context, compaction, and subtask boundaries.
- `tests/commands-receipts.test.mjs` and `tests/trace-replay.test.mjs` — controls, receipts, telemetry, validation, and replay.
- `tests/evaluation-runner.test.mjs` and `tests/evaluation-audit.test.mjs` — manifest safeguards and evaluation/audit contracts.

Earlier repository records contain historical full-suite totals of 75, 79, and 87. These are prior snapshots and should not be combined with or substituted for the December 12, 2026 run recorded above.

## 14. Implemented vs Tested vs Runtime-Verified Capabilities

| Capability | Implemented in source/config | Offline test evidence | Runtime/evaluation evidence |
|---|---|---|---|
| Deterministic advisory routing | Yes | Yes; including recorded local demonstration | Demonstration is simulated; no model/provider call |
| Model-backed engine | Yes, requires injected `decisionCaller` | Caller/fallback contracts use fixtures | No configured live caller or hosted recommendation established |
| Independent policy and path floors | Yes | Mock/synthetic policy cases | No live Pi/provider floor trial |
| Cost and cache estimation | Yes; reference catalog | Synthetic prices and assumptions | No observed cache hit, actual cost, or invoice reconciliation |
| Pi virtual model/plugin | Yes | Mock Pi API and registry contracts | Real next-call cutover and provider execution unverified |
| Subtask dispatcher | Yes | Injected/fake dispatch path | Real Pi SDK dispatch unverified |
| Resilience helpers | Yes | Offline helper tests | Provider outage/failover behavior unverified |
| Telemetry and receipts | Yes | Writer, replay, command tests; diagnostic artifacts exist | No task-linked provider usage or benchmark receipt established |
| Harbor adapter and A/B/Best runner | Yes | Fake Harbor/runner contract tests | Limited no-provider custom-agent trial; no routing decision or task benchmark result |
| Official held-out evaluation | Infrastructure and safeguards only | Input validation tests | Not run; official IDs/provenance and outcomes absent |

“Implemented” means source/configuration exists. “Tested” means an offline test exercises it. “Runtime verified” requires evidence from the actual external runtime or service and is not inferred from the first two categories.

## 15. Limitations and Known Gaps

- No live provider response, provider authentication check, billed usage, or invoice reconciliation is established.
- The model-backed engine has no default caller. `createPiDecisionCaller` is optional and is not wired automatically into the plugin or Harbor adapter.
- The model-backed task wrapper may report a deterministic local fallback; that is simulation, not hosted decision inference.
- Pi’s next-call `setModel` effect, real subtask dispatch, compaction lifecycle, and reasoning-effort behavior need controlled runtime verification.
- Harbor evidence is limited to a no-provider trial with zero routing decisions. No official Week 1 task, A/B/Best run, or held-out run is evidenced.
- Reference prices and cache assumptions do not prove model registry availability, account rates, actual cache policy, or observed savings.
- Resilience utilities are not evidence of provider-level production failover or of billing-safe retries in the external runtime.
- Existing docs contain inconsistent historical test totals and some outdated runtime statements. Reports should be read with their dates and scope; the December 12 README’s 90-test result is the latest count used here.
- Git has no commit baseline; the existing staged, modified, and untracked evidence must remain preserved and separately reviewed before publication.

The key limits are summarized in this report; the code and tests cited above provide the implementation references.

## 16. Reproducibility and How to Run the Project

The package declares Node.js `>=22.19.0`, ESM mode, and no npm dependencies. On Windows PowerShell, run `npm.cmd test`; this invokes `node --test tests/*.test.mjs`. The deterministic demonstration is available through the exported `runDeterministicCommand` handler in `src/cli/deterministic-task.mjs`; it runs local routing/policy logic and writes a trace but does not execute the prompt as a coding task or contact a model provider.

To raise the evidence level, future verification should be performed in an isolated, version-pinned environment and recorded with commands, versions, hashes, logs, traces, and receipts:

1. Preserve this run’s output with the source snapshot; rerun the full suite after any implementation change.
2. Load the extension in the intended Pi version and verify an approved model selection affects the next call using a safe non-billable mechanism.
3. Verify physical model registry/auth behavior without exposing credentials; separately authorize any action that can incur charges.
4. Verify a real Pi subtask dispatch and usage mapping under controlled conditions.
5. Run a no-provider Harbor trial that demonstrates plugin loading and a persisted routing trace; distinguish this from a task run.
6. Only after task IDs, dataset version, freeze/reservation procedure, and provenance are authoritative, run paired A/B/Best tasks and report task outcomes, actual provider usage, uncertainty, failures, and replay evidence.

Do not derive benchmark or economic conclusions from mock tests, synthetic traces, reference prices, or an install-only/custom-agent trial.

## 17. Conclusion

The repository contains a substantial offline routing product: interchangeable advisory engines, independent policy checks, context/economics handling, Pi and Harbor integration code, telemetry/replay, and evaluation safeguards. The recorded 90-test run supports offline software behavior, and the deterministic trace demonstrates local execution with explicit unavailable usage. Those facts do not establish live provider execution or task-level improvement. The implementation report therefore treats runtime selection, real usage, Harbor task performance, and held-out results as open verification work.
