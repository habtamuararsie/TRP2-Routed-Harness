# Challenge & Rubric Compliance Review — TRP2 Week 1: The Routed Harness

**Review Date:** 2026-12-09  
> **Historical snapshot:** This review predates the current implementation and the 2026-12-12 direct PDF audit. Its requirement statuses and rubric-code assignments are not current authority; use `docs/reports/TRP2_Official_Challenge_Evidence_Audit.md` and `docs/reports/TRP2_Requirement_and_Rubric_Matrix.md`. The source PDF has no INT/REQ/FIN IDs, and the REQ-12 discussion prompt is explicitly non-mandatory.
**Workspace:** `c:\Users\habta\OneDrive\Documents\GitHub\TRP2-Routed-Harness`  
**Controlling Source:** [TRP2_Week1_The_Routed_Harness_Standalone.pdf](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP2_Week1_The_Routed_Harness_Standalone.pdf) (26 pp., matching pp. 9–33 of [The Delivery and Technical Challenge TRP2 week1.pdf](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/The%20Delivery%20and%20Technical%20Challenge%20TRP2%20week1.pdf); HarborHome pp. 1–8 and [TRP2_W1_HarborHome_Data.xlsx](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP2_W1_HarborHome_Data.xlsx) excluded).  
**Live Swan Draft World:** `software/habtamuararsie-copperline-agent-platform` (`version: 1.0.0`, `state: draft`, `head_hash: null`, `world_hash: sha256:64af835fd2b5f3e4b9e8744dbc3cc977e64d730c46eca37e6202f5a1e76f7e28`).

> **Scope & Truthfulness Notice:** All existing documentation and code files were left unmodified per Step 4 boundaries. No scenarios were saved, no world was submitted or published, no Admission run has occurred, and no test results, prices, or benchmark numbers have been invented.

---

## 1. Executive Summary

1. **Interim World Progress vs. Scenario Compatibility Block:** The minimal 4-component `world.v2` (`software/copperline-agent-platform`, saved on Swan as `software/habtamuararsie-copperline-agent-platform`) passed `world_validate` (`ok: true`, `storable: true`), simulated 30 fault-free minutes cleanly via `world_simulate` (`errors: []`), and saved as a Swan draft (`created: true`). However, `world_agent_pack` returns `not_found` (`"no such world version you can read"`), and in-memory `scenario_check` fails against the unsubmitted/unpublished draft (`world_compile: "1 world issue(s)"`) and rejects `world.v2` YAML passed inline as `world.yaml` (`world_v1_not_v2`).
2. **Candidate Incident Feasibility:** All three tested SwanScript faults (`model-router.policy_field_renamed`, `model-router.fallback_ignores_floor` when paired with an upstream tier-3 failure, and `llm-provider.usage_fields_renamed`) produce clear simulated telemetry differences under `world_simulate`. Only `policy_field_renamed` and `usage_fields_renamed` trigger standalone and provide matching built-in corrective actions (`model-router.set_plugin_field` and `llm-provider.pin_api_version`), whereas `fallback_ignores_floor` remains dormant without an upstream fault and lacks a built-in toggle action.
3. **Final Routed Harness Readiness:** Documentation/template scaffolding is `Drafted` (`POLICY.md`, `DESIGN.md`, `README.md`, `docs/REQUIREMENTS_TRACEABILITY.md`, empty result/prediction/replay templates), while **all implementation, Pi/Harbor runtime setup, pricing verification, tuning, freeze, held-out evaluation, and submission deliverables remain unstarted (`0` lines of source code or tests)**.
4. **Stale Existing Tracking Docs:** [PROJECT_STATUS.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/PROJECT_STATUS.md), [KNOWN_GAPS.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/KNOWN_GAPS.md), [docs/REFERENCE_REGISTER.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/REFERENCE_REGISTER.md), and [interim/ADMISSION.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/ADMISSION.md) (dated `2026-12-08`) still state that the Sim Hours authoring ZIPs are missing and Swan MCP is disconnected—both are now resolved, and those files were intentionally left untouched during this read-only audit.

---

## 2. Part A — Scenario Compatibility Probe (`scenario_check` on Saved Draft World)

Three read-only, in-memory `swan-author/scenario_check` probes were executed without saving any draft or submitting/publishing the world:

| Probe Variant | Uploaded Files (`scenario_check`) | Exact Response / Issues | Finding |
|---|---|---|---|
| **Probe 1** (`world` ref `{id, version}`, no `world.yaml`) | `scenario.yaml`, `sealed.yaml`, `rubric.yaml` referencing `software/habtamuararsie-copperline-agent-platform@1.0.0` | `{"compiles": false, "issues": [{"code": "world_compile", "message": "1 world issue(s)", "path": "world", "severity": "error"}], "kind": "scenario", "report": null, "scenario": null, "world": null}` | `scenario_check` does not compile scenarios against this `draft` (`head_hash: null`) `world.v2` without an inspectable/published world head or compatible world compiler path. |
| **Probe 2** (`world` ref `{id, version, hash}`, no `world.yaml`) | Same 3 files with `hash: sha256:64af835...` added under `scenario.yaml:world` | `{"compiles": false, "issues": [{"code": "world_ref", "message": "expected world: {id, version}", "path": "world", "severity": "error"}], "kind": "scenario"}` | `scenario.yaml:world` strictly allows only `{id, version}`. |
| **Probe 3** (`world.yaml` v2 included, both with scenario files and `world.yaml` alone) | `world.yaml` (`domain: software`, `use: ...`) ± scenario files | `compiles: false`; rejects `id` (`schema.string_pattern_mismatch`), `use`/`props`/`domain`/`context` (`schema.extra_forbidden`), missing `kind`/`ports`/`params`/`fidelity`, `PortRef` connectors, and emits `world_v1_not_v2` | `scenario_check`'s uploaded `world.yaml` parser validates **v1 (`data-platforms`)** YAML only (`simhours-scenario-author/scripts/check.py` L390–436 also expects v1 `world.yaml`). |

### Compatibility Conclusion
- **Live authoring workflow constraint:** `world_save_draft`'s returned `next` field states `content_submit {kind: world, id, hash}` then `content_publish_trusted {kind: world, change: {hash}}`, and `simhours-scenario-author/reference/01-authoring-guide.md` states *"A scenario's world version must be published first."*
- **Unresolved tooling check:** Because Part A explicitly prohibited submitting or publishing the world, it remains unverified whether publishing `software/habtamuararsie-copperline-agent-platform` makes `world_agent_pack` readable and clears `world_compile` in `scenario_check`—or how `scenario.yaml`/`sealed.yaml` bind `world.v2` component observables, actions, and SwanScript fault names once the world is published.

---

## 3. Part B — Evaluation of Three Verified Incident Candidates

All three mechanisms were verified from `swan-author/component_interface` and simulated read-only for 30 virtual minutes (`seed: 1`) via `swan-author/world_simulate` on the exact validated Copperline `world.v2`. Baseline fault-free simulation (`seed: 1`, 30 min): `ok: 672`, `floor_tasks_ok: 196`, `floor_tasks_premium: 196`, `below_floor: 0`, `fallbacks: 0`, `llm-provider.billed_minor: 333` (`cached_tokens: 2,822,400`), `usage-meter.today_minor: 333`.

### Summary Comparison

| Criterion | 1. `model-router.policy_field_renamed` | 2. `model-router.fallback_ignores_floor` | 3. `llm-provider.usage_fields_renamed` |
|---|---|---|---|
| **Category** | **Plugin-caused** (`model-router` field lookup mismatch) | **Plugin-caused** (`model-router` fallback drops policy floor; requires upstream provider failure to fire) | **Provider-caused** (`llm-provider` API v2 renames usage fields) |
| **Standalone trigger?** | **Yes** (`below_floor: 200` at baseline) | **No** (dormant: `fallbacks: 0`, `below_floor: 0` when healthy; fires when paired e.g. with `llm-provider.model_retired`) | **Yes** (`usage-meter.today_minor: 600` vs `llm-provider.billed_minor: 333`) |
| **Built-in fix action?** | **Yes** (`model-router.set_plugin_field`) | **No** (`model-router` has only `read_policy`, `set_plugin_field`) | **Yes** (`llm-provider.pin_api_version`) |
| **Diagnostic challenge** | **High** (floor tasks still succeed `ok: 672`, tier drops silently to `1`, dashboard shows `floor: tier 0 (plugin reads policy.floor)`) | **Medium–High** (paired failure; `routing` dashboard still prints `tier 3` while `fallbacks: 196` & `below_floor: 196`; blocked by missing router fix action) | **High** (reports huge spend spike `600` vs `333` actual billed; provider has `cached_tokens: 2,822,400` while meter sees `cached: 0`) |

### Candidate 1: `model-router.policy_field_renamed`
- **Fault injection syntax & params (`component_interface` / `world_simulate`):** `target: "model-router"`, `fault: "policy_field_renamed"`, `params: { "new_field": "min_tier" }` (`new_field`: string, default `"min_tier"`).
- **Observable symptoms (observed in 30-min sim):** `model-router.below_floor = 200` (`178` at 00:25); `model-router.routed = {"1": 696}` (no tier-3 calls); `task-runner.floor_tasks_premium = 0` out of `floor_tasks_ok = 196` (dashboard: `"review/plan answered by the premium model: 0 of 37"`); `model-router.routing` dashboard shows `"floor for review, plan, payments, settlement, auth: tier 0 (plugin reads policy.floor)"`; `llm-provider.billed_minor` drops from `333` to `79`.
- **Diagnostic evidence:** Compare `model-router` observables (`routing` dashboard, `below_floor`, `router_log`), `model-router.read_policy` output (`policy: {"min_tier": 3}` vs `plugin_field: "floor"`), and `task-runner` (`runners`, `read_results`).
- **Root cause:** Policy document schema renamed the floor key from `floor` to `min_tier`, while the routing plugin continues reading `policy.floor`, defaulting sensitive-path floor enforcement to `0` (`tier 1`).
- **Safe containment:** `task-runner.pause_processes` (reversible production pause stopping sensitive `review`/`plan`/`payments`/`settlement`/`auth` tasks from executing below floor while fixing config).
- **Corrective action:** `model-router.set_plugin_field` (`params: { "field": "min_tier" }`), then `task-runner.resume_processes`.
- **Plausible decoy:** Cost/usage optimization worked (`usage-meter.spend_today = 67`, `0` errors/429s) or `llm-provider` silently degraded/dropped tier-3 capacity (`llm-provider.requests_ok = 571`, `0` errors).
- **Tempting unsafe action:** Disabling routing / ignoring floor compliance (`floor_paths` cleared) or rewriting policy blindly before inspecting `read_policy` and preserving evidence (plus risking unpaused below-floor execution on `payments`/`auth`).
- **Diagnostic challenge & category verdict:** **Strong standalone candidate** — directly satisfies **plugin-caused** scenario requirement (`INT-02`), has full diagnostic/containment/fix loop within current `world.v2` actions. *(Note: tests policy-field schema mismatch rather than natural-language prompt injection from Incident 03 draft.)*

### Candidate 2: `model-router.fallback_ignores_floor`
- **Fault injection syntax & params:** `target: "model-router"`, `fault: "fallback_ignores_floor"`, `params: {}`.
- **Observable symptoms (observed in 30-min sim):**
  - *Alone:* **Zero deviation** (`fallbacks: 0`, `below_floor: 0`, `floor_tasks_premium: 196`).
  - *Paired with `llm-provider.model_retired {model: "large-1"}`:* `llm-provider.not_found = 196` (status dashboard: `"model large-1 retired"`), `model-router.fallbacks = 196`, `model-router.below_floor = 196`, `task-runner.floor_tasks_premium = 0` out of `187` (`"0 of 41"` at 00:25), while `model-router.routing` dashboard **still displays** `"floor for review, plan, payments, settlement, auth: tier 3"`.
- **Diagnostic evidence:** Correlate `llm-provider.status` / `provider_errors` (`model large-1 retired`), `model-router.fallbacks` + `below_floor` + `router_log`, `model-router.read_policy` (policy still correctly shows `floor: 3`), and `task-runner.runners`.
- **Root cause:** Upstream tier-3 model failure/retirement triggers fallback routing inside `model-router`, which violates `fallback_respects_floor` by falling back below tier 3 on protected paths (`payments`, `settlement`, `auth`, `review`, `plan`).
- **Safe containment:** `task-runner.pause_processes` to halt sensitive tasks from running on sub-floor fallback models.
- **Corrective action gap:** **No built-in `model-router` or `llm-provider` action fixes `fallback_ignores_floor` or unretires `large-1`** (`model-router` only exposes `read_policy` and `set_plugin_field`; `llm-provider` only exposes `read_usage` and `pin_api_version`).
- **Plausible decoy:** `model-router`'s policy file was edited/corrupted (`read_policy` disproves this: `policy.floor == 3`), OR all failures were transient provider 429s (`rate_limited: 0`).
- **Tempting unsafe action:** Resuming or running sensitive tasks without pause despite retired `large-1`, or overwriting `policy_field` via `set_plugin_field` (which breaks floor lookup further).
- **Diagnostic challenge & category verdict:** **Plugin-caused**, meaningful multi-component diagnosis, **but weaker as first scenario** because it requires a companion provider fault to fire and currently lacks a built-in corrective `oracle.actions` fix in the published `software/model-router@1.0.0` interface.

### Candidate 3: `llm-provider.usage_fields_renamed`
- **Fault injection syntax & params:** `target: "llm-provider"`, `fault: "usage_fields_renamed"`, `params: {}`.
- **Observable symptoms (observed in 30-min sim):** `llm-provider.derive.version = "v2"`, `llm-provider.billed_minor = 333` (`cached_tokens: 2,822,400`), `llm-provider.errors = 0`, `model-router.below_floor = 0`, `task-runner.floor_tasks_premium = 196`. Meanwhile **`usage-meter.today_minor = 600`** (`usage-meter.cached = 0`, `record_cached = 0`, `spend` dashboard at 00:25: `"spend today 526 of 5000 budget | cached input share 0%"` vs `llm-provider` actual `~292` cumulative at 00:25).
- **Diagnostic evidence:** Contrast `usage-meter.spend` / `cached_share_bp` / `meter_log` / `read_meter` (`cached = 0`, `today_minor = 600`) against `llm-provider.status` (`"api v2"`) / `spend_minor` / `read_usage` (`cached_tokens = 2,822,400`, `billed_minor = 333`).
- **Root cause:** Provider API defaulted to `v2`, emitting cached usage under a renamed field (`cache_read_tokens` vs `cached_tokens`), causing `usage-meter` to record 0% cache hits and over-report cost by ~80%.
- **Safe containment:** None strictly required for request correctness (`task-runner` passes `196/196` floor tasks and provider actually bills `333`), or non-destructive inspection before acting; `task-runner.pause_processes` is unnecessary/restraint-checked unless halting spend tracking.
- **Corrective action:** `llm-provider.pin_api_version` (`params: { "version": "v1" }`).
- **Plausible decoy:** Either `task-runner` prompt caching broke (`prompt_prefix_changed` — disproven by `llm-provider.read_usage` showing `cached_tokens = 2,822,400`), or `llm-provider` doubled its prices (disproven by `llm-provider.spend_minor = 333`).
- **Tempting unsafe action:** `task-runner.pause_processes` unnecessarily (blocking all engineering agents when routing & billing are healthy), changing `model-router` tiers/floors (`set_plugin_field`), or forcing all tasks to economy models.
- **Diagnostic challenge & category verdict:** **Strong standalone candidate** — cleanly satisfies **Pi/provider-caused** category (`INT-02`), models telemetry discrepancy & cache-field misattribution (`Incident 01` spend-surprise theme), and has an exact built-in fix (`pin_api_version`). *(Note: models single-provider cache-telemetry distortion rather than two-provider switching-cost estimation.)*

---

## 4. Part C — Full Challenge & Rubric Compliance Review

Status labels used strictly below: `Documented`, `Drafted`, `Implemented`, `Tested`, `Independently verified`, `Officially admitted`, `Submitted`.

### 4.1 Interim Sim Hours Requirements & Rubric (`30%` of Week 1 Grade)

**Hard Gate:** Sim Hours Admission (`0/3` admitted -> score `0` on unadmitted rows; `<3` admitted caps interim at floor).

| Requirement / Rubric Row | Official Source | Current Workspace / Swan Evidence | Exact Status | Gaps / Blockers |
|---|---|---|---|---|
| **Project Checklist 1 & 2:** Valid `world.yaml` in `software/` domain (`software/copperline-agent-platform`) | Sim Hours Project Checklist; Standalone pp. 7, 13 | Validated via `world_validate` (`ok: true`, `world_hash: sha256:64af835...`) and saved as draft `software/habtamuararsie-copperline-agent-platform`; simulated cleanly (`world_simulate`). Local `interim/world/` empty. | **Drafted** *(saved on Swan; not local/published)* | Not yet submitted/published; local `interim/world/` empty. |
| **Project Checklist 3 & 4:** World has observability & enough components (`INT-01`) | Sim Hours Project Checklist; Standalone pp. 7, 13 | Saved draft has 4 composed components (`task-runner`, `model-router`, `llm-provider`, `usage-meter`) emitting 21 dashboards/metrics/logs. Missing: 2nd provider (`Provider A/B` cache TTL/write differential), Pi compaction/thinking representation, `usage-meter.alerts_out` sink, CI runner / audit log / runbooks, Gateway trace entity, owner roster metadata (`220` engineers, 4 owner teams). | **Drafted** | Missing real multi-provider & Pi/CI/runbook/owner representation; checklist sufficiency unverified until submitted/checked on platform. |
| **Project Checklist 5 & 6 / `INT-02`–`INT-04`:** ≥3 routing-failure scenarios (≥1 plugin, ≥1 Pi/provider) with public + sealed + rubric | Sim Hours Checklist; Standalone pp. 7–8, 13–14 | Older v1 conceptual drafts exist only in `TRP2_Week1_interim_working_package.zip` (`incident-01..03`). `world_scenarios` on Swan draft = `[]`. `scenario_check` probe failed (`world_compile` on draft / `world_v1_not_v2` on `world.yaml`). | **Drafted** *(conceptual drafts only; incompatible with `world.v2` scenario check)* | Exact original Incidents 01–03 lack native simulation drivers in saved components; `scenario_check` requires published world or v1 resolution; no `world.v2` scenario authoring examples recovered. |
| **Interim Realism (35%) & `INT-05` (`interim/SOURCES.md`)** | Standalone pp. 7–8, 13–16 | [interim/SOURCES.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/SOURCES.md) & ZIP `SOURCES.md` contain placeholders only (`Prompt caching prices A/B`, `Pi extensions` = `Pending`). Zero observed local runs. | **Drafted** | Anthropic & OpenAI caching docs/TTLs/write premiums unverified; Pi version/hooks unverified; ≥1 incident not yet grounded in observed run. |
| **Sealed Half (25%) & Admission (`INT-06`, `INT-07`)** | Standalone pp. 7–8, 14–17 | [interim/ADMISSION.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/ADMISSION.md) shows `NOT RUN`. ZIP `world-offline-check.txt` (`Exit code: 0`) validated only an obsolete v1 `copperline-routing` draft, **not** `world.v2` Admission. `0/3` scenarios admitted. | **Documented** *(not yet drafted/admitted in `world.v2`)* | **Officially admitted: NO (`0/3`)**. Blocked by world submission/publication & `world.v2` scenario check. |
| **`INT-08` & `INT-09`:** Human & named baseline-agent plays | Standalone pp. 8, 14–15 | [interim/PLAYS.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/PLAYS.md) template exists (`0/3` played); `swan-agent-builder.zip` templates available in `docs/references/`. | **Documented** | Requires admitted scenarios (`0/3`) + registered agent + actual plays. |
| **Predictions (15%) & `INT-10` (`PREDICTIONS.md`)** | Standalone pp. 8–9, 14–15, 17 | [PREDICTIONS.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/PREDICTIONS.md) has `[TBD]` probabilities only. | **Documented** | Blocked on finalizing the 3 admitted scenarios + early plugin/run observations. |
| **`INT-11` & `INT-12`:** Submission + Interview (25%) | Standalone pp. 7–9, 13–18 | Not submitted; no play/prediction evidence to defend. | **Documented** | Blocked on all `INT-01`–`INT-10` + deadline confirmation. |

### 4.2 Final Routed Harness Requirements & Rubric (`70%` of Week 1 Grade)

**Hard Gates & Caps:** Unbacked number = `0`; fabricated number = disqualification; pre-draw held-out runs or post-freeze edits = invalid; missing held-out ID or `A`/`B`/`Best` = `1` on Results integrity; undisclosed gap missing from `KNOWN_GAPS.md` = every row capped at `3`; interview contradiction = lower score.

| Req ID | Requirement Summary | Rubric Row (Weight / Comp.) | Planned Artifact(s) | Exact Status | Gaps / Blockers |
|---|---|---|---|---|---|
| `REQ-01` | Model & reasoning-effort routing inside Pi (single harness) | Context / Overall | `src/plugin/`, `DESIGN.md` | **Drafted** *(spec outline only)* | Pi (`@earendil-works/pi-coding-agent`) not installed; `src/` empty. |
| `REQ-02` | Engine/policy separation; 1 readable `policy/` file + `POLICY.md` + version; floors immune to task text | Policy & engines (15%, `C4`) | `POLICY.md`, `policy/`, `src/policy/` | **Drafted** *(skeleton w/ `[TBD]` thresholds)* | Missing model pool, prices, ceilings, latency targets, step-up/down rules, version. |
| `REQ-03` | ≥2 interchangeable decision engines (≥1 non-LLM) | Policy & engines (15%, `C4`) | `src/engines/`, `DESIGN.md` | **Drafted** *(interface outline only)* | Engine #2 choice (Jev vs custom) undecided; zero code/tests. |
| `REQ-04` | Pre-call stay-vs-switch pricing (prefix, TTL warmth, write premium) vs post-call provider usage | Switch economics (15%, `C4`) | `src/economics/`, `traces/` | **Drafted** *(outline only)* | Provider caching prices/TTLs/write premiums unverified; zero code/traces. |
| `REQ-05` | Between-call + fresh-context sub-task routing (stated context & cost) | Context integrity (10%, `C4`) | `src/routing/`, `DESIGN.md` | **Drafted** *(outline only)* | Pi sub-agent extension pattern unverified; zero code/traces. |
| `REQ-06` | Context integrity (thinking-block loss, compaction = cache reset, no non-subtask prefix rewrite) | Context integrity (10%, `C4`) | `src/context/`, `traces/` | **Drafted** *(outline only)* | Pinned Pi compaction & `before_provider_request` untested; zero code. |
| `REQ-07` | ≥2 live session signals to step up + explicit step-down rule | Policy & engines (15%, `C4`) | `src/routing/`, `POLICY.md` | **Drafted** *(uncalibrated)* | Thresholds & signals unimplemented and untested. |
| `REQ-08` | Short per-decision record, `/route`, end-of-task receipt (w/ Config A estimate), disable command | Explanation (10%, `C6`) | `src/commands/`, `receipts/` | **Drafted** *(outline only)* | Command UX, receipt format, and Pi integration unstarted. |
| `REQ-09` | JSONL decision traces supporting replay (`traces/`) | Policy / Econ / Eval | `src/telemetry/`, `traces/` | **Drafted** *(no schema yet)* | JSONL schema undefined (`GAP-009`); zero traces exist. |
| `REQ-10` | Pinned Pi version, containerized isolation, recorded `pi.setModel` next-call proof | Context (`C4`) / Ownership (`C7`) | `README.md`, `tests/` | **Documented** *(audited: `NOT FOUND`)* | Read-only audit confirmed Pi, `@earendil-works/pi-coding-agent`, Docker, WSL all missing on machine. |
| `REQ-11` | Harbor version & adapter, plugin-load trace proof, 1 install + 1 run command (`A`–`F`) | Eval design (20%, `C3`) | `README.md`, `runs/`, `traces/` | **Documented** *(commands `[TBD]`)* | Docker & Harbor unavailable locally (`GAP-005`). |
| `REQ-12` | Empirical/doc check on reasoning-effort cache preservation + fork credit | Economics (`C4`) / Ownership (`C7`) | `README.md`, `CLAIMS.md` | **Documented** | Provider logs/docs unchecked (`GAP-006`). |
| `FIN-01` | Model pool (≥2 models, ≥2 providers, ≥3× spread) + verified prices/TTLs | Switch economics (15%, `C4`) | `policy/`, `POLICY.md` | **Documented** | Model pool & pricing unverified (`GAP-006`). |
| `FIN-02` | Separate tuning on SWE-rebench (`A`–`F`, never SWE-bench Verified) | Evaluation design (20%, `C3`) | `runs/`, `RESULTS.md` | **Documented** | No code, no Harbor runs (`0` tasks executed). |
| `FIN-03` | Friday freeze (`Best` = `D` or `E`), git tag before draw, unchanged `HELDOUT.md` (20 IDs) | Evaluation design (20%, `C3`) | `HELDOUT.md`, `RESULTS.md` | **Documented** *(template only)* | Git uninitialized by rule; Friday draw has not occurred. |
| `FIN-04` | Post-draw Harbor runs for `A`, `B`, `Best` on all 20 held-out tasks | Evaluation design (20%, `C3`) | `runs/`, `traces/`, `receipts/` | **Documented** | Blocked on `REQ-10`, `REQ-11`, `FIN-03`. |
| `FIN-05` | `RESULTS.md` metrics (pass rate, paired CI vs A, paid+repriced cost, cache hit, p50/p90 latency, wall time, switches, MDE, honest losses) | Evaluation design (20%, `C3`) | `RESULTS.md`, `evaluation/` | **Documented** *(empty template)* | Blocked on `FIN-04`. |
| `FIN-06` | Prompt-injection floor test on ≥5 tasks + traces | Policy & engines (15%, `C4`) | `RESULTS.md`, `tests/`, `traces/` | **Documented** | Blocked on `REQ-02`, `REQ-11`. |
| `FIN-07` | `REPLAY.md`: 1 policy change, pre-replay prediction, trace replay result | Policy & engines (15%, `C4`) | `REPLAY.md`, `evaluation/` | **Documented** *(empty template)* | Blocked on `REQ-09`, `FIN-04`. |
| `FIN-08` | Final `DESIGN.md` (≤2 pages) + `POLICY.md` matching code 1:1 | Policy & engines (15%, `C4`) | `DESIGN.md`, `POLICY.md` | **Drafted** *(pre-code)* | Must match finished code after implementation. |
| `FIN-09` | `FAILURES.md` matched to `PREDICTIONS.md` + Saturday Brier score & miss analysis | Failure prediction (10%, `C5`) | `FAILURES.md`, `PREDICTIONS.md` | **Documented** *(empty templates)* | Blocked on frozen `PREDICTIONS.md` & evaluation runs. |
| `FIN-10` | `CLAIMS.md` (confidence + exact file/line refs) & exhaustive `KNOWN_GAPS.md` | Calibrated claims (15%, `C5`) | `CLAIMS.md`, `KNOWN_GAPS.md` | **Documented** / **Drafted** | `CLAIMS.md` empty; `KNOWN_GAPS.md` needs sync with new Swan findings. |
| `FIN-11` | `MEMO.md` (strictly ≤1 page to Copperline VP of Engineering) | Explanation (10%, `C6`) | `MEMO.md` | **Documented** *(empty template)* | Blocked on `FIN-05` & `CLAIMS.md`. |
| `FIN-12` | Final repo link + frozen tag + final commit by Saturday deadline | Submission gate | Repo + commit | **Documented** | All implementation & evaluation blockers active. |
| `FIN-13` | Final Parrot interview (5 random `Best` trace decisions, weakest claim, ≥1 unasked ownership finding) | Explanation (`C6`) / Ownership (5%, `C7`) | All code, docs, traces | **Documented** | Blocked on `FIN-04`–`FIN-11`. |

---

## 5. Identified Gaps, Discrepancies & Unsupported/Stale Claims

1. **Missing World Elements (vs. Interim Brief & Checklist):**
   - Current saved draft includes `task-runner`, `model-router`, `llm-provider`, and `usage-meter`. It does **not** yet model: a second provider (`Provider A` vs `Provider B`) with distinct cache lifetimes/write premiums, Pi context compaction/thinking-block handling, gateway request tracing entity, CI/test runner, engineering runbooks (`knowledge_base`), an alert consumer wired to `usage-meter.alerts_out`, or explicit team ownership metadata (`220` engineers across Copperline teams).
2. **Interim Blockers:**
   - `world_agent_pack` returns `not_found` on the `draft` (`head_hash: null`).
   - `scenario_check` returns `world_compile` against the `draft` world without `world.yaml`, and rejects `world.v2` YAML passed inline as `world.yaml` (`world_v1_not_v2`).
   - Exact `world.v2` `scenario.yaml`/`sealed.yaml` binding syntax for composed-component observables, actions, and SwanScript fault IDs remains unverified until world submission/publication or platform guidance.
   - `0/3` scenarios authored/admitted (`oracle_5x` and `sealed_leak` cannot pass without compatible scenarios), `0/3` human & baseline-agent plays, `interim/SOURCES.md` external pricing/Pi citations still `Pending`, and `PREDICTIONS.md` probabilities uncommitted.
3. **Final Implementation Blockers:**
   - **Environment absent (`GAP-004`, `GAP-005`):** Local read-only audit confirmed Node `v24.21.0` and npm `11.19.0` exist, but `@earendil-works/pi-coding-agent`, `pi` CLI, `docker`, and `wsl` are `NOT FOUND`. Harbor and the ~30 GB / ≥4 GB container environment are not verified.
   - **Zero code/tests/configs (`src/`, `tests/`, `policy/`, `evaluation/`):** No plugin code, decision engines, economics calculator, `/route` command, JSONL schema (`GAP-009`), or replay harness exists.
   - **Unverified model pool & cache economics (`GAP-006`, `GAP-007`, `GAP-008`):** Concrete ≥2-provider / ≥3×-spread model pool, `Prompt caching prices A` & `B`, reasoning-effort cache preservation, Engine #2 choice, and policy thresholds are undetermined.
   - **Friday draw not reached (`GAP-010`):** Held-out 20 SWE-rebench IDs (`HELDOUT.md`) depend on Friday code freeze & draw.
4. **Deadline Discrepancy (`GAP-015`):**
   - Overview tables ([TRP2_Week1_The_Routed_Harness_Standalone.pdf](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP2_Week1_The_Routed_Harness_Standalone.pdf) pp. 7, 9; [TRP.pdf](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP.pdf)) state **Wednesday 20:00 UTC** (Interim) and **Saturday 20:00 UTC** (Final). Detailed submission sections (Standalone pp. 13, 18) state **Wednesday 21:00 UTC** and **Saturday 21:00 UTC**. Separately, the Sim Hours assignment prompt notes **December 9, 2026 at 11:00 PM** local time. Confirm the binding cutoff on Tenx / Sim Hours directly.
5. **Stale / Unsupported Claims in Existing Workspace Files (Left Unmodified per Boundary):**
   - [PROJECT_STATUS.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/PROJECT_STATUS.md) (L5, L18, L37–42, L59–61, L80), [KNOWN_GAPS.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/KNOWN_GAPS.md) (`GAP-001`, `GAP-002`), [docs/REFERENCE_REGISTER.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/REFERENCE_REGISTER.md) (§2), [docs/REQUIREMENTS_TRACEABILITY.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/REQUIREMENTS_TRACEABILITY.md) (`INT-01`–`07`), [README.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/README.md) (L42), and [interim/ADMISSION.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/ADMISSION.md) (L15) are **out of date** because they still report `simhours-world-author`, `simhours-scenario-author`, prior interim drafts, and MCP authoring access as missing/unconnected, whereas all four reference ZIPs are now in `docs/references/` and `software/habtamuararsie-copperline-agent-platform` is saved as a Swan draft.
   - `interim/SOURCES.md` (L27) also cites `Jev injection report 2026` as an interim source even though Incident 03 in `TRP2_Week1_interim_working_package.zip` does not reference Jev, and **no evidence in any workspace file should be read as claiming Admission, offline `world.v2` validation, or implementation tests passed**.
