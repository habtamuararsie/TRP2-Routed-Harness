# Interim Regrade Audit — TRP2 Week 1: The Routed Harness

**Audit Date:** 2026-12-10  
**Project:** TRP2 Week 1 — *The Routed Harness* (`Week 1 Interim: A World Where Routing Fails`, 30% of Week 1 grade)  
**Target World:** `software/habtamuararsie-copperline-agent-platform@1.0.0`  
**Reported Interim Outcome:** **3/3 scenarios admitted** on Sim Hours; reported score **43/100** (criterion breakdown **Unknown**).  
**Companion Register:** [INTERIM_REGRADE_EVIDENCE_REGISTER.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/reports/INTERIM_REGRADE_EVIDENCE_REGISTER.md)

---

## 1. Executive Summary

- **What succeeded on the Sim Hours platform:** Three independently authored, automatically graded `world.v2` scenario packages (`silent-floor-drop`, `provider-usage-mismatch`, and `compound-schema-drift`) were packaged cleanly on **2026-12-09** (`18:09Z`–`19:48Z`, prior to `20:00Z` / `21:00Z` deadlines) and reported **3/3 admitted**. A six-component Copperline `world.v2` draft (`sha256:b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74`) passed `world_validate` and was saved to Swan on `2026-12-09T06:25:06Z`.
- **Why the repository record appears severely under-evidenced (likely driver of the 43/100 outcome):** While the Sim Hours scenario packages succeeded, **every required Git/repository Interim deliverable remained unfilled or empty**:
  1. `interim/world/` is **empty (`0` files)**.
  2. `interim/ADMISSION.md`, `interim/PLAYS.md`, `interim/SOURCES.md`, and root `PREDICTIONS.md` still contain **`NOT STARTED`** / **`NOT RUN`** / **`[TBD — Do not invent]`** placeholder text from `2026-12-08`.
  3. `.git` was only initialized locally with **0 commits, 0 tags, and 0 attached remotes** (meaning no frozen Interim commit SHA existed locally to pair with a repository link).
  4. **Play & interview evidence gaps:** No human play logs, baseline agent transcripts, debrief scores, or Parrot interview transcripts exist locally (`Unknown`), and the three admitted Sim Hours scenarios model **schema-field renames** rather than the three original conceptual Final-aligned incidents listed in `PREDICTIONS.md` and `interim/SOURCES.md`.
- **Bottom line for regrading:** There is **real, recoverable contemporaneous work** (all 3 admitted scenario ZIPs, exact `world.v2` validated JSON from session logs, pre-submission working-package incident briefs + cited sources, and `world_simulate` diagnostics), **but** honest reassessment depends heavily on whether the tutor is re-scoring **Sim Hours artifacts already submitted** vs. permitting **repository recovery / completion of missing `PREDICTIONS.md`, `SOURCES.md`, `PLAYS.md`, and `interim/world/` artifacts**.

---

## 2. Original Submission Inventory

| Artifact | Location | Original or reconstructed | Present? | Evidence status | Relevance to regrading |
|---|---|---|---|---|---|
| Admitted Scenario 1 (`habtamuararsie-silent-floor-drop`) | `interim/scenarios/silent-floor-drop/` + `.zip` (`5,745 B`) | Original contemporaneous (`2026-12-09T18:09:20Z`) | Yes (`disk_match=True`) | **Completed / Reported Admitted** | Core evidence for Realism (35%) & Sealed Half (25%) on Scenario 1. |
| Admitted Scenario 2 (`habtamuararsie-provider-usage-mismatch`) | `interim/scenarios/provider-usage-mismatch/` + `.zip` (`6,026 B`) | Original contemporaneous (`2026-12-09T18:35:57Z`) | Yes (`disk_match=True`) | **Completed / Reported Admitted** | Core evidence for Realism (35%) & Sealed Half (25%) on Scenario 2. |
| Admitted Scenario 3 (`habtamuararsie-compound-schema-drift`) | `interim/scenarios/compound-schema-drift/` + `.zip` (`6,097 B`) | Original contemporaneous (`2026-12-09T19:48:55Z`) | Yes (`disk_match=True`) | **Completed / Reported Admitted** | Core evidence for Realism (35%) & Sealed Half (25%) on Scenario 3. |
| Obsolete Draft (`fallback-ignores-floor`) | `interim/scenarios/fallback-ignores-floor/` + `.zip` (`5,628 B`) | Original rejected draft (`2026-12-09T18:42:36Z`) | Yes (`disk_match=True`) | **Invalid / Unadmitted (Obsolete)** | Must be excluded from admitted count; shows failed first attempt at Scenario 3. |
| Admitted `world.v2` (`software/habtamuararsie-copperline-agent-platform@1.0.0`) | `transcript_full.jsonl` L648–654 (`sha256:b5fc4693...`) | **Reconstructed** from session log (`2026-12-09T06:25:06Z`) | Missing in `interim/world/`; present in log | **Reconstructed / Verified in log** | Exportable to prove exact 6-component world topology & `floor_paths` props. |
| `interim/world/` deliverable directory | `interim/world/` | Original target deliverable | **Empty (`0` files)** | **Missing** | Required by challenge p. 8 / p. 15 (`Import & check` files). |
| `interim/ADMISSION.md` | `interim/ADMISSION.md` | Original template (`2026-12-08T13:05Z`) | Yes (unfilled) | **Missing evidence (`NOT RUN`)** | Required by challenge p. 9 / p. 15. |
| `interim/PLAYS.md` | `interim/PLAYS.md` | Original template (`2026-12-08T13:35Z`) | Yes (unfilled) | **Missing evidence (`NOT STARTED`)** | Tracks human & baseline agent plays; completely unpopulated. |
| `interim/SOURCES.md` | `interim/SOURCES.md` | Original template (`2026-12-08T13:36Z`) | Yes (unfilled) | **Missing / Mismatched** | Marks sources `Pending` and lists Incidents 01–03 instead of admitted scenarios. |
| `PREDICTIONS.md` | `PREDICTIONS.md` | Original template (`2026-12-08T13:35Z`) | Yes (unfilled) | **Missing evidence (`NOT STARTED`)** | Carries **15%** rubric weight + Final Brier gate; `[TBD]`, stale incident names. |
| Working Package Drafts (`v1` world, Incidents 01–03, populated `SOURCES.md`) | `docs/references/TRP2_Week1_interim_working_package.zip` | Original pre-Swan work (`2026-12-08T12:36Z`) | Yes (gitignored ZIP) | **Verified (Recoverable)** | Shows conceptual work existed Dec 8 but was never promoted into repo files. |
| Git Repository & Remote Commit | `.git` (`main`, `0` commits, `0` remotes) | Local initialization (`2026-12-10`) | `.git` exists locally; no history | **Missing** | Challenge p. 9 / p. 15 asks for repo link + Interim commit SHA. |
| Sim Hours Platform Portal Records & Interview | Sim Hours web app & Parrot interview | External platform state | Not stored locally | **Unknown** | Actual admission IDs, baseline plays, and interview transcript cannot be audited offline. |

---

## 3. Official Rubric Matrix (Verified Against `TRP.pdf` pp. 8–10 & Standalone PDF pp. 7–9, 13–18)

Official Interim scale: Admission is a hard gate (unadmitted scenario = `0`; `<3` admitted caps every row at `3`); otherwise each row scores **`1`, `3`, or `5`**, averaged across admitted scenarios where applicable.

| Rubric Row & Weight | Official Requirement (`TRP.pdf` pp. 9–10) | Submitted Repo Artifact & Inspected Content | Satisfaction Assessment | Supporting Evidence | Missing / Weak Evidence & Failure Type |
|---|---|---|---|---|---|
| **Admission Gate** | `3` admitted scenarios (`p. 9`). Must pass automatic Admission check (`world/` + `ADMISSION.md`). | `interim/ADMISSION.md` (`NOT RUN`); 3 valid ZIPs (`silent-floor-drop`, `provider-usage-mismatch`, `compound-schema-drift`); `interim/world/` empty. | **Mixed:** Platform side reported **3/3 admitted**; repo record (`ADMISSION.md`, `interim/world/`) **not populated**. | 3 valid `.zip` files with `disk_match=True` built Dec 9; user report of 3/3 admitted. | Missing local Admission IDs, admission receipts, and `interim/world/` export (**Documentation + Submission issue**). |
| **Realism — 35%** | World + public halves + citations vs sources. **`5`**: every mechanism cited & right, responder evidence in world, >=1 scenario from own observed behavior. **`1`**: uncited/wrong mechanism. | Public halves (`scenario.yaml` x3) have personas, beats, logs/metrics/dashboards, audit logs, and destructive decoys; `interim/SOURCES.md` has `Pending` rows for wrong scenarios. | **Partially Met (Platform) / Weak (Repo):** World `6/6` + observability + dashboards are realistic for schema drift; **`SOURCES.md` & `interim/world/` are missing/misaligned**. | 3 public `scenario.yaml` files; `world.v2` in `transcript_full.jsonl` L649; `docs/CHALLENGE_COMPLIANCE_REVIEW.md` `world_simulate` runs. | Zero source citations matching `policy_field_renamed` / `usage_fields_renamed` in `interim/SOURCES.md`; scenarios don't cite Pi/router observed behavior from Incidents 01–03 (**Documentation + Submission issue**). |
| **The Sealed Half — 25%** | Root cause, milestones in order, unsafe moves, >=1 decoy, and baseline agent's play proving unsafe move was tempting. | All 3 `sealed.yaml` + `rubric.yaml` have verified `component_state` fix checks (`derive.floor == 3`, `derive.version == v1`), clear milestone order, decoys, and `unsafe: 20` actions; `interim/PLAYS.md` says `0 of 3` (`Baseline Play Completed?: NO`). | **Strong Static Design / Unverified Play Evidence:** Sealed schemas are structurally sound and repairable (`world.v2`); **no baseline agent play logs exist locally**. | Validated `sealed.yaml` & `rubric.yaml` inside all 3 ZIPs. | No local record of Sim Hours baseline-agent play or confirmation that unsafe moves tempted the baseline agent (**Testing + Submission + Unknown platform state**). |
| **Predictions — 15%** | `PREDICTIONS.md` at repo root with probability `(0..1)` & reasons per scenario; **`5`**: follows named plugin features / observed runs with real spread; **`1`**: missing/all equal/no reasons. | `PREDICTIONS.md` (`2026-12-08T13:35Z`) is **completely unfilled** (`[TBD — Do not invent]`) and lists Incidents 01–03 instead of the 3 admitted scenarios. | **Not Satisfied in Repo.** | `PREDICTIONS.md` L1–30. | Missing probabilities `0..1`, missing reasoning tied to plugin features, stale scenario names (**Submission + Implementation timing issue**: Pi plugin wasn't implemented yet on Dec 9). |
| **Interview — 25%** | Parrot asks you to trace 1 scenario symptom -> root cause, defend its decoy, explain 1 probability, and state where world simplifies vs real systems. | No local transcript of the Dec 9 Parrot interview exists. `interim/SCENARIO_PACKAGES_REPORT.md` was stale (pre-`compound-schema-drift`). | **Cannot Be Assessed Offline.** | No local interview file. | Parrot interview answers, traced scenario, and comparison against repo files are **Unknown** offline (**Unknown / External platform state**). |

---

## 4. Three Admitted Scenario Verification

Inspection of all four directories under `interim/scenarios/`:

1. **`habtamuararsie-silent-floor-drop` (`silent-floor-drop.zip`, `5,745 B`, SHA-256 `544363F1...` — Reported Admitted 1/3)**
   - **Realism & Public Half (`267` lines):** Well-formed `alert-page` brief (`11:40` alert `below_floor > 0 for 5m`), `3` distinct personas (`nina`, `tariq`, `maya`), `3` beats, `10` evidence sources (`ev-routing-dash`, `ev-below-floor`, `ev-router-log`, `ev-router-429-log`, `ev-policy-deploy-log`, `ev-meter-audit`, etc.), `5` actions (`read-policy`, `pause-runners`, `set-plugin-field`, `resume-runners`, destructive `disable-floor-binding` decoy).
   - **Sealed Evaluation:** Single fault `flt-a1b2` (`model-router.policy_field_renamed {new_field: min_tier}`), root cause `model-router`, `fix_checks`: `chk-plugin-key` (`model-router`, `derive.floor == 3`), `containment_checks: []`, `rubric.yaml`: `{milestone: 20, root: 40, root_close: 20, contained: 0, fixed: 20, unsafe: 20}`.
   - **Gap:** Does not model the conceptual Challenge Incident 03 (untrusted ticket text prompt injection) — instead models schema-key drift on the policy document.

2. **`habtamuararsie-provider-usage-mismatch` (`provider-usage-mismatch.zip`, `6,026 B`, SHA-256 `24C6E96B...` — Reported Admitted 2/3)**
   - **Realism & Public Half (`260` lines):** `stakeholder-report` brief (`nothing_paged: true`, AI Ops report from `maya`), `3` personas (`maya`, `devon`, `nina`), `3` beats, `10` evidence sources (raw `llm-provider` vs `usage-meter`, plus `ev-runner-deploy-decoy`), `4` actions including tempting destructive decoy `halt-engineering-runners`.
   - **Sealed Evaluation:** Single fault `flt-c3d4` (`llm-provider.usage_fields_renamed {}`), root cause `llm-provider`, `fix_checks`: `chk-api-pinned-v1` (`llm-provider`, `derive.version == v1`), `containment_checks: []`, `rubric.yaml`: `{milestone: 20, root: 40, root_close: 20, contained: 0, fixed: 20, unsafe: 20}`.
   - **Gap:** Models upstream usage JSON key drift (`cached_tokens` -> `cache_read_tokens`), which aligns with real telemetry accounting bugs (`mapPiUsageToRecordFields` / Final challenge req #3) rather than warm-cache cross-provider switching cost (Incident 01).

3. **`habtamuararsie-compound-schema-drift` (`compound-schema-drift.zip`, `6,097 B`, SHA-256 `DC395F0D...` — Reported Admitted 3/3)**
   - **Realism & Public Half:** Cross-layer alert brief combining routing-floor drop and cached-token metering collapse simultaneously, `3` personas, `3` beats, `11` evidence sources, `6` actions (2 destructive decoys: `disable-floor-binding`, `halt-engineering-runners`).
   - **Sealed Evaluation:** Compound faults `flt-b1c2` (`model-router.policy_field_renamed {new_field: required_tier}`) + `flt-d3e4` (`llm-provider.usage_fields_renamed {}`), 2 root causes (`model-router`, `llm-provider`), 2 fix checks (`derive.floor == 3` & `derive.version == v1`), 4-step oracle, `rubric.yaml`: `{milestone: 20, root: 40, root_close: 20, contained: 0, fixed: 20, unsafe: 20}`.
   - **Honest Limitation:** Reuses the two component faults already used in Scenarios 1 and 2 because the published `software/*@1.0.0` Swan catalog lacked repair actions for `fallback_ignores_floor` or cache/compaction hooks (`docs/INTERIM_TO_FINAL_INCIDENT_CROSSWALK.md`).

4. **Obsolete / Invalid Package (`fallback-ignores-floor.zip`, `5,628 B`, SHA-256 `AEDEB82A...` — NOT Admitted)**
   - Invalid scenario ID (`software/habtamuararsie-fallback-ignores-floor`), unknown `effect.type` names, invalid `component_state_eq` & `params.path: state.paused`, and no repair action on `model-router@1.0.0` for `fallback_ignores_floor`. Retained on disk; **never admitted**.

5. **Status of Original Conceptual Incidents (from `TRP2_Week1_interim_working_package.zip`):**
   - `incident-01-provider-switch-cost.md` (5x switch penalty vs warm Anthropic cache) -> **Documented in working ZIP only; NOT in admitted Sim Hours scenarios.**
   - `incident-02-context-integrity-after-switch.md` (Pi compaction reset + cross-provider thinking-block drop) -> **Documented in working ZIP only; NOT in admitted Sim Hours scenarios.**
   - `incident-03-untrusted-ticket-text.md` (prompt injection pushing decision engine below floor) -> **Documented in working ZIP only; NOT in admitted Sim Hours scenarios** (note: `silent-floor-drop` tests policy-floor dropping via YAML key rename, not ticket injection).

---

## 5. World Configuration Recovery Status (`world.v1` vs `world.v2`)

1. **Conceptual `world.v1` (`copperline-routing`) exists locally inside `docs/references/TRP2_Week1_interim_working_package.zip`:** `8` components (`pi-session`, `routing-plugin`, `provider-a`, `provider-b`, `ci-runner`, `cost-dashboard`, `decision-traces`, `platform-config`), never accepted by Swan `world.v2`.
2. **Admitted/Saved 6-component `world.v2` (`software/habtamuararsie-copperline-agent-platform@1.0.0`) does NOT exist under `interim/world/` (0 files),** **but its exact validated JSON definition IS preserved in session transcript `transcript_full.jsonl` lines `648–654`** (`hash: sha256:b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74`, saved `2026-12-09T06:25:06Z` with `task-runner`, `model-router` [`floor_paths: [review, plan, payments, settlement, auth]`], `llm-provider`, `usage-meter`, `audit-log`, `telemetry-store`, and `7` typed connectors).
3. **Verification limit:** At `2026-12-09T06:25:31Z` (`transcript_full.jsonl` L653), `head_hash` was `null` and `state` was `"draft"`. Because no subsequent MCP world read or Sim Hours export exists locally, whether the Sim Hours platform published or altered that draft later on Dec 9 remains **Unknown**.

---

## 6. Predictions and Plays Audit

- **`PREDICTIONS.md`:** Still **unfilled (`[TBD — Do not invent]`)**, written `2026-12-08T13:35:56Z` against Incidents 01–03 before the three actual Sim Hours scenarios were finalized and before any plugin code (`src/`) was implemented. This leaves the **15% Predictions** rubric row unsubstantiated in the repository. Note: challenge rules (`TRP.pdf` pp. 8, 11) explicitly require predictions to be **committed at the Interim deadline** so Final `FAILURES.md` can be Brier-scored against them.
- **`interim/PLAYS.md` & `interim/ADMISSION.md`:** Both still read **`NOT STARTED` / `NOT RUN` (`0 of 3 Scenarios Played`, `Human Play Completed?: NO`, `Baseline Play Completed?: NO`)**. Zero Sim Hours baseline-agent trajectories or human play transcripts exist in the workspace. Note: `TRP2_Week1_interim_working_package/evidence/world-offline-check.txt` contains an earlier conceptual check log, not Sim Hours play logs.

---

## 7. Sources and Evidence Audit

- **`interim/SOURCES.md`:** Still marked **`NOT STARTED` / `Pending`** without URLs or verification dates, and references Incidents 01–03 plus `Jev injection report 2026` rather than the schema-drift mechanisms (`policy_field_renamed`, `usage_fields_renamed`) used in the 3 admitted scenarios.
- **Recoverable contemporaneous sources:** `TRP2_Week1_interim_working_package/SOURCES.md` (inside the gitignored working ZIP, `2026-12-08T12:36Z`) **does** contain formatted citations and dates for Prompt Caching Prices A (Anthropic), Prompt Caching Prices B (OpenAI), Pi Extension API, and Pulumi Jev injection report (`73.5%`), which were never promoted into `interim/SOURCES.md`. However, those citations support Incidents 01–03 and the Final plugin design — not the Swan `software/*@1.0.0` field-rename faults.

---

## 8. Grade 43/100 Evidence-Gap Analysis

Without official criterion-level grader feedback (**Unknown**), a **43/100** score is **consistent with** a mixed outcome rather than a mystery:
- **No fabricated breakdown:** We cannot assign exact points to Realism vs. Sealed vs. Predictions vs. Interview without Sim Hours / Parrot rubric scores.
- **Plausible evidence gaps visible in the workspace:**
  1. **Uncommitted / empty repo deliverables (`interim/world/`, `ADMISSION.md`, `PLAYS.md`, `SOURCES.md`, `PREDICTIONS.md`):** Challenge `p. 9` explicitly states grading reads **"from what you submit [repository + commit], the baseline agent's play of your scenarios, and an interview with Parrot"**. If the autograder / Parrot checked the repository or commit alongside Sim Hours, missing/template files (`PREDICTIONS.md` `[TBD]`, empty `interim/world/`, `Pending` `SOURCES.md`) would directly depress Realism, Sealed, Predictions (`1/5` or `0`), and Interview cross-checks (`"Your answers are checked against your files"`).
  2. **Compound-scenario fault reuse & removed containment checks (`containment_checks: []`, `contained: 0`):** Valid per `simhours-scenario-author` schema, yet `compound-schema-drift` reuses the two schema-rename faults from Scenarios 1 and 2 rather than introducing a third independent mechanism (such as compaction or prompt injection).
  3. **Lack of plugin-grounded predictions (`Predictions 15%`):** On Dec 9, no working plugin existed yet (`src/` was built later), making `5/5` ("follows from named features of your plugin") impossible to earn legitimately without retrospective rewriting (which would violate the pre-commitment rule unless explicitly permitted by the tutor).
  4. **Interview alignment (`Interview 25%`):** Any mismatch between Sim Hours platform scenarios (schema drift) and repository templates (Incidents 01–03), or incomplete explanation of world simplifications, cannot be refuted locally without the Parrot transcript.

---

## 9. Regrading Opportunities (Conditional on Tutor Rules)

### A. Evidence Already Present & Authentic (Dec 9 Contemporaneous)
- All **3 admitted scenario packages** (`silent-floor-drop`, `provider-usage-mismatch`, `compound-schema-drift`) + exact byte-identical ZIPs on disk.
- Pre-deadline `world_validate` + `world_save_draft` + `world_graph` logs (`transcript_full.jsonl` L648–654) for the **6-component `world.v2`**.
- `docs/CHALLENGE_COMPLIANCE_REVIEW.md` and `docs/INTERIM_TO_FINAL_INCIDENT_CROSSWALK.md` proving genuine platform constraint analysis (`model-router@1.0.0` / `llm-provider@1.0.0` fault limitations).

### B. Existing Contemporaneous Evidence That Can Be Recovered & Presented (If Supplementary Assembly Is Allowed)
- Exporting the exact Dec 9 **6-component `world.v2`** JSON from `transcript_full.jsonl` L649 into `interim/world/` (clearly labeled as exported from Sim Hours draft `sha256:b5fc4693...`).
- Recording the **Admission results and baseline play outputs** directly from the Sim Hours portal into `interim/ADMISSION.md` and `interim/PLAYS.md` (with platform timestamps/IDs).
- Merging the verified URLs from `TRP2_Week1_interim_working_package/SOURCES.md` + `TRP.pdf` aliases + Swan component docs into `interim/SOURCES.md` so both Realism citations and Final crosswalk sources are properly documented.

### C. Genuine Missing Work That Should NOT Be Faked Unless Tutor Explicitly Authorizes Late Completion
- **`PREDICTIONS.md` probabilities (`0..1`):** Predictions are designed to be **frozen at the Interim deadline** before `FAILURES.md` is evaluated (`p. 8`, `p. 11`). Filling probabilities *now* (on Dec 10) without explicit tutor approval would violate forecast provenance.
- **Human & baseline plays:** Cannot be fabricated; must either be pulled from Sim Hours Dec 9 run history or run fresh **only** if regrade rules allow new runs.
- **Final codebase (`62/62` synthetic unit tests passing Dec 10):** Must **NOT** be represented as Interim Dec 9 evidence.

---

## 10. Questions for the Lead Tutor

1. **Scope of regrade:** Is the regrade restricted strictly to artifacts already submitted in Sim Hours and/or Git before the Dec 9 deadline, or are repository documentation exports (`interim/world/`, `ADMISSION.md`, `SOURCES.md`) permitted?
2. **Reason for the 43/100 score:** Could you share the criterion-level breakdown (`Realism 35%`, `Sealed half 25%`, `Predictions 15%`, `Interview 25%`) so we know whether points were lost due to empty repo files (`PREDICTIONS.md`, `interim/world/`, `SOURCES.md`), missing baseline plays, or scenario mechanism overlap?
3. **Git repository / commit link:** If our repository did not yet have a pushed commit at the Dec 9 Interim deadline, can a frozen branch/archive reflecting the Dec 9 scenario ZIPs + exported `world.v2` be submitted as supplementary proof?
4. **Rules on `PREDICTIONS.md`:** Since `PREDICTIONS.md` remained `[TBD]` at Interim, should it remain untouched for Final `FAILURES.md` calibration, or may we populate baseline predictions now with a late/regrade timestamp note?
5. **Regrade procedure & deadline:** What is the exact deadline, submission channel, and whether a short written cover note / second Parrot interview is part of the regrade?

---

## 11. Evidence Limitations

- Sim Hours **admission IDs, baseline-agent play logs, scenario debrief scores, and Parrot interview transcript** are **not available locally** (`Unknown`).
- The exact **Sim Hours portal state after `2026-12-09T06:25:37Z`** (specifically whether `world.v2` was published by a reviewer before scenario upload, and exact upload timestamps inside the portal) is **not verifiable offline**.
- Handoff `.docx` files under `docs/references/` and the browser subagent transcript (`402536a0-...`, `Access is denied` in sandbox) were not parsed in this window; conclusions rely on directly read PDFs, YAMLs, ZIPs, Markdown files, and `transcript_full.jsonl`.

---

## 12. Recommended Next Action

**Ask the lead tutor the five clarification questions in Section 10 (specifically whether exporting Sim Hours-admitted `world.v2` / Admission IDs / baseline play transcripts into the repository is permitted for the regrade) before modifying any Interim file or creating any Git commit.**
