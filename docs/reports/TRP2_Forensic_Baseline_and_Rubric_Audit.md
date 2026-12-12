# TRP2 Forensic Baseline and Rubric Audit

**Audit date:** 2026-12-12 (Africa/Addis_Ababa)  
**Scope:** The Routed Harness only. HarborHome is excluded.  
**Controlling source:** `docs/references/The Delivery and Technical Challenge TRP2 week1.pdf`, Routed Harness section, combined pages 9-33. The repository also contains the standalone Routed Harness PDF and the printable `TRP.pdf`. The reference files are locally present and `.gitignore` excludes `/docs/references/`.

> This is a historical baseline. Current page/rubric reconciliation is in `TRP2_Official_Challenge_Evidence_Audit.md`; current claims are in the populated `CLAIMS.md`. Local INT/REQ/FIN labels are trace IDs, not IDs printed in the source PDF.

## Executive finding

The local core is **IMPLEMENTED and TESTED offline**: the latest `node --test tests/*.test.mjs` run returned 75 passed, 0 failed, 0 skipped (448.5034 ms; see `TRP2_Test_Run_Evidence_20261212.md`). An earlier focused plugin integration run returned 13 passed, 0 failed (339.3385 ms). This does not establish physical-model dispatch, provider billing/cache behavior, Harbor execution, held-out evaluation, or Sim Hours play evidence. Submission is **NOT READY** because multiple mandatory evaluation, platform, and interim gates lack evidence. Git has no commits or tags; every project path is untracked on an unborn `main` branch.

Status labels are independent: DOCUMENTED, IMPLEMENTED, TESTED, RUNTIME VERIFIED, SUBMISSION VERIFIED, PARTIAL, BLOCKED, NOT STARTED. Passing a unit test does not imply runtime or submission verification.

## Baseline inspection

| Question | Finding and evidence | Status |
|---|---|---|
| What is the current test result? | Latest run on 2026-12-12: 75 tests, 75 pass, 0 fail, 0 skipped, 0 cancelled; 448.5034 ms. Tests are local Node tests with mocked Pi and synthetic provider/policy inputs. | TESTED |
| Are the two recent integration additions real behavior? | `tests/plugin-integration.test.mjs` test 8a emits mock `message_end` and `turn_end`, checks completed-call and clean-turn state. Test 8b checks `/route subtask` builds an isolated preview; it explicitly does not dispatch a provider call. | TESTED (mocked) |
| Does subtask mode dispatch? | No. `src/plugin/index.mjs` registers `/route subtask` as a preview. Core subtask context assembly and coordinator policy resolution exist, but the Pi extension does not launch a fresh sub-agent/provider request. | PARTIAL |
| Does message completion distinguish success/error/incomplete? | The current `message_end` handler treats `error` and `aborted` stop reasons and virtual-model fallback as failure; missing usage remains unavailable; successful response with usage records call completion and usage. See `src/plugin/index.mjs` around lines 949-1030 and integration cases 7 and 8a. All only tested with synthetic lifecycle messages. | IMPLEMENTED / TESTED |
| Does turn_end distinguish progress? | Current code uses explicit `noProgress`, `turnWithoutProgress`, or `stagnant` flags; otherwise classifies as clean. It is wired to Pi's `turn_end`. It cannot infer semantic progress from event output if those flags are absent. Mock event path tested. | IMPLEMENTED / PARTIAL |
| Are signals live-wired? | `tool_execution_end`, `turn_end`, `message_end`, and `session_compact` handlers exist in `src/plugin/index.mjs` (roughly lines 900-1008). No live Pi or Harbor event stream is recorded. | IMPLEMENTED / TESTED (mocked) |
| Two engines/common interface? | `src/engines/interface.mjs`, `deterministic-engine.mjs` (non-LLM), `model-backed-engine.mjs`; engine swap tests pass without changing policy code. The model-backed caller is injected, not an implemented hosted service. | IMPLEMENTED / TESTED |
| Can policy override engine advice/floors? | `src/policy/enforcer.mjs` applies policy after engine output. Tests cover hostile task text and sensitive `auth/`/`payments/` floors. | IMPLEMENTED / TESTED |
| Does a concrete config match POLICY.md? | `policy/` contains no policy JSON. `POLICY.md` still has TBD model pool, ceiling, latency, floor parameters and draft version. No 1:1 config/code audit is possible. | BLOCKED |
| Are stay/switch estimates complete? | `src/economics/estimator.mjs` models prefix size, cache TTL/warmth, read/write rates, uncached input/output and cache creation premiums; unknown inputs remain unknown. Synthetic tests cover expiry, compaction and premiums. No sourced catalog or live cache reconciliation exists. | IMPLEMENTED / TESTED; runtime BLOCKED |
| Are actual usage fields normalized? | Plugin maps Pi usage and preserves unavailable/null rather than substituting estimate. Synthetic integration tests cover usage and no-usage. Provider schema compatibility was not verified against real calls. | IMPLEMENTED / TESTED; runtime BLOCKED |
| Does compaction reset cache assumptions? | `session_compact` calls `recordCompaction`; context/economics unit tests verify reset. Real Pi compaction was not observed. | IMPLEMENTED / TESTED; runtime BLOCKED |
| Is the next-call model change tested? | No empirical HTTP/provider next-call switch test. Pi 1.8.0 extension loading and route registration are documented in old audit records, but current WSL invocation is denied by the environment. Mock `setModel` is not proof of provider cutover. | BLOCKED |
| Does Harbor load this extension? | `evaluation/routed_pi_agent.py` implements a wrapper. Prior reports document Harbor 0.28.0 and Pi 1.8.0 install-only container verification, not extension execution. No Harbor run trace exists under `runs/`. | PARTIAL |
| Are traces/receipts/replay complete? | `traces/` has two GAP-004 diagnostics, each with unavailable usage. Three receipts are present. There are no held-out task runs. `evaluation/replay.mjs` and tests exist; no final replay report is backed by task traces. | PARTIAL |
| Do pricing/held-out exit codes mean script defects? | Pricing audit reports `NOT_VERIFIED` for absent evidence; held-out audit reports `NOT_READY` for placeholders; their nonzero status is a readiness gate. Their code sets exit code 2 for those statuses; shell-observed exit status was 1 here, which needs an explicit cross-shell check before documenting exact status code. | PARTIAL |
| Is the held-out set official? | `HELDOUT.md` contains placeholders; audit found 0 task rows. No draw provenance or frozen tag exists. | NOT STARTED |
| What is the interim track's status for this final technical audit? | Interim human-level assessment is organizer-managed. Scenario packages and dated evidence records remain preserved, but this audit does not assess interim grading. | OUTSIDE ACTIVE FINAL TECHNICAL SCOPE |
| Does evidence matrix match? | It has some accurate test/source statements but stale counts, statuses and claims; it must be reconciled to current files. | PARTIAL |
| Are claims calibrated? | `CLAIMS.md` currently contains scoped claims CLM-01..12; some file/line locators still need greater precision and no held-out result claims are supported. | PARTIAL |

## Official requirement and rubric matrix

Requirement IDs and page mapping below follow `docs/REQUIREMENTS_TRACEABILITY.md`, which identifies itself as extracted from the controlling PDF. The combined PDF's separate HarborHome pages 1-8 are excluded.

| Official ID(s) | Requirement / criterion | Implementation evidence | Test evidence | Runtime evidence | Submission evidence / status | Missing for a 5 |
|---|---|---|---|---|---|---|
| INT-01..06 | Copperline world; at least 3 routing incidents; public/sealed halves; credible sources; authoring schema | Four scenario folders; `interim/SCENARIO_PACKAGES_REPORT.md`; recovery and original-evidence reports | Offline author checks described in historical report; not re-executed here | User-reported admission outcomes only; no local admission receipts | `interim/world/` absent; `SOURCES.md` stale; PARTIAL | Exported world, exact admission artifacts, complete source aliases/citations, package consistency |
| INT-07 | Admission gate on each scenario | Packages exist | Offline checks are not platform Admission | Report says 3 admitted, but no IDs/receipts | `ADMISSION.md` says NOT RUN and is stale; PARTIAL | Official admission receipts or portal export |
| INT-08..09 | Human and named baseline-agent play/debrief | None | None | None | `PLAYS.md` reports 0/3; NOT STARTED | Three real plays for each actor, named baseline/model, debrief scores |
| INT-10 | Pre-freeze distinct calibrated predictions | `PREDICTIONS.md` template | None | No tuning/held-out run basis | Blank probabilities and no freeze proof; NOT STARTED | Contemporaneous frozen forecast with provenance; do not backfill without program ruling |
| INT-11..12 | Interim submission and interview | Historical report claims a reported submission/score | No recorded interview transcript | No direct submission receipt | No Git commit; partial records only; BLOCKED | Platform submission timestamp/receipt and evidence-backed interview |
| REQ-01 | Model and effort routing inside Pi | Virtual model `routed/auto` in `src/plugin/index.mjs` | Plugin integration tests | No observed provider dispatch | Source present; PARTIAL | Real isolated Pi run and routed response |
| REQ-02 | Separate engine/policy; readable complete policy; floors | `src/policy/`, `POLICY.md` | Policy boundary/injection tests | No runtime model dispatch | No machine policy file; PARTIAL | Versioned concrete policy matching docs/code |
| REQ-03 | Two interchangeable engines, one no-LLM | `src/engines/` | `engine-swap.test.mjs` | Model-backed engine not called | IMPLEMENTED/TESTED | Runtime run for selected engine or clear offline limitation |
| REQ-04 | Pre-switch economics and actual usage reconciliation | `src/economics/estimator.mjs`, plugin, trace writer | Economics and usage tests | No actual provider usage | Synthetic traces only; PARTIAL | Verified model-specific catalog and provider usage comparison |
| REQ-05 | Between-call and written-spec fresh-context routing | Router/context builder; subtask command | Context/coordinator tests | No Pi sub-agent dispatch | Preview only; PARTIAL | Isolated subtask dispatch, trace, cost and context proof |
| REQ-06 | Context integrity, thinking blocks, compaction/reset, no request rewrite | `src/context/tracker.mjs`; virtual route | Context/plugin tests | No real Pi switch/compaction observation | DESIGN stale; PARTIAL | Container evidence for Pi behaviors and cache implications |
| REQ-07 | At least two meaningful live signals, explicit step up/down | `src/routing/signals.mjs`; plugin lifecycle handlers | Coordinator and plugin tests | Only mock Pi events | IMPLEMENTED/TESTED | Runtime trace showing signal origin and policy response |
| REQ-08 | `/route`, off/on, receipt fields and Config A estimate | `src/commands/`; plugin | `commands-receipts.test.mjs` | No captured real command session | Receipts are diagnostics, not graded receipts; PARTIAL | Harbor/Pi receipt reconciled against real calls |
| REQ-09 | JSONL decision inputs/output, policy, economics, usage/outcome | `src/telemetry/trace-writer.mjs` | Trace/replay tests | Diagnostic JSONL has unavailable usage | No Best decision/run-linked traces; PARTIAL | Per-decision records from actual Best held-out run and linked outcome |
| REQ-10 | Pin Pi and test mid-run next LLM call in isolated container | `src/plugin/index.mjs`; Pi 1.8.0 historical record | Mock model registry only | No current verified next-call API/provider trace | PARTIAL | Exact reproducible isolated container test/log |
| REQ-11 | Harbor version/adapter, plugin-load trace, install/run commands; conditional README credit for forked code | `evaluation/routed_pi_agent.py`; README | Wrapper/mock tests | Prior install-only Harbor 0.28.0, no plugin-load run; fork provenance not audited | PARTIAL | Real Harbor run trace showing extension loaded and task executed; source-credit audit if applicable |
| REQ-12 (advisory) | Discussion question about effort/cache behavior; not an additional formal requirement | Docs/source notes | Estimator tests only | No provider cache behavior observed | Advisory; not a mandatory gate | Provider docs/log evidence can inform design but is not a challenge gate |
| FIN-01..02 | Two providers/models, >=3x price spread; SWE-rebench tuning separated | Pricing audit script; no machine policy/pool | Audit tests | No provider calls or tuning | NOT STARTED | Accessible Pi model pool and reproducible, distinct tuning set |
| FIN-03..04 | Frozen Best before draw; official 20 IDs; A/B/Best on every task | `HELDOUT.md` template; no tag | Heldout audit blocks placeholders | None | NOT STARTED | Official task draw, prior frozen tag and all Harbor runs |
| FIN-05 | Pass, costs, cache, latency, wall clock, switches, CI, MDE | `RESULTS.md` template | Audit tests only | None | NOT STARTED | Recomputable task runs/traces and appropriate uncertainty analysis |
| FIN-06 | Five task injection evaluations | Policy tests are not benchmark runs | Unit tests cover floor behavior | None | PARTIAL | Five official evaluation tasks and traces |
| FIN-07 | Prediction then replay over actual traces | Replay implementation | Replay tests | No graded task traces | `REPLAY.md` template; PARTIAL | Dated pre-replay prediction and replay of actual run traces |
| FIN-08 | <=2-page design and 1:1 complete policy config | 26-line DESIGN, incomplete POLICY | Unit tests | None | PARTIAL | Accurate design and concrete policy/config alignment |
| FIN-09 | All failures and Brier score vs frozen predictions | Failure/template docs | None | No run failures captured | NOT STARTED | Frozen predictions, run failure corpus and score |
| FIN-10 | Calibrated claims and known gaps | Existing claims blank; known gaps stale | N/A | N/A | PARTIAL | File/line/run provenance and complete updated gap register |
| FIN-11 | One-page recommendation memo from evidence | Existing template | N/A | No task-result evidence | NOT STARTED | Evidence-based cost/pass/uncertainty, recommendation, controls |
| FIN-12..13 | Final submission and interview with 5 Best traces/ownership | No Git history | N/A | No Best traces | NOT STARTED | Approved freeze/commit/submission process; interview evidence |

## Rubric assessment (separate tracks)

Final rubric weights from the official page mapping: switch economics 15%; policy and engines 15%; context integrity 10%; results integrity 20%; failure prediction 10%; calibrated claims 15%; explanation 10%; ownership 5%.

| Final criterion | Evidence level today | Supportable band | What a 5 would require |
|---|---|---|---|
| Switch economics (15%) | Estimator logic/tested with synthetic prices; no verified pool/provider/cache reconciliation | 3 at most for implementation evidence; runtime gate absent | Correct source prices, TTL, every switch estimate, actual usage reconciliation and run evidence |
| Policy and engines (15%) | Two engines and independent floors tested; config incomplete | 3 at most | Concrete versioned policy, full thresholds and authentic routing evidence |
| Context integrity (10%) | Offline guard and compaction reset tests | 3 at most | Isolated Pi next-call/model/compaction evidence and actual subtask boundary |
| Results integrity (20%) | Evaluation tooling/templates only; no held-out IDs/runs | 1 | Official frozen draw, complete A/B/Best runs, exact usage and uncertainty |
| Failure prediction (10%) | Four scenario artifacts; predictions unfilled and play evidence absent | 1 | Frozen forecast, actual plays/runs, calibrated score and honest misses |
| Calibrated claims (15%) | Prior docs contain stale claims; new audit documents limits | 1 | Claim-by-claim file/line/run anchors, reconciled against outcomes |
| Explanation (10%) | Code/comments present; policy/design/status stale | 3 at most | Concise accurate docs and actual operator-facing run evidence |
| Ownership (5%) | Potential integration findings not reconciled to real run; no user contribution claim | 1 | One original evidence-backed finding beyond rubric with limitation |

The interim rubric is distinct from the final technical rubric. Interim human-level assessment is organizer-managed; this final technical audit does not assign or discuss an interim grade.

## PDF timing discrepancy and authority

The repository's PDF-derived requirement map records a final deadline discrepancy: overview/summary passages say Saturday **20:00 UTC**, while detailed final instructions say **21:00 UTC** (combined PDF p. 25; standalone p. 18). The official final deadline ruling remains unverified in this workspace.

## Highest-impact gaps in dependency order

1. Restore a working isolated runtime shell for Pi/Harbor verification (current WSL command returns access denied) and produce extension-load plus next-call evidence without credentials.
2. Verify provider-model identifiers, official prices/cache policies and Pi availability; then write the machine-readable policy and source catalog. No credential or API call is required for reference verification.
3. Capture actual Harbor extension-load trace using no credentials, and implement/verify real subtask dispatch only within explicitly configured, isolated execution.
4. Obtain official task draw/freeze procedure and run authorization/configs before attempting provider-backed tuning or held-out work; do not invent IDs or spend.
5. Recover official Sim Hours admission/submission/play records and program instructions; reconcile `ADMISSION.md`, `PLAYS.md`, `SOURCES.md`; preserve the original interim forecast state.
6. Update claims, design, memo, failures and result reports only as evidence allows; final submission remains blocked until the mandatory evidence above exists.
