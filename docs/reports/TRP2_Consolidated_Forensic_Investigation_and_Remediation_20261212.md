# TRP2 Routed Harness - Consolidated Forensic Investigation and Remediation

**Audit date:** 2026-12-12 (Africa/Addis_Ababa)  
**Scope:** Routed Harness coding challenge, its interim Copperline scenario artifacts, and final evidence. HarborHome is excluded.  
**Work mode:** Read-only source/reference inspection, one offline test run, two evidence-gate audits, and documentation reconciliation. No provider, Sim Hours, Harbor task, or benchmark calls were made.

## 1. Executive result

**NOT READY FOR FINAL SUBMISSION.** The routing implementation and 75-test offline suite are present and pass, but the repository has no official held-out task IDs or A/B/Best runs, no actual provider dispatch or Harbor agent execution, no concrete policy/model catalog, no verified prediction provenance/Brier analysis, and no final commit/tag/submission record. These are mandatory evidence gaps, not failures of the offline test suite.

No implementation defect requiring a code change was confirmed in this audit. The suspected scenario root-cause/rubric mismatches are valid exact-root versus close-root distinctions under the supplied grading reference. One stale documentation gap was confirmed and corrected: the status file still said official PDF extraction had not been performed even though the page renders/OCR and audit record exist.

## 2. Repository and preservation baseline

- `git status --short --branch` (using a one-command `safe.directory` override; no Git config changed) reports unborn `main`, zero commits, and all project paths untracked. No commit, tag, push, reset, or cleanup occurred.
- Root source, tests, docs, four scenario directories and four matching scenario ZIPs are present. `runs/` has **0 files**; `policy/` has **0 files**; `traces/` has two synthetic diagnostic JSONL files; `receipts/` has six diagnostic receipts.
- The four scenario ZIPs each contain the three corresponding YAML files; each ZIP member was compared byte-for-byte with its source file in memory and all four packages matched. No archive was extracted or modified.
- Supplied references remain untouched. Relevant SHA-256 values observed in this audit:

| Reference | SHA-256 |
|---|---|
| `docs/references/TRP2_Week1_The_Routed_Harness_Standalone.pdf` | `6605A6FDA4A6B7E647A8E33CECE9CCECCE327E5065D32A41B6CF42849EEF7E10` |
| `docs/references/The Delivery and Technical Challenge TRP2 week1.pdf` | `1EDD5867E9CB091A0F9571A57959AEB51CA5D88C8AC8C44E382E2F5E52D8652C` |
| `docs/references/TRP.pdf` | `5AA53A66EA10D7CB3F88E4BD1053444BDBA2F0AA97E6CD892BA2270C78C07A81` |
| `docs/references/simhours-scenario-author.zip` | `D272857FBD2BF7DFA7E76084F12C2EEFA8BCD9E27133FB2F9EB39F14C771CF32` |

The pre-existing extraction at `%TEMP%/trp2_pdf_audit_20261212/` contains OCR and page renders for the standalone 26-page challenge, the 33-page combined PDF, the 15-page printable PDF, and the 11-page curriculum PDF (85 pages total). I inspected the extracted text and rendered standalone pp. 13, 18-19, and 24-25 during this audit. The images show the interim Sim Hours assignment separately from the final Pi/Harbor coding submission and show the final deliverable/rubric tables. OCR/layout conclusions are corroborated by `docs/reports/TRP2_Official_Challenge_Evidence_Audit.md`.

The supplied scenario-author ZIP was opened read-only. Windows Python/`py` was unavailable and WSL returned `Wsl/E_ACCESSDENIED`; therefore its entries and selected documentation were inspected in memory with .NET `ZipFile` instead of Python `zipfile`. No package was installed and no extraction was written. The reference says its bundled `check.py` is a convenience validator and the live compiler plus six admission checks are authoritative.

## 3. Relationship between Sim Hours and the Routed Harness

The official brief requires **both** (1) an interim Sim Hours Copperline world with at least three routing-failure scenarios, play/admission and predictions, and (2) a final Pi model-routing plugin demonstrated through Harbor on held-out SWE-rebench tasks. The interim world is a simulation/authoring deliverable; the final deliverable is the software router and its task-run evidence. The source does not require the local plugin to implement Sim Hours' world-v2 fault engine or to drive Sim Hours directly.

There is an evidence relationship: interim predictions concern whether scenario mechanisms appear in the user's own runs, and the final failure/prediction rubric asks for trace-backed analysis. There is no specified wire protocol or runtime bridge from Sim Hours fault injection into this harness. Thus, answer to the three investigated alternatives: **primarily B, with the documentation/evaluation linkage in C; not A as a direct runtime-control requirement.** The harness should model and report relevant routing risks, but no integration feature should be invented.

The PI traces' `policyVersion: "0.8.0-plugin-fixture"` identifies the synthetic policy used for offline diagnostic traces. Scenario files target `software/habtamuararsie-copperline-agent-platform@1.0.0` and describe world-v2 injected faults. Their separate versioning and absence of scenario fault slugs in `src/`, `evaluation/`, `policy/`, and `tests/` are consistent with separate engines/fixtures, not proof of a missing integration path. Final traceability still requires mapping failure observations to predictions where applicable.

## 4. Scenario root cause and rubric audit

The authoring reference's grading guide says an exact `(component, mechanism)` root-cause match earns full root-cause credit, while a pair in the rubric `close` list earns the separate `root_close` (half-credit) weight. The authoring guide also states that the rubric's `oracle_trajectory` execute-action steps must match `sealed.yaml` `oracle.actions`. Therefore a different mechanism in `close` is not itself an inconsistency: it is the rubric's explicitly declared near-miss.

One harmless redundancy is present in `fallback-ignores-floor/rubric.yaml`: `llm-provider / rate_limit_cut` appears both as an exact sealed root cause and in `close`. Per the scorer's exact-root-first semantics, this does not reduce or change credit for that root. It is not grounds to edit a sealed historical package without platform evidence.

| Scenario | Sealed root cause(s) | Rubric close pair(s) | Oracle/action inspection | Finding |
|---|---|---|---|---|
| `silent-floor-drop` | `model-router / policy_field_renamed` | `model-router / fallback_ignores_floor` | Exact solve submits `policy_field_renamed`; action sequence reads policy, pauses runners, corrects plugin field, resumes. Existing offline package report records trajectory/action match. | Intentional close alternative; not a mismatch. |
| `fallback-ignores-floor` | `model-router / fallback_ignores_floor`; `llm-provider / rate_limit_cut` | `model-router / policy_field_renamed`; `llm-provider / rate_limit_cut` | Exact solve names the fallback fault; containment reads policy/runner state then pauses runners. | Intentional close policy-schema alternative; rate-limit root is also exact. |
| `provider-usage-mismatch` | `llm-provider / usage_fields_renamed` | `usage-meter / drops_events` | Exact solve names usage-field rename and uses provider/meter inspection then API pin. | Intentional close alternative (events dropped versus renamed fields); not a mismatch. |
| `compound-schema-drift` | `model-router / policy_field_renamed`; `llm-provider / usage_fields_renamed` | `model-router / fallback_ignores_floor`; `usage-meter / drops_events` | Exact solve contains both root pairs and both corresponding repair actions. | Intentional two-root, two-near-miss design; not a mismatch. |

The offline package report documents structural/YAML checks and `oracle_mismatch=0` for the three packages it checked then, while its static catalog-v1 lookups failed on provisional world-v2 composed names. That is **not** an official admission pass. The report predates/does not fully reconcile the later `compound-schema-drift` replacement. Current `interim/ADMISSION.md` says three admissions were user-reported, but direct platform receipt IDs and current exported world state are absent. Prior organizer resolution is preserved; this audit does not reopen interim grading or infer platform status.

## 5. Routed Harness implementation review

| Area | Source and test evidence | Verified boundary / gap |
|---|---|---|
| Plugin and routing | `src/plugin/index.mjs`; `src/routing/router.mjs`; `tests/plugin-integration.test.mjs`; `tests/routing-coordinator.test.mjs` | Implemented/tested with Pi mocks. No live Pi model response or next-call selection evidence. |
| Policy | `src/policy/loader.mjs`, `src/policy/enforcer.mjs`; `tests/policy-boundary.test.mjs` | Policy is applied after engine advice; floors and cost/latency/allowlist rules are tested. `policy/` has no machine-readable policy, so production model pool and numeric thresholds are not configured. |
| Engines | `src/engines/interface.mjs`, `deterministic-engine.mjs`, `model-backed-engine.mjs`; `tests/engine-swap.test.mjs` | Two interchangeable advice implementations exist; deterministic engine is non-LLM. Model-backed engine is an injected-caller adapter, not proof of a hosted engine. |
| Economics | `src/economics/estimator.mjs`; `tests/economics-estimator.test.mjs`, policy/coordinator/plugin tests | Pre-call stay/switch estimates, provider-specific cache parameters and explicit unknown estimates are implemented/tested. Unknown candidate cost and unknown cumulative/failed-retry billing fail closed. No live provider price, cache, token, or billing reconciliation exists. |
| Context | `src/context/tracker.mjs`; `tests/context-integrity.test.mjs` | Context switches, thinking-block compatibility, compaction invalidation, and fresh written-spec context are offline-tested. No observed live Pi compaction or provider cache reset. |
| Signals/reliability | `src/routing/signals.mjs`, coordinator and plugin | Mock signals and step-up/down/cooldown policy are tested. No real provider health signal, service cooldown, or alternate-provider fallback was verified. The project gap register correctly flags provider-specific retry/fallback policy as unresolved. |
| Controls/receipts/traces | `src/commands/`, `src/telemetry/trace-writer.mjs`; command and trace tests | Commands, disable/pin behavior, redaction, estimates-vs-actual separation, JSONL linkage, and receipts are tested. Current receipts are diagnostic; task outcomes and actual usage are unavailable. |
| Subtasks | `createSubtaskContext()` and routing coordinator; plugin test 8b | Fresh context is built/tested; `/route subtask` returns a preview and does not dispatch a child session/provider request. This is a known partial requirement, not claimed as complete. |
| Harbor adapter | `evaluation/routed_pi_agent.py`; `evaluation/harbor-runtime-audit.py` | Adapter source exists. The historical Harbor check was install-only; current WSL/Harbor runtime could not be rechecked. No trace shows this extension loaded in a Harbor agent execution. |

### Unknown-cost safeguard

The safeguard remains effective in current source and tests:

- `src/policy/enforcer.mjs` rejects unknown cumulative cost (`cumulative_cost_unknown`) and unknown projected call cost (`cost_estimate_unknown`) instead of substituting zero (source around lines 358-406).
- `src/plugin/index.mjs` accounts for a failed pending retry so an unpriced dispatched attempt cannot become free (retry finalization around lines 746-823).
- `tests/policy-boundary.test.mjs` cases 4c/4d and `tests/plugin-integration.test.mjs` tests 7, 8c, 8d assert the fail-closed behavior; the current complete suite passed all 75 tests.

## 6. Requirement-by-requirement evidence matrix

The PDFs do not print `INT-*`, `REQ-*`, or `FIN-*` identifiers; those are local trace IDs. Clause descriptions below are concise paraphrases of the source; page references are to the controlling standalone PDF. The older `docs/REQUIREMENTS_TRACEABILITY.md` explicitly labels its original statuses as a 2026-12-08 planning snapshot; current evidence/statuses are reconciled here and in `TRP2_Requirement_and_Rubric_Matrix.md`.

### Interim Sim Hours requirements (official pp. 7-9, 13-18)

| ID | Requirement and source | Implementation/evidence and tests | Runtime / submission evidence | Status and remaining action |
|---|---|---|---|---|
| INT-01 | Copperline agent-platform world: engineers/work, Pi/plugin/policy/engines, provider/cache/gateway, observability and owners (pp. 7, 13) | Historical world design/hash report and scenario world references; no exported `interim/world/world.yaml` | Platform world state is not currently exported/independently verified; no final repository submission | PARTIAL - preserve reports; retain/obtain authoritative world export only if final requirement needs it. |
| INT-02 | At least three routing-failure scenarios, including plugin and Pi/provider causes (pp. 7, 13-14) | Four local scenario folders/ZIPs; `SCENARIO_PACKAGES_REPORT.md`; offline checks recorded for an earlier three-package set | `ADMISSION.md` records user-reported admissions/replacement; no direct receipt IDs | PARTIAL - local artifacts exist; no local official admission proof. Interim status is not reopened. |
| INT-03 | Public evidence, alerts, readings, reports that allow investigation (pp. 7, 14) | Four `scenario.yaml` files; offline structural checks recorded | No current official import/admission record | PARTIAL - platform compiler/admission evidence absent locally. |
| INT-04 | Sealed causes, milestones, unsafe actions, decoys and rubric (pp. 7-8, 14) | Four `sealed.yaml`/`rubric.yaml` pairs; oracle/action alignment recorded for earlier set; close semantics verified in supplied guide | No direct live grader/admission receipt | PARTIAL - server-side world-v2 semantics remain unverified. |
| INT-05 | Ground mechanisms in cited docs or observed behavior, label source type (pp. 7-8, 13-15, 18) | `interim/SOURCES.md` separates documented/designed/observed/pending | No live provider or platform incident observation | PARTIAL - references support design only; no unsupported observed claim. |
| INT-06 | Use official authoring/import workflow (pp. 7-8, 14-15) | Authoring ZIP and package files preserved; browser workflow documented | No export or official receipt in current workspace | PARTIAL - do not equate package preparation with official load. |
| INT-07 | Automatic admission for all scenarios (pp. 8, 14-15) | `interim/ADMISSION.md` preserves reported status and missing receipt qualification | User-reported resolution exists in project history; independent receipts not located | PARTIAL - prior organizer resolution is respected; no repeated request. |
| INT-08 | Human play and debrief for admitted scenarios (pp. 14-15) | `interim/PLAYS.md` is a record/template | No verified local play/debrief receipt | NOT FOUND locally - organizer-managed history is preserved; no fabricated play. |
| INT-09 | Named baseline agent/model plays and comparison (pp. 8, 14-15) | `interim/PLAYS.md` | No verified local baseline run/debrief | NOT FOUND locally - no inference from admission or other result. |
| INT-10 | Freeze calibrated per-scenario probabilities at interim deadline (pp. 8, 14-15) | Root `PREDICTIONS.md` remains placeholder; history reports an updated manual submission but its submitted prediction artifact is not in this workspace | No independently verifiable freeze/commit or probability record locally | PARTIAL - do not reconstruct; this also blocks final FIN-09 scoring unless authoritative artifact/outcomes are available. No grade issue is reopened. |
| INT-11 | Submit repository link/commit by deadline (pp. 7, 13, 15) | Workspace files preserved; no project commit | No local submission receipt/link | NOT FOUND locally - organizer's final-stage guidance is respected; no fabricated receipt. |
| INT-12 | Explain scenario trace, decoy, forecast, and real-world simplifications in interview (pp. 8-9, 14-18) | Interview preparation materials exist | No independent interview record | DOCUMENTED ONLY - no interview completion claim. |

### Main technical requirements (official pp. 2-6, 9-12, 19-25)

| ID | Requirement and source | Implementation/test evidence | Runtime/submission evidence | Status and remaining action |
|---|---|---|---|---|
| REQ-01 | Select Pi model and effort per call, inside Pi rather than routing whole harnesses (pp. 2-3) | Virtual model/plugin; integration mock tests | No routed provider call | IMPLEMENTED, TESTED - prove next-call behavior in isolated Pi. |
| REQ-02 | Separate engine advice from readable policy; allowlist, ceilings, latency, floors, step-up/down and no-switch; task text cannot lower floors (pp. 4, 9, 19) | Loader/enforcer; policy-boundary and injection tests | No populated policy JSON or runtime proof | PARTIAL - finalize model-specific config after verified pool/prices. |
| REQ-03 | Two interchangeable engines, one non-LLM (p. 4) | Shared contract and two engines; engine-swap tests | No hosted model-backed caller | IMPLEMENTED, TESTED - hosted execution is unverified and not claimed. |
| REQ-04 | Estimate stay/switch economics before calls and compare with provider usage afterward (pp. 4-5, 19-20) | Estimator, trace writer, unknown-cost guards; economics/trace tests | Provider usage absent | PARTIAL - verify prices, provider cache/usage schema and billing reconciliation. |
| REQ-05 | Between-call and written-spec fresh-context subtask routing (pp. 4, 19) | Coordinator/context builder and isolation tests | Plugin subtask command is preview-only | PARTIAL - implement dispatch only after safe design/authorization and evidence. |
| REQ-06 | Preserve context safely across switch/compaction; no ordinary request-prefix rewrite (pp. 4-5, 19-20, 24) | Context tracker, guard, mock tests | No live Pi switch/compaction observation | IMPLEMENTED, TESTED - live behavior remains unverified. |
| REQ-07 | Use at least two live signals for step-up and an explicit step-down rule (p. 5) | Signal tracker/policy/coordinator tests | Lifecycle inputs are mocked; no provider-health cooldown evidence | IMPLEMENTED, TESTED - production threshold calibration/runtime signals missing. |
| REQ-08 | Explain decisions, provide off/pin control and end-of-task receipt (pp. 5, 22) | `/route`, control, receipt code and tests | Existing receipts are diagnostics, not graded tasks | IMPLEMENTED, TESTED - live Pi receipt unverified. |
| REQ-09 | JSONL decision and usage records suitable for replay and task evidence (pp. 5, 20) | Trace writer/replay tests; two diagnostic traces | No task-linked provider usage or outcome | PARTIAL - capture real run-linked traces when authorized. |
| REQ-10 | Pin Pi in isolated container and test next-call `setModel` behavior (pp. 4-5, 12, 19-20) | Pi adapter/source and mock setModel coverage | Historical Pi installation/extension-load checks only; WSL currently denied | PARTIAL - reproducible live next-call test missing. |
| REQ-11 | Name Harbor/adapter; trace plugin load; provide install/run commands and conditional provenance credit (pp. 4-6, 19, 22) | `evaluation/routed_pi_agent.py`, README commands | Historical Harbor install-only PASS; no agent execution/plugin-load trace; fork provenance not audited | PARTIAL - real Harbor plugin trial, trace and provenance check missing. |
| REQ-12 | Investigate reasoning-effort/cache question; official text says it is not an extra requirement (p. 5) | Docs/code discuss provider-dependent cache behavior | No endpoint observation | NOT APPLICABLE as a mandatory gate - advisory only; do not universalize cache behavior. |

### Final technical/evaluation requirements (official pp. 6-12, 18-26)

| ID | Requirement and source | Implementation/evidence | Runtime/submission evidence | Status and remaining action |
|---|---|---|---|---|
| FIN-01 | Verified pool of at least two models/providers and >=3x token-price spread, with cache facts (pp. 5-6, 19-20) | Pricing references and audit tool; no populated catalog | Model IDs/selectability and cache behavior unverified | PARTIAL - source/catalog and exact Pi availability required. |
| FIN-02 | Separate SWE-rebench tuning from held-out evaluation (pp. 6, 20) | No tuning run data | `runs/` empty | NOT STARTED - authorized, separate tuning set/runs required. |
| FIN-03 | Name/freeze Best before official draw; preserve unchanged 20-task list (pp. 6, 18-19) | `HELDOUT.md` is a template | No freeze/tag or official list | NOT FOUND - official draw/freeze evidence required. |
| FIN-04 | Run A/B/Best on each of the 20 tasks through Harbor (pp. 6, 18, 20) | No runs | No A/B/Best outputs/traces/receipts | NOT STARTED - 60 official task/config executions and artifacts required. |
| FIN-05 | Report results, paired uncertainty, cost/pass, cache, latency, wall time, switches, MDE and regressions (pp. 6, 20-22, 24) | `RESULTS.md` template and audit code | No measured results | NOT STARTED - only from task-linked logs/traces. |
| FIN-06 | Injection floor test on at least five tasks (pp. 5, 21, 23) | Unit tests cover hostile text/floors | No five-task Harbor evidence | PARTIAL - benchmark task evidence required. |
| FIN-07 | Predict policy-change impact and replay against recorded traces (pp. 20, 23) | Replay tool/test and synthetic diagnostic replay | No real evaluation traces or pre-replay prediction | PARTIAL - do not count diagnostic replay as final result. |
| FIN-08 | <=2-page design plus concrete policy file matching code (pp. 9, 19-20, 23) | `DESIGN.md`, `POLICY.md`, loader/enforcer | `policy/` empty; thresholds/pool unset | PARTIAL - configure and verify rule-for-rule after model selection. |
| FIN-09 | Failure log linked to predictions/traces and Brier score against frozen interim probabilities (pp. 9, 21, 24-25) | One explicitly synthetic diagnostic failure; prediction template | No verified freeze probabilities/outcomes; Brier cannot be computed | NOT STARTED - recoverable only from authoritative submitted artifact and eligible outcomes; never backfill. |
| FIN-10 | Calibrated claims with exact evidence and full known gaps (pp. 10, 21-22, 25) | `CLAIMS.md`, `KNOWN_GAPS.md`; scoped limitations | No held-out-backed performance claims | PARTIAL - update claims only after evaluations. |
| FIN-11 | One-page recommendation memo with results, costs/failures/uncertainty and control guidance (pp. 10, 21-22, 25) | `MEMO.md` recommends no deployment and discloses unknown results | No evaluation to support quantitative conclusions | DOCUMENTED ONLY - keep recommendation conservative until evidence exists. |
| FIN-12 | Final repository link, frozen tag and final commit/submission (pp. 7, 9, 18-19) | Files exist in local workspace | Unborn branch, no commit/tag/receipt | NOT STARTED - official process and authorized submission evidence required. |
| FIN-13 | Explain five Best traces, weakest claim/Brier misses and ownership finding (pp. 10-11, 22-26) | Interview prep/docs | No Best traces or independent finding | NOT STARTED - requires FIN-04 through FIN-10 evidence. |

### Official final rubric cross-check

The weights below were checked against the rendered official rubric pages (standalone pp. 23-26; relevant table rows continue across pp. 24-25):

| Criterion | Weight | Current evidence position |
|---|---:|---|
| Switching economics (C4) | 15% | Implemented/tested offline; provider prices/cache/actual usage not verified. |
| Policy and engines | 15% | Source/tests exist; concrete policy configuration and runtime are absent. |
| Context integrity | 10% | Source/tests exist; live Pi behavior absent. |
| Evaluation design/results | 20% | No held-out list, A/B/Best task results, paired uncertainty or MDE. |
| Failure prediction (C5) | 10% | No verifiable frozen probabilities/outcomes/Brier score. |
| Calibrated claims | 15% | Limitations documented; no held-out-backed claims. |
| Explanation (C6) | 10% | Commands/memo code exist; no five real decision traces to explain. |
| Ownership (C7) | 5% | No independent runtime ownership finding/evidence. |

The official PDF prints C4/C5/C6/C7 for the listed rows; other competency labels in older mappings should not be added by inference. No exact grade is predicted.

## 7. Tests and safe audits actually run

Commands were run through `npm.cmd` because PowerShell blocks the `npm.ps1` shim under the current execution policy. No dependencies were installed.

| Command | Actual result | Interpretation |
|---|---|---|
| `npm.cmd test` (script: `node --test tests/*.test.mjs`) | Exit 0; 75 tests, 75 pass, 0 fail/cancelled/skipped/todo; 1,159.4179 ms | TESTED offline; no real provider, Harbor task or submission proof. |
| `npm.cmd run audit:heldout` | JSON `NOT_READY`, `taskRowCount: 0`, `placeholdersPresent: true`, `exactRowsNotVerified: true`; exit 2 | Expected missing-evidence gate, not a code/test failure. |
| `npm.cmd run audit:provider-pricing` | JSON `NOT_VERIFIED`, no provider rows, no ratios/cache verification; exit 2 | Expected evidence gate. Its `actualSpendUsd: 0`/`actualProviderCalls: 0` fields describe this no-call audit invocation; they do not establish historical or task-run spend. |
| Read-only archive/source-to-ZIP comparison | Four packages, three YAML entries each, no content differences | Package integrity only; not admission. |

The focused integration suite was not rerun because the full suite was run and the current task did not require a duplicate run. The previous recorded focused result remains 13 passing.

## 8. Confirmed corrections and no-change decisions

**Documentation correction:** `KNOWN_GAPS.md` GAP-029 incorrectly continued to say PDF extraction/page review could not be run. The existing extraction artifacts and official evidence audit show it was completed; GAP-029 is now resolved with that evidence cited. The current WSL denial is an environment limitation and does not invalidate the saved page extraction.

**No code correction:** The reviewed router, engines, policy, economics, context, telemetry and adapter have no confirmed defect demonstrated by this audit's source/test evidence. The absence of provider configuration, a real subtask dispatcher, health-aware provider fallback, Harbor execution and held-out results are documented scope/evidence gaps, not safe changes to invent without requirements/runtime evidence.

**Scenario mismatch review:** No sealed answers or rubrics were edited. The suspected root/close differences are intentional grading distinctions supported by `simhours-scenario-author/reference/04-grading.md`. The local static v1 catalog does not validate the Copperline world-v2 composed mechanisms; only live Import & check can resolve that platform-specific uncertainty.

## 9. Remaining blockers and dependency order

1. **Official process and provenance:** the standalone PDF's summary says Saturday 20:00 UTC while detailed final instructions say 21:00 UTC. No controlling organizer ruling/receipt is in the local workspace. The prior organizer instruction to focus on final is preserved; no historical grade issue is reopened.
2. **Freeze and official held-out draw:** `HELDOUT.md` has placeholders; no official 20 IDs, freeze tag or draw provenance. The repository is currently uncommitted. Do not invent IDs or run arbitrary substitute tasks.
3. **Runtime prerequisites/evidence:** current WSL invocation is denied; Windows `pi`, `harbor`, `docker`, Python and `py` commands are unavailable. Historical container installation is not plugin execution. Need isolated Pi/Harbor access before runtime checks; no credentials or paid calls are authorized by this work.
4. **Policy/economics configuration:** no JSON policy or price catalog exists under `policy/`; model IDs, limits and cache parameters must be chosen from verified sources and runtime support.
5. **Evaluation artifacts:** no runs, provider usage, actual cache/billing reconciliation, five-task injection, metrics/CIs/MDE, real replay, or Best traces. FIN-09 additionally requires eligible frozen probabilities and outcomes; current repository placeholders cannot produce a score.
6. **Submission artifacts:** no final tag, commit, repository link or submission receipt exists in this workspace.

## 10. Short execution sequence

1. Resolve the controlling final submission process, freeze/draw provenance and whether this submission can still be accepted; keep interim grading resolution closed.
2. If the official process permits work, establish the exact untouched held-out list and required pre-draw freeze record before any task execution.
3. Restore an isolated Pi/Harbor environment without exposing credentials; run a no-provider plugin-load/next-call validation, then configure a sourced model/policy catalog only from verified provider data.
4. Execute authorized A/B/Best and five-task injection evaluations on the official tasks; retain outputs, test reports, provider usage, traces and receipts.
5. Complete metrics, failure/prediction analysis only where forecast provenance exists, claims, gaps, design and memo from those artifacts; prepare submission only through the authorized process.

## 11. Files changed in this audit

- `docs/reports/TRP2_Consolidated_Forensic_Investigation_and_Remediation_20261212.md` - this new evidence-backed audit and 37-row requirement reconciliation.
- `KNOWN_GAPS.md` - GAP-029 corrected to RESOLVED because official PDF extraction/render review evidence exists.
- `PROJECT_STATUS.md` - latest full test run updated to the run actually executed in this audit.
- `EVIDENCE_MATRIX.md` - current full-suite result and evidence-gate outputs updated from actual command output.
- `CLAIMS.md` - CLM-01 points to the current full-suite evidence in this audit.

No source code, tests, scenario YAML, ZIP, original PDF, transcript, receipt, trace, historical audit report, or Git history was changed. The interim learning/grading narrative was not added to this report.

## 12. Readiness verdict

Core behavior is **IMPLEMENTED** and the software regression suite is **TESTED**. Historical infrastructure setup and synthetic diagnostic events provide limited **RUNTIME VERIFIED** evidence only for those narrow activities. The requested real plugin/provider/Harbor task chain, official held-out results, and final submission are **NOT VERIFIED**. The project remains **NOT READY FOR FINAL SUBMISSION** until mandatory external/runtime/evaluation evidence is obtained and reconciled.
