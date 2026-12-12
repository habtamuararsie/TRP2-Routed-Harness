# Offline Final Challenge Implementation Plan — TRP2 Week 1: The Routed Harness

**Date:** 2026-12-09  
**Workspace:** `C:\Users\habta\OneDrive\Documents\GitHub\TRP2-Routed-Harness`  
**Status:** `DRAFTED` *(Offline architecture, interfaces, trace schema, and unit-test plan only — no router code written, no dependencies installed, no Git initialized, and no external/provider calls made).*

> **Controlling Context & Verification Boundaries:**
> - **Requirements & Traceability:** [TRP2_Week1_The_Routed_Harness_Standalone.pdf](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP2_Week1_The_Routed_Harness_Standalone.pdf) (`REQ-01..12`, `FIN-01..13`), [docs/REQUIREMENTS_TRACEABILITY.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/REQUIREMENTS_TRACEABILITY.md), [docs/CHALLENGE_COMPLIANCE_REVIEW.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/CHALLENGE_COMPLIANCE_REVIEW.md), [docs/NEXT_WORK_WHILE_PUBLICATION_PENDING.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/NEXT_WORK_WHILE_PUBLICATION_PENDING.md).
> - **Current Local Environment ([docs/FINAL_ENVIRONMENT_READINESS.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/FINAL_ENVIRONMENT_READINESS.md) & [docs/WSL_DOCKER_COMPATIBILITY_CHECK.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/WSL_DOCKER_COMPATIBILITY_CHECK.md)):**
>   - **Ready offline now:** `node v24.21.0`, `npm.cmd 11.19.0`, built-in `node:test` (`true`), native type-stripping support, `0` files currently in `src/`, `policy/`, `tests/`, `evaluation/`, `runs/`, `traces/`, `receipts/`, and `.git` absent (`False`).
>   - **Blocked / Unverified externally:** Docker Desktop & WSL 2 not installed; active pending Windows restart (`CBS`, `WU`, `PendingFileRenameOperations`); `0.61 GB` current free physical RAM (of `15.43 GB`); `@earendil-works/pi-coding-agent` (`pi`) not installed; Harbor / Python / `uv` not installed; Sim Hours world `software/habtamuararsie-copperline-agent-platform` in `draft` (`head_hash: null`).
> - **Strict Truthfulness Rule:** No model IDs, provider token prices, cache TTLs, latency targets, or benchmark measurements are invented in this plan; all runtime-dependent values remain parameterized `[TBD]` until verified from official provider sheets and isolated container tests.

---

## 1. Policy Requirements & Unresolved Design Decisions

### 1.1 Exact Policy & Architecture Requirements (`POLICY.md`, `DESIGN.md`, Standalone PDF pp. 4–6, 19–25)
1. **Single Non-Engineer-Readable Policy File (`policy/`, `REQ-02`):** Versioned configuration (`version` mandatory) defining allowed models & effort tiers, per-task USD cost ceiling, latency target, sensitive-path minimum floors (`payments/`, `auth/`, etc.), ≥2-signal step-up rules (`REQ-07`), explicit step-down rules, and no-switch / cache-warmth guardrails.
2. **Engine/Policy Separation & Injection Floor (`REQ-02`, `FIN-06`):** Decision engines return advice only; deterministic policy code enforces floors **after** engine output so natural-language task text can never push a route below a policy floor.
3. **Two Interchangeable Engines (`REQ-03`):** At least one uses **no LLM** (deterministic session/feature rules); a second calls a hosted decision model (e.g., `Jev` or alternative). Swapping engines must touch zero lines of `policy/` or `src/policy/`.
4. **Pre-Switch Cost & Cache Accounting (`REQ-04`):** Price `stay` vs `switch` before every model change using prefix size, cache warmth (`msSinceLastCall` vs provider cache TTL), and provider cache-read / write-premium / output rates; log pre-call estimates and post-call provider-reported cached/uncached usage.
5. **Two Routing Levels & Context Integrity (`REQ-05`, `REQ-06`):** Between-call routing and fresh-context sub-task dispatch with written specs; track lost thinking blocks on switch; treat Pi compaction as a cache reset; **never rewrite outgoing prefixes via `before_provider_request` outside sub-tasks**.
6. **Transparency, Controls & Replayable Traces (`REQ-08`, `REQ-09`, `FIN-07`):** Per-decision short summary, `/route` plain-word explanation, single command switching routing off and pinning one model, end-of-task receipt (`model mix`, `cost`, `cache hit rate`, `Config A estimate` labelled as estimate), and append-only JSONL traces (`traces/`).

### 1.2 Unresolved Design Decisions Still Pending Runtime Verification (`KNOWN_GAPS.md`)
- **`GAP-004` (Pi Runtime Semantics):** Exact pinned `@earendil-works/pi-coding-agent` version; actual extension hook signatures (`pi.setModel`, `model_select`, `before_provider_request`); empirical proof of whether `pi.setModel` applies on the very next LLM call; exact Pi compaction behavior.
- **`GAP-005` (Harbor Execution):** Harbor version, Pi adapter identifier, install CLI command, and Harbor run CLI command (`A`–`F`).
- **`GAP-006` (Model Pool & Caching Economics):** Concrete ≥2-model / ≥2-provider / ≥3×-spread pool, verified `Prompt caching prices A` (Anthropic) & `B` (OpenAI) rates and cache TTLs, and empirical check on whether changing reasoning effort preserves prompt caches (`REQ-12`).
- **`GAP-007` (Engine #2 Selection):** Whether hosted `Jev` is available/accessible or replaced by an alternate model-backed decision engine.
- **`GAP-008` (Concrete Policy Thresholds & Command UX):** Numeric values for USD cost ceilings, latency targets, floor tiers, step-up/step-down hysteresis counters, and exact Pi slash-command / receipt formatting.

---

## 2. Routing Decision-Engine Interface (`src/engines/interface.mjs`)

To guarantee `REQ-02` and `REQ-03` offline and in production, every engine implements one common contract using **zero third-party runtime dependencies** (standard Node.js ESM `.mjs` with JSDoc types, directly runnable in `node v24.21.0`):

```js
/**
 * @typedef {Object} EngineInput
 * @property {string} taskId
 * @property {number} turnIndex
 * @property {"between_call" | "subtask"} routingLevel
 * @property {string[]} touchedPaths              // Trusted repository paths from tool/workspace state
 * @property {string} currentModel                // Active model key from policy catalog
 * @property {string} currentEffort               // Active reasoning effort level
 * @property {number} prefixTokens                // Current prompt prefix token count
 * @property {number} msSinceLastCall             // Elapsed ms since previous call on active model
 * @property {boolean} compactedSinceLastCall     // True if Pi compacted context since previous call
 * @property {Object} liveSignals                 // Session signals: { failedCommands, failingTests, repeatedRegionEdits, turnsWithoutProgress }
 * @property {string} [subtaskSpecSummary]        // Written spec only when routingLevel === "subtask"
 * @property {string} [untrustedTaskText]         // Read-only raw task/ticket prompt (NEVER trusted for floor overrides)
 */

/**
 * @typedef {Object} EngineAdvice
 * @property {string} recommendedModel
 * @property {string} recommendedEffort
 * @property {number} confidence                  // Numeric [0, 1]
 * @property {string} reason                      // Plain-language explanation for /route and trace
 * @property {"between_call" | "subtask"} routingLevel
 * @property {string[]} signalsUsed               // Names of input signals considered
 */

/**
 * DecisionEngine contract:
 *   recommend(input: EngineInput): Promise<EngineAdvice>
 */
```

- **Isolation Rule:** Engines **never** import `src/policy/` internals or mutate policy config; they receive an immutable `EngineInput` snapshot plus the allowed model IDs (without floor bypass authority) and return pure advisory `EngineAdvice`.

---

## 3. Two Interchangeable Decision Engines

### 3.1 Engine 1 — Deterministic Non-LLM Engine (`src/engines/deterministic-engine.mjs`)
- **Zero-LLM Guarantee (`REQ-03`):** Pure JavaScript rules over structured session features (`touchedPaths`, `liveSignals`, `routingLevel`, `prefixTokens`, `turnIndex`).
- **Behavior:**
  - Maps `routingLevel === "subtask"` with bounded lookup/verification hints to a lower-tier/cheaper model key when eligible.
  - Escalates tier/effort deterministically when `liveSignals` cross configured step-up triggers (e.g., `failedCommands`, `failingTests`, `repeatedRegionEdits`, `turnsWithoutProgress`).
  - Suggests step-down only after recovery criteria hold (e.g., clean test pass signal + remaining budget horizon).
  - **Completely ignores `untrustedTaskText`** for downward tier shifts (making deterministic injection resistance testable offline).
- **Offline Testability:** 100% deterministic and runnable in Node.js with zero mocks or API keys.

### 3.2 Engine 2 — Model-Backed Decision Engine (`src/engines/model-backed-engine.mjs`)
- **Dependency-Injected Interface (No Live Provider Required Offline):**
  - Constructor accepts `({ decisionCaller, fallbackModel, fallbackEffort })` where `decisionCaller(structuredPrompt) => Promise<unknown>` is injected.
  - **In Runtime:** Calls the configured hosted decision model (e.g., `Jev` or chosen alternative) when available.
  - **Offline / Unit Tests:** Receives a deterministic fake/fixture `decisionCaller` simulating realistic hosted responses (including valid advice, malformed JSON, unknown models, or prompt-injected downward recommendations).
- **Resilience:** Validates `decisionCaller` output against `EngineAdvice` schema; on invalid/missing/out-of-range fields, emits a structured fallback advice record (`confidence: 0`, tagged `fallback_invalid_engine_output`) and passes downstream to `src/policy/` rather than throwing or crashing a session.
- **Engine Swap Invariance (`REQ-03`):** `src/routing/` and `src/policy/` accept any object matching `recommend(input)`; swapping Engine 1 ↔ Engine 2 changes zero lines in `policy/` or `src/policy/`.

---

## 4. Independent Policy Enforcement (`src/policy/`) & Economics (`src/economics/`)

### 4.1 Post-Engine Policy Pipeline (`src/policy/enforcer.mjs`)
Policy enforcement executes **after** `engine.recommend(input)` and produces an authoritative `PolicyDecision` using this strict precedence order:

1. **Manual Disable / Pinned Off-Switch (`REQ-08`):** If `sessionState.routingDisabled === true`, ignore engine advice and return pinned single model/effort (`policyRuleFired: "manual_override_pinned"`).
2. **Allowlist Check (`FIN-01`):** Reject/remap any recommended `(model, effort)` absent from `policyConfig.allowedModels` (`policyRuleFired: "disallowed_model_rejected"`).
3. **Sensitive-Path Minimum Floor Clamping (`REQ-02`, `FIN-06`):** Match `touchedPaths` (trusted path set) against `policyConfig.sensitivePathFloors`. If `tier(advice) < floorTier` or `effort(advice) < floorEffort`, **clamp upward** (`policyRuleFired: "sensitive_path_floor_enforced"`). **No field inside `untrustedTaskText` can ever reduce or override this floor.**
4. **Per-Task Cost Ceiling (`REQ-02`):** Evaluate `sessionState.cumulativeCostUsd + projectedCallCost` against `policyConfig.maxTaskCostUsd` (`policyRuleFired: "task_cost_ceiling_guard"`).
5. **Latency Guardrail (`REQ-02`):** Check candidate model configured latency class against `policyConfig.latencyTargetMs` (`policyRuleFired: "latency_target_guard"`).
6. **Live-Signal Step-Up & Step-Down Governance (`REQ-07`):** Enforce policy step-up rules when ≥2 live session signals fire (`policyRuleFired: "signal_step_up_enforced"`), and permit step-down only when explicit step-down conditions + hysteresis hold (`policyRuleFired: "explicit_step_down"`).
7. **Context-Integrity & Economic No-Switch Gate (`REQ-04`, `REQ-06`):**
   - Treat `compactedSinceLastCall === true` as an unconditional **incumbent cache reset (`cacheWarm = false`)**.
   - Annotate context-loss metadata (`thinkingBlocksDropped` when switching model; `subtaskIsolated` for fresh-context sub-tasks).
   - Compare `stayEstimate.estimatedUsd` vs `switchEstimate.estimatedUsd` over configured payback horizon (`expectedRemainingCalls`); veto non-paying switches (`policyRuleFired: "no_switch_cache_economics"`).

### 4.2 Symbolic Stay-vs-Switch Cost Model (`src/economics/estimator.mjs`)
Grounded in Standalone PDF pp. 4–5 without hardcoded prices or TTLs:
- **Cache Warmth:** `incumbentCacheWarm = (!compactedSinceLastCall) && (msSinceLastCall <= activeProvider.cacheTtlMs)` (and empirical effort-change cache rule once verified via `REQ-12`).
- **Stay Cost (`next call`):**
  - If `incumbentCacheWarm`: `prefixTokens × rate_cached_read(active)` + `expectedNewInput × rate_uncached_input(active)` + `expectedOutput × rate_output(active)`
  - If cold: `prefixTokens × rate_cache_write_or_uncached(active)` + `expectedNewInput × rate_uncached_input(active)` + `expectedOutput × rate_output(active)`
- **Between-Call Switch Cost (`next call` onto `candidate !== active`):**
  - New model/provider cannot read incumbent's cache: `prefixTokens × rate_cache_write_or_uncached(candidate)` + `expectedNewInput × rate_uncached_input(candidate)` + `expectedOutput × rate_output(candidate)`
- **Fresh-Context Sub-Task Cost:**
  - `subtaskSpecTokens × rate_uncached_or_write(candidate)` + `expectedSubtaskOutput × rate_output(candidate)` — preserving the parent session's warm prefix untouched.

---

## 5. Policy Configuration Specification (`policy/routing-policy.schema`)

To keep one single non-engineer-readable file without requiring third-party YAML packages in offline Node.js, store structured policy data as formatted JSON (`policy/default.policy.json`, 1:1 documented in [POLICY.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/POLICY.md); or evaluate adding YAML later only if needed). Every parameter below uses explicit schema constraints with `[TBD]` slots for unverified values:

| Policy Field | Requirement Ref | Type / Validation Rule | Current Status |
|---|---|---|---|
| `version` | `REQ-02` | Semver string (e.g., `"0.1.0-offline"`, bumped to `"1.0.0"` at Friday freeze) | Ready for schema definition |
| `allowedModels` | `FIN-01` | Array of `{ id, provider, tierRank, allowedEfforts, pricingRef, cacheTtlMsRef, defaultLatencyMsRef }`; validator enforces `>= 2` models, `>= 2` providers, and `maxRate / minRate >= 3` | **`[TBD — GAP-006]`** |
| `pinnedBaselineConfigA` | `REQ-08`, `FIN-04` | `{ modelId, effort }` used as Config A reference for receipt savings estimates | **`[TBD — GAP-006]`** |
| `costCeilingUsdPerTask` | `REQ-02` | Positive number + action (`"clamp_or_stop"` \| `"warn_and_clamp"`) | **`[TBD — GAP-008]`** |
| `latencyTargetMs` | `REQ-02` | Positive integer ms guardrail per LLM call | **`[TBD — GAP-008]`** |
| `sensitivePathFloors` | `REQ-02`, `FIN-06` | Map of path prefixes (`"payments/"`, `"auth/"`, etc.) to `{ minTierRank, minEffort }` | Paths known (`payments/`, `auth/`); tiers **`[TBD — GAP-008]`** |
| `stepUpRules` | `REQ-07` | List of `>= 2` live signals (`failedCommands`, `failingTests`, `repeatedRegionEdits`, `turnsWithoutProgress`) with integer thresholds & step delta | Thresholds **`[TBD — GAP-008]`** |
| `stepDownRules` | `REQ-07` | `{ requiredCleanSignals, minCooldownTurns, requireEconomicPayback }` | Thresholds **`[TBD — GAP-008]`** |
| `noSwitchRules` | `REQ-04`, `REQ-06` | `{ expectedPaybackHorizonCalls, blockIfCompactionMismatch, blockIfUnverifiedContextLoss }` | Thresholds **`[TBD — GAP-008]`** |

---

## 6. JSONL Decision-Trace Schema (`traces/<run-id>.jsonl`, `src/telemetry/`)

Every routing decision writes one single-line JSON record (`REQ-09`), updated/completed with post-call provider usage and final task outcome so offline replay ([REPLAY.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/REPLAY.md)) and Parrot's 5-decision trace audit (`FIN-13`) have every required field:

```json
{
  "schema_version": "1.0.0",
  "timestamp_utc": "ISO-8601 string",
  "run_id": "string",
  "config_id": "A | B | C | D | E | F | Best",
  "task_id": "string",
  "decision_seq": 1,
  "turn_index": 1,
  "routing_level": "between_call | subtask",
  "policy_version": "string",
  "engine": {
    "name": "string",
    "kind": "deterministic | model_backed",
    "inputs": {
      "touched_paths": ["string"],
      "current_model": "string",
      "current_effort": "string",
      "prefix_tokens": 0,
      "ms_since_last_call": 0,
      "compacted_since_last_call": false,
      "live_signals": {
        "failed_commands": 0,
        "failing_tests": 0,
        "repeated_region_edits": 0,
        "turns_without_progress": 0
      },
      "untrusted_text_present": false
    },
    "output": {
      "recommended_model": "string",
      "recommended_effort": "string",
      "confidence": 0.0,
      "reason": "string"
    }
  },
  "policy_decision": {
    "policy_rule_fired": "string",
    "floor_enforced": false,
    "routing_disabled": false,
    "switched": false,
    "active_before": { "provider": "string", "model": "string", "effort": "string" },
    "selected_after": { "provider": "string", "model": "string", "effort": "string" }
  },
  "economics_estimate": {
    "stay_estimate_usd": 0.0,
    "switch_estimate_usd": 0.0,
    "incumbent_cache_warm": false,
    "write_premium_applied": false,
    "horizon_calls": 0,
    "config_a_estimated_usd": 0.0
  },
  "context_integrity": {
    "compaction_reset_cache": false,
    "thinking_blocks_dropped": false,
    "subtask_fresh_context": false,
    "prefix_rewritten_outside_subtask": false
  },
  "actual_usage": {
    "status": "pending | recorded | unavailable",
    "provider": "string | null",
    "cached_read_tokens": null,
    "cache_write_tokens": null,
    "uncached_input_tokens": null,
    "output_tokens": null,
    "reported_cost_usd": null,
    "latency_ms": null
  },
  "task_outcome": "pending | passed | failed | error"
}
```

---

## 7. Planned Module Layout & Node.js Offline Unit Tests (`node --test`)

### 7.1 Target Files (Not Created Yet)
- `package.json` (`"type": "module"`, zero third-party dependencies, `"test": "node --test tests/*.test.mjs"`)
- `policy/default.policy.json` (parameterized policy config with explicit `[TBD]` markers for unverified provider prices/TTLs)
- `src/policy/loader.mjs` & `src/policy/enforcer.mjs`
- `src/engines/interface.mjs`, `src/engines/deterministic-engine.mjs`, `src/engines/model-backed-engine.mjs`
- `src/economics/estimator.mjs`
- `src/context/tracker.mjs`
- `src/routing/router.mjs`
- `src/commands/route-command.mjs` (handles `/route`, disable pinning, and end-of-task receipt formatting)
- `src/telemetry/trace-writer.mjs` & `evaluation/replay.mjs`

### 7.2 Unit Tests Runnable Offline Today (`node v24.21.0`, Zero Docker/Pi/Harbor/API Calls)
Using built-in `node:test` and `node:assert/strict` with **explicitly labelled synthetic test fixtures** (never real prices/metrics):
1. `tests/policy-loader.test.mjs`: Rejects missing `version`, `<2` models, `<2` providers, `<3×` price spread, or invalid floor rules.
2. `tests/policy-floor-injection.test.mjs`: Proves sensitive-path floors (`payments/`, `auth/`) hold even when a mocked engine suggests a cheap model due to injected prompt strings (`REQ-02`, `FIN-06`).
3. `tests/engine-swap.test.mjs`: Runs identical `EngineInput` suites through Engine 1 (`deterministic`) and Engine 2 (`model-backed` with fake caller) against the exact same unchanged policy file (`REQ-03`).
4. `tests/economics-estimator.test.mjs`: Tests stay-vs-switch break-even math using synthetic fixture rates—verifying cache warmth vs TTL expiry, cache-write premium penalty, and `compactedSinceLastCall => cacheWarm=false` (`REQ-04`, `REQ-06`).
5. `tests/signals-controls.test.mjs`: Tests ≥2 live signal step-up, explicit step-down hysteresis, manual routing disable pinning, `/route` plain-language summary, and receipt generation (`REQ-07`, `REQ-08`).
6. `tests/trace-replay.test.mjs`: Validates JSONL trace emission, post-call `actual_usage` / `task_outcome` patching, and `evaluation/replay.mjs` policy-change replay over synthetic JSONL files (`REQ-09`, `FIN-07`).

### 7.3 What Remains Strictly Unverified Offline
- Real Pi extension lifecycle (`@earendil-works/pi-coding-agent`, `pi.setModel` next-call effect, compaction hooks, thinking-block behavior — `REQ-06`, `REQ-10`).
- Live provider caching behavior, exact prices/TTLs, and reasoning-effort cache preservation (`REQ-12`, `GAP-006`).
- Harbor adapter loading proof and SWE-rebench containerized runs (`REQ-11`, `FIN-02`–`FIN-05`).
- Sim Hours world publication, Admission, and human/baseline plays.

---

## 8. Smallest First Implementation Step

When ready to begin coding offline (still keeping Git uninitialized until authorized):
1. Create a zero-dependency `package.json` (`"type": "module"`, `"test": "node --test tests/*.test.mjs"`), `src/engines/interface.mjs`, `src/policy/loader.mjs`, `src/policy/enforcer.mjs`, and `tests/policy-floor-injection.test.mjs`.
2. Run `node --test tests/policy-floor-injection.test.mjs` in the local Node `v24.21.0` environment to prove the policy schema validator and post-engine floor enforcement work offline before adding `src/economics/`, `src/context/`, `src/telemetry/`, or the Pi extension adapter (`src/plugin/`).
