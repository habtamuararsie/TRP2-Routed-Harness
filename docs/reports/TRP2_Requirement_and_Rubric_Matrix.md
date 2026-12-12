# TRP2 Requirement and Rubric Matrix

**As of:** 2026-12-12. Routed Harness scope only; controlling source `TRP2_Week1_The_Routed_Harness_Standalone.pdf`, pp. 2-26; corresponding combined PDF pp. 9-33. `INT`/`REQ`/`FIN` IDs are local trace IDs assigned to split/grouped clauses; the official PDF itself does not print these IDs. The mapping has now been checked against page-rendered OCR and visual review of table-heavy pages; OCR text and page renders were kept in the system temp audit folder. See `TRP2_Official_Challenge_Evidence_Audit.md` for page mapping, limitations and detailed reconciliation. The source PDFs remain protected in `docs/references/`.

Legend: **D** documented, **I** implemented, **T** tested offline, **R** runtime verified, **S** submission verified. A status is not implied by a later status. **R/S are not established merely by D/I/T.**

## Interim requirements (INT-01 to INT-12)

These rows are retained for official challenge traceability only. Interim human-level assessment is organizer-managed and is not an active final technical remediation track; no interim grading result or follow-up request is included here.

| ID | Official expectation | Current evidence | D/I/T/R/S status | Missing evidence |
|---|---|---|---|---|
| INT-01 | Copperline software world with engineers, Pi/plugin/policy/engines/providers/cache/gateway/CI/dashboard/traces/owners | Scenario package report and historical world validation/hash report; no exported `interim/world/` file | D partial; R partial | Exported world and current direct platform state |
| INT-02 | >=3 failures; one plugin and one Pi/provider cause | `silent-floor-drop`, `provider-usage-mismatch`, `compound-schema-drift` package artifacts | D/I partial; R reported | Admission receipts and exact platform IDs |
| INT-03 | Public halves with symptoms, alerts, traces | Scenario YAMLs in packages/folders | D/I partial; R reported | Reconcile final package set and official admissions |
| INT-04 | Sealed root cause, ordered milestones, unsafe moves, plausible decoy | `sealed.yaml` plus rubric YAMLs | D/I partial; offline artifact checks in history | Official admission record and baseline temptation evidence |
| INT-05 | Credible source for every mechanism with source labels | `interim/SOURCES.md` separates documented, designed, observed and pending sources; Jev report remains pending | D partial | Inspect the cited Jev report; retain clear distinction between documentation and observed behavior |
| INT-06 | Official authoring workflow / import into `interim/world/` | ZIPs and historical manual upload reports | D partial; R reported | Exported uploaded world and platform receipts |
| INT-07 | Official Sim Hours admission for each scenario | Historical scenario packages and dated evidence reports are preserved; this final technical matrix does not assess interim grading | Outside active final technical assessment | No interim grading claim is made here |
| INT-08 | Human plays and debrief score | Historical play artifacts remain preserved | Organizer-managed | Not an active final technical action |
| INT-09 | Named baseline agent/model plays and scores | Historical play artifacts remain preserved | Organizer-managed | Not an active final technical action |
| INT-10 | Non-uniform calibrated probabilities frozen at interim deadline | `PREDICTIONS.md` remains a placeholder; no local freeze commit | Historical record only | Not an active final technical action |
| INT-11 | Interim repository/commit submission by deadline | Historical interim files are preserved; Git has no interim commit in this workspace | Historical record only | Not an active final technical action |
| INT-12 | Parrot interview readiness/evidence | Human-level assessment is organizer-managed | Organizer-managed | Not assessed in this final technical matrix |

**Interim rubric (separate):** Realism 35%, sealed half 25%, predictions 15%, interview 25%. Interim human-level assessment is organizer-managed and outside this final technical matrix; no interim grade or performance claim is made here.

## Main technical requirements (REQ-01 to REQ-12)

| ID | Official expectation | Implementation/test evidence | Runtime/submission evidence | Status and missing for top band |
|---|---|---|---|---|
| REQ-01 | Pi model/effort routing | `src/plugin/index.mjs`, virtual model and policy route; mock plugin tests | No real routed provider call | I/T; isolated Pi next-call evidence |
| REQ-02 | Policy/engine separation, readable complete rules, sensitive floors | `src/policy/`; boundary tests | `policy/` has no config | I/T partial; versioned concrete policy matching code/docs |
| REQ-03 | Two swappable engines, one non-LLM | `src/engines/`; engine-swap test | No live hosted decision engine | I/T; don't call injected adapter a hosted service |
| REQ-04 | Pre-switch estimates and provider usage reconciliation | economics/trace modules; provider cost separate; unknown call/cumulative/retry cost guard; request-start TTL timing | Current diagnostic usage unavailable; no billing reconciliation | I/T; provider-specific normalization, prefix stability, sourced catalog, and actual usage reconciliation |
| REQ-05 | Between-call and fresh-written-spec subtask | coordinator/context builder tests | `/route subtask` only previews; no dispatch | I/T partial; safe isolated dispatch and trace/cost proof |
| REQ-06 | Switch context loss, compaction as cache reset, no full request rewrite | context tracker/virtual route tests | No live Pi compaction/switch evidence | I/T; real container observations and documented limits |
| REQ-07 | Live runtime signals and step-up/down rules | signal tracker, `turn_end` and tool hooks tests | Events mocked only; no provider health cooldown | I/T; runtime signal trace, calibrated policy values, provider error/cooldown policy if required |
| REQ-08 | Explanation, off control, task receipt | commands/receipts modules and tests | Existing receipts are diagnostic, not held-out | I/T; actual run receipt and pinned behavior |
| REQ-09 | JSONL one record per decision, actual usage/outcome linkage | trace writer and tests; diagnostic traces | No held-out Best traces; provider usage unavailable | I/T partial; actual task run linkages |
| REQ-10 | Pinned Pi and next-call switch test isolated from user credentials | historical Pi 1.8.0/load reports; mock setModel tests | No current next-call/provider run; current WSL blocked | PARTIAL; exact reproducible container proof |
| REQ-11 | Harbor version/adapter, plugin-load trace, install/run commands; conditionally credit forked code in README and mark the author's parts | custom `RoutedPiAgent` source; README commands, no provenance statement | Prior Harbor install-only trial, no plugin-load trace in `runs/`; fork provenance not audited | PARTIAL; actual Harbor plugin trial and conditional source-credit audit |
| REQ-12 | Advisory question about whether provider reasoning-effort changes preserve cache; the brief says such questions are not extra requirements | context/pricing docs and code | No observed endpoint behavior | ADVISORY, not a mandatory gate; provider evidence remains incomplete |

## Final requirements (FIN-01 to FIN-13)

| ID | Official expectation | Current evidence | Status | Missing evidence |
|---|---|---|---|---|
| FIN-01 | >=2 providers and models, >=3x cheapest/most expensive; prices/cache verified | Official pricing references documented in runtime report; Pi identifiers/access unverified; audit input absent | PARTIAL | Verify model IDs against Pi registry; complete catalog and policy config |
| FIN-02 | SWE-rebench tuning and held-out separation | No runs | NOT STARTED | Real separate tuning data/runs |
| FIN-03 | Freeze Best before official 20-task draw | No commit/tag, held-out placeholders | NOT STARTED | Authorized freeze/tag then official draw, unchanged IDs |
| FIN-04 | A/B/Best on all 20 via Harbor | No held-out IDs/runs | NOT STARTED | All 60 task/config executions and artifacts |
| FIN-05 | Results metrics and uncertainty, including MDE and Best regressions | `RESULTS.md` template only | NOT STARTED | Actual logs/traces, analysis, CIs, MDE |
| FIN-06 | Injection evaluation on >=5 tasks | Unit tests for hostile text; no benchmark tasks | PARTIAL | Five task runs/traces |
| FIN-07 | Predicted policy replay and result on actual traces | Replay tool/test | PARTIAL | Dated prior prediction and replay over real evaluation traces |
| FIN-08 | <=2-page design; policy and actual file match rule-by-rule | `DESIGN.md` describes current offline implementation; `POLICY.md` is a blocked draft; no machine policy file | PARTIAL | Verify page limit and create concrete policy/catalog matched to code |
| FIN-09 | Failure log and Brier score against frozen interim predictions | `FAILURES.md` has one synthetic diagnostic failure; no frozen prediction values | NOT STARTED | Actual task failure corpus and authorized frozen predictions for Brier scoring |
| FIN-10 | Calibrated claim table and full known gaps | `CLAIMS.md` contains scoped evidence claims; `KNOWN_GAPS.md` tracks unresolved items | PARTIAL | Refresh line-level pointers after implementation changes; no held-out claims can be made yet |
| FIN-11 | One-page recommendation memo with savings/failures/uncertainty/control | `MEMO.md` recommends no deployment and says results are unknown | DOCUMENTED only | Actual evaluation metrics and uncertainty once authorized runs exist |
| FIN-12 | Final repository/tag/submission | No commit/tag/submission artifact | NOT STARTED | Official process and approved freeze/submission actions |
| FIN-13 | Explain five Best traces and ownership finding | No Best traces | NOT STARTED | Real traces and independently verified finding |

**Final rubric (separate from interim):** switch economics 15%; policy/engines 15%; context integrity 10%; evaluation design 20%; failure prediction 10%; calibrated claims 15%; explanation 10%; ownership 5%. The source prints competency codes only for Switch economics (C4), Failure prediction (C5), Explanation (C6), and Ownership (C7); other row-code associations in older mappings were unsupported and have been removed. Current evidence supports at most the 3 band for implementation-oriented criteria (economics, policy/engines, context, explanation), and only the 1 band for evaluation, prediction, claims, and ownership. These are evidence bands, not grade predictions. No 5 is supportable because runtime and submission evidence are absent.
