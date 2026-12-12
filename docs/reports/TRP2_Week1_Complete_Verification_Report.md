# TRP2 Week 1 — Complete Verification Report
## HarborHome Delivery Challenge & Routed Harness Technical Challenge

**Review Date:** 2026-12-10  
**Workspace:** `C:\Users\habta\OneDrive\Documents\GitHub\TRP2-Routed-Harness`  
**Audit Mode:** Strictly Read-Only Evidence Inspection (`62/62` offline Node tests re-executed; zero edits to source code, reference files, deliverables, or Git state)  
**Controlling Authorities:**
- [The Delivery and Technical Challenge TRP2 week1.pdf](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/The%20Delivery%20and%20Technical%20Challenge%20TRP2%20week1.pdf) (pp. 1–8 = HarborHome Delivery Challenge; pp. 9–33 = Routed Harness Technical Challenge)
- [TRP2_Week1_The_Routed_Harness_Standalone.pdf](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP2_Week1_The_Routed_Harness_Standalone.pdf) (pp. 1–26, matching pp. 9–33 of the combined PDF)
- [TRP2_W1_HarborHome_Data.xlsx](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP2_W1_HarborHome_Data.xlsx) (raw HarborHome source dataset, `0` formulas)

---

## 1. Executive Summary

Both Week 1 tracks—**HarborHome Delivery Challenge** (business analysis assignment due **Dec 10, 2026 at 11:00 PM EAT** on tenx) and **Routed Harness Technical Challenge** (Interim Sim Hours + Final Pi/Harbor codebase)—contain substantial, verifiable work locally, **and both currently have critical submission blockers that must be resolved before their respective submissions**:

1. **HarborHome Delivery Challenge (`docs/harborhome-submission/`):**
   - **Analytical Spreadsheet (`HarborHome Week 1 Analytical Spreadsheet.xlsx`):** Independently recalculated Task 1 and Task 3 figures match the raw source workbook `TRP2_W1_HarborHome_Data.xlsx` **100%** using live formulas (`629` completed jobs, `CAD 94,630.00` job value, `CAD 17,033.40` revenue, `CAD 77,596.60` payout, `CAD 3,145.00` variable costs, `CAD 13,888.40` contribution before ads, `CAD 4,180.00` ads, `CAD 9,708.40` contribution after ads, `40.45%` / `40.5%` completion rate, weighted averages `182.64` / `232.62` / `107.58` / `150.45`). However, **Task 4 (`Task 4 - Uplift`) only models one target selector (`Total Marketplace`) with unverified `2% / 5% / 10%` uplift and `CAD 0` cost placeholders**, rather than comparing 3 opportunities and modeling the **top 2 opportunities** individually with capacity bounds.
   - **Executive Report (`HarborHome – Delivery Challenge Week 1 Executive Report.docx`):** **NOT READY FOR SUBMISSION AS-IS.** Direct comparison exposed **contradictions against both the raw dataset and the spreadsheet**:
     - Author name is listed as `Salem, Forward-Deployed Engineer` (verify authorship identity).
     - **Task 1.2** misstates Electrical completed jobs (`127` instead of `128`) and total completed jobs (`628` instead of `629`), yet mixes `CAD 29,775.00` (`128`-job total value) with `127`-job variable cost (`CAD 635` vs `640`), inflating contribution by `CAD 5.00` (`CAD 9,713.40` vs `CAD 9,708.40`).
     - **Task 3.1 & 3.2** misstate Plumbing `Details Submitted` (`417` vs `427`) and `Quote Shown` (`361` vs `371`), producing an inaccurate drop-off (`139 / 38.5%` instead of `149 / 40.2%`), and cite unweighted `CAD 182.50` / `CAD 107.50` averages alongside `CAD 182.64` in Task 6.1 and `CAD 185` in Task 5.
     - **Task 4.2** models only Plumbing (`+8/+16/+28` jobs at `CAD 185`, `CAD 452.80` base uplift), completely contradicting the spreadsheet's Task 4 (`Total Marketplace`, `+12.58/+31.45/+62.9`, `CAD 694.42`) and omitting Low/Base/High modeling for a **second** opportunity.
     - Missing required **money-flow/journey visual diagrams** (`0` images in DOCX), missing **word counts** for capped sections, non-exact headings/leftover `QFT` table in Task 5, missing **AI prompt** in Task 6.1, unlinked `File` placeholder URLs, and **unverified online Google Docs/Sheets `anyone-can-view` permissions & Tenx submission status** (Chrome DevTools connection failed locally).

2. **Routed Harness Technical Challenge (`src/`, `evaluation/`, `tests/`, `interim/`, root docs):**
   - **Implemented & Tested Offline (`62/62` `node --test` passing):** Strict advisory `DecisionEngine` boundary, interchangeable deterministic & injected `model_backed` engines, independent deterministic `PolicyEnforcer` (floors immune to untrusted text), parameterized stay-vs-switch economics estimator, context/compaction/sub-task isolation tracker, append-only JSONL trace writer, offline deterministic policy replay, `/route` + `/route off` + receipts, Pi `1.8.0` extension wrapper (`pi.registerVirtualModel`), and Harbor `0.28.0` `RoutedPiAgent` wrapper (`evaluation/routed_pi_agent.py`).
   - **Verified Live Gaps & Blockers:**
     1. **Code integration bug (`src/plugin/index.mjs`):** `contextTracker.recordCallCompleted()` is **never called** in `message_end`, leaving `hasPriorCallOnCurrentModel === false` after Call 1 so warm-cache stay economics are never activated during live Pi turns.
     2. **Missing runtime wiring (`src/plugin/index.mjs`):** Fresh-context `subtask` routing (`REQ-05`) is never exposed as a Pi tool/dispatcher in the plugin, and `clean_turn` / `no_progress_turn` signals are never emitted in `tool_execution_end`/`turn_end` (blocking automatic step-down unless `minCleanTurns: 0`).
     3. **Missing concrete configuration (`policy/`):** No concrete policy JSON or verified Anthropic/OpenAI pricing catalog exists in the repo; `POLICY.md` still holds `[TBD]`.
     4. **Unrun live/benchmark work:** Zero real LLM calls, zero live Harbor SWE-rebench tuning (`A`–`F`) or held-out (`A`, `B`, `Best`) runs (`runs/`, `traces/`, `receipts/`, `HELDOUT.md`, `RESULTS.md`, `REPLAY.md`, `FAILURES.md`, `CLAIMS.md`, `MEMO.md` are all missing or `NOT STARTED` templates), and **zero Git commits/tags/remotes** exist (`.git` initialized on `main` with `0` commits).
     5. **Stale documentation contradiction:** Root docs (`README.md`, `POLICY.md`, `DESIGN.md`, and `PROJECT_STATUS.md` lines 1–70) still describe code implementation as `NOT STARTED` / `DRAFTED`, contradicting Increments 1–8B in `src/`.

---

## 2. Files and Evidence Inspected

### 2.1 HarborHome Files Inspected
- Source workbook: [TRP2_W1_HarborHome_Data.xlsx](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/references/TRP2_W1_HarborHome_Data.xlsx) (`33,794 B`, modified `2026-12-07T08:50:21Z`, `6` raw source tabs, `0` formulas).
- Analytical spreadsheet: [HarborHome Week 1 Analytical Spreadsheet.xlsx](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/harborhome-submission/HarborHome%20Week%201%20Analytical%20Spreadsheet.xlsx) (`37,279 B`, modified `2026-12-10T14:22:52Z`, `9` tabs: `Task 1 - Performance`, `Task 3 - Funnel`, `Task 4 - Uplift`, plus all `6` raw source tabs).
- Executive report: [HarborHome – Delivery Challenge Week 1 Executive Report.docx](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/harborhome-submission/HarborHome%20%E2%80%93%20Delivery%20Challenge%20Week%201%20Executive%20Report.docx) (`1,813,422 B`, modified `2026-12-10T14:19:32Z`, `word/document.xml` `156,179 B`, embedded TTF fonts, `0` `word/media/` images).
- Online Google Drive & Tenx Portal: **Unverified** — Chrome remote debugging connection failed (`ENOENT ... DevToolsActivePort`).

### 2.2 Routed Harness Repository & Environment Evidence Inspected
- **Git & Ignore Config:** `git status --short` (all repository paths untracked; `git log`: `fatal: your current branch 'main' does not have any commits yet`), [.gitignore](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/.gitignore), [package.json](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/package.json).
- **Source Modules Inspected Line-by-Line:**
  - `src/engines/`: [interface.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/src/engines/interface.mjs) (`168` lines), [deterministic-engine.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/src/engines/deterministic-engine.mjs) (`246` lines), [model-backed-engine.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/src/engines/model-backed-engine.mjs) (`206` lines)
  - `src/policy/`: [decision-result.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/src/policy/decision-result.mjs) (`68` lines), [loader.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/src/policy/loader.mjs) (`242` lines), [enforcer.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/src/policy/enforcer.mjs) (`614` lines)
  - `src/economics/`: [estimator.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/src/economics/estimator.mjs) (`820` lines)
  - `src/context/`: [tracker.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/src/context/tracker.mjs) (`654` lines)
  - `src/telemetry/`: [trace-writer.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/src/telemetry/trace-writer.mjs) (`867` lines)
  - `src/routing/`: [signals.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/src/routing/signals.mjs) (`239` lines), [router.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/src/routing/router.mjs) (`596` lines)
  - `src/commands/`: [control.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/src/commands/control.mjs) (`217` lines), [route-command.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/src/commands/route-command.mjs) (`211` lines), [receipt.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/src/commands/receipt.mjs) (`590` lines)
  - `src/plugin/`: [index.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/src/plugin/index.mjs) (`1,147` lines)
  - `evaluation/`: [replay.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/evaluation/replay.mjs) (`353` lines), [routed_pi_agent.py](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/evaluation/routed_pi_agent.py) (`142` lines)
- **Root, Audit & Interim Docs:** [README.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/README.md), [POLICY.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/POLICY.md), [DESIGN.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/DESIGN.md), [RESULTS.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/RESULTS.md), [HELDOUT.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/HELDOUT.md), [FAILURES.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/FAILURES.md), [CLAIMS.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/CLAIMS.md), [KNOWN_GAPS.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/KNOWN_GAPS.md), [MEMO.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/MEMO.md), [REPLAY.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/REPLAY.md), [PREDICTIONS.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/PREDICTIONS.md), [PROJECT_STATUS.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/PROJECT_STATUS.md), [docs/REQUIREMENTS_TRACEABILITY.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/REQUIREMENTS_TRACEABILITY.md), [docs/PI_1_8_0_EXTENSION_API_AUDIT.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/PI_1_8_0_EXTENSION_API_AUDIT.md), [docs/FINAL_ENVIRONMENT_READINESS.md](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/docs/FINAL_ENVIRONMENT_READINESS.md), `interim/*`, and `docs/reports/INTERIM_*.md`.
- **Test Execution:** Re-ran `node --test tests/*.test.mjs` (`62/62` passed; `npm test` blocked by Windows PowerShell execution policy on `npm.ps1`).

---

## 3. Official Challenge Requirements Summary

### 3.1 Delivery Challenge – Week 1 (HarborHome, Combined PDF pp. 1–8)
- **Task 1 (`20 pts` Business model understanding):** `<=180` words on business model + money-flow diagram/explanation + 3-row value-driver table (`Value driver | Who benefits | Measure | Why it matters`) + formula-driven calculation sheet (completed jobs, customer payments, `18%` revenue, `82%` payout, `CAD 5` variable cost, contribution before & after fixed ad spend, **weighted** avg job prices).
- **Task 2 (`25 pts` User understanding & journey):** Initial journey kept for comparison (assumptions marked); revised annotated journey (`Stage & user goal | Action / handoff | Friction or exception | Consequence & evidence ID`, `>=2` unsuccessful paths, selected vs. accepted mismatch); 3 story walkthroughs (`>=1` successful, `>=1` unsuccessful, citing `U01–U10`); `<=150` words summary of updates & unknowns.
- **Task 3 (`25 pts` shared w/ Task 4 — Funnel & friction):** 4-week aggregated stage counts, losses & step rates (previous stage denominator) + overall completion rate in sheet; 3 friction points table (`Service & transition | Loss: count / rate | User evidence | Business consequence | Confidence`); `<=120` words on why largest drop is not always best opportunity.
- **Task 4 (`25/20 pts` shared — Opportunities & uplift):** Compare 3 opportunities (`Opportunity | Who benefits | Evidence & likely value | Constraint / uncertainty | Rank`); model Low/Base/High additional completed jobs & incremental monthly gross contribution uplift for **top 2 opportunities** (capacity-aware via `P01–P03`, excluding historical ad spend & unknown build costs); `<=150` words selection & reply to CEO AI chatbot request (`S01`).
- **Task 5 (`20 pts` w/ T4 + `10 pts` Awareness w/ T2, T6 — Opportunity Brief):** `<=350` words one-page brief with 6 headings (`Recommendation`, `User problem`, `Evidence`, `Business value`, `Scope` w/ `>=2` out-of-scope items, `What we do not know` w/ 3 assumptions & verification); zero UI/architecture/build specs.
- **Task 6 (`10 pts` Awareness — AI review & pitch):** `>=1` AI weakness verified against workbook (record prompt, finding, source, decision) + `<=150` words retained/changed reflection + 2-min Friday pitch prep.
- **Submission Package (pp. 6, 8):** One Google Doc (Tasks 1–6 in order, explicit word counts on limited sections), both journey maps, linked Google Sheet (formulas), `anyone-can-view` access, submitted on **tenx** by Dec 10, 11:00 PM EAT.

### 3.2 Technical Challenge – Routed Harness (Standalone PDF pp. 1–26 / Combined pp. 9–33)
- **Interim (30%, due Wed 20:00/21:00 UTC):** Sim Hours copperline world + `>=3` admitted scenarios (`>=1` plugin-caused, `>=1` Pi/provider-caused), `interim/world/`, `interim/ADMISSION.md`, `interim/PLAYS.md`, `interim/SOURCES.md`, root `PREDICTIONS.md` (Brier-scored Saturday), Parrot interview.
- **Core Technical Requirements (`REQ-01`–`REQ-12`):** Pi model+effort router (not multi-harness); strict engine/policy separation (`policy/` readable by non-engineer with version, cost ceiling, latency target, sensitive-path floors immune to task text, step-up `>=2` signals + step-down, no-switch); `>=2` swappable engines (`>=1` non-LLM); stay-vs-switch economics logged pre-call and reconciled post-call; 2 routing levels (between-call + fresh-context sub-task); context integrity (drops cross-model thinking blocks, compaction = cache reset, zero non-subtask prefix rewrite); `/route`, disable command, end-of-task receipt w/ Config A estimate; JSONL traces; pinned Pi + Harbor adapter verification + reasoning-effort cache check.
- **Final (70%, due Sat 20:00/21:00 UTC):** Frozen tag + commit after Friday draw; `README.md`, `POLICY.md` + policy file, `DESIGN.md` (`<=2` pages), `HELDOUT.md` (20 SWE-rebench IDs unchanged), `runs/` (`A`, `B`, `Best`), `traces/` (JSONL), `REPLAY.md`, `RESULTS.md` (tuning `A`–`F` + held-out `A`, `B`, `Best` + 95% CIs + MDE + `>=5` injection tasks), `FAILURES.md` + Brier score, `CLAIMS.md` + `KNOWN_GAPS.md`, `MEMO.md` (`<=1` page).

---

## 4. Matrix A — HarborHome Delivery Challenge Assessment

| Requirement | Official Rubric Criterion | Evidence Location | Verification Performed | Status | Gap | Recommended Action |
|---|---|---|---|---|---|---|
| **Task 1: Business Model, Diagram, 3 Drivers & Performance Sheet** | Business model understanding (`20 pts`) | XLSX `Task 1 - Performance`; DOCX `1.1–1.2` | Recalculated all 12 weekly rows & 3 service totals against `TRP2_W1_HarborHome_Data.xlsx`; audited shared formulas & DOCX tables | **Partial** | Spreadsheet is 100% accurate & formula-driven; **DOCX `1.2` has `127`/`628` job typo** causing `$5` contribution error (`$9,713.40` vs `$9,708.40`), lacks money-flow visual diagram, lacks sheet hyperlink, omits word count (`134` words <= `180`). | Fix DOCX `1.2` (`128`, `629`, `32.82%`, `40.45%`, `$640`, `$3,145`, `$4,719.50`, `$13,888.40`, `$3,659.50`, `$9,708.40`); add money-flow diagram, word count, and Sheet URL. |
| **Task 2: Initial & Revised Journeys + 3 Walkthroughs** | User understanding & journey (`25 pts`) | DOCX `2.1–2.3` | Checked stages, handoffs, paths, `U01–U10` IDs, media count (`0` images), word count (`53` words <= `150`) | **Partial** | Covers `U01–U10`/`S03–S04`, unsuccessful paths, and Confirmed-vs-Accepted split; **however**, initial flow is an ASCII box, annotated table skips `Requests Started` & `Completed & Paid`, Walkthrough 1 blends `U02` & `U08` instead of distinct resident/provider stories, and word count isn't printed. | Add clean visual/annotated stages including `Requests Started` & `Completed & Paid`, keep 3 crisp walkthroughs with clear `U*` citations, and label word count. |
| **Task 3: 4-Wk Funnel Math, 3 Friction Points & Explanation** | Friction & value modeling (`25 pts`, w/ T4) | XLSX `Task 3 - Funnel`; DOCX `3.1–3.2` | Recalculated all 7 stages across 3 verticals & marketplace (`PASS`); compared DOCX table & friction callouts (`80` words <= `120`) | **Partial** | XLSX Task 3 is **100% exact**. **DOCX `3.1–3.2` has wrong Plumbing counts (`417`/`361` instead of `427`/`371`), wrong loss (`139`/`38.5%` instead of `149`/`40.2%`), wrong Electrical completed (`127` vs `128`), and cites unweighted `CAD 182.50` / `CAD 107.50`.** | Replace DOCX `3.1–3.2` numbers directly from verified XLSX `Task 3` (`427`, `371`, `149 lost / 40.2%`, `128`, weighted `CAD 182.64`, `CAD 107.58`). |
| **Task 4: Compare 3 Opportunities, Uplift Model (Top 2) & CEO Reply** | Friction & value (`25 pts`) + Framing (`20 pts`) | XLSX `Task 4 - Uplift`; DOCX `4.1–4.3` | Inspected XLSX selectors/formulas & DOCX Scenario table (`4.2`) | **Partial** | **Major mismatch:** XLSX models `2%/5%/10%` on `Total Marketplace` (`629` -> `+694.42`), while DOCX models `+2/+4/+7 jobs/wk` on **Plumbing only** at `CAD 185` (`+452.80`), omits **Low/Base/High for a 2nd opportunity**, omits Ranked 3-opportunity comparison table, and lacks dedicated `<=150`-word CEO response. | Expand `Task 4 - Uplift` & DOCX `4` to model **Top 2 opportunities** individually (constrained by `P01=8`, `P02=4`, `P03=20`) using weighted AOVs (`182.64`, `232.62`), add 3-row Rank table & `<=150`-word CEO reply; align DOCX and XLSX identically. |
| **Task 5: 1-Page Opportunity Brief (`<=350` words)** | Framing (`20 pts`) + Awareness (`10 pts`) | DOCX `5.1–5.2` | Counted heading words (`203` brief words), inspected section names & scope exclusions | **Partial** | Within `350` words (`203` in `5.2`), zero UI/code build, `>=2` out-of-scope items, 3 assumptions listed; **but** includes an extra unrequested `5.1 QFT` table (`135` words), splits into 10 custom headings instead of the required 6, cites stale `38.5%`/`CAD 185` stats, and omits word count. | Remove/relocate `5.1 QFT`, merge into exact 6 headings (`Recommendation`, `User problem`, `Evidence`, `Business value`, `Scope`, `What we do not know`), update stats to `40.2%` / `CAD 182.64` / matching Task 4 base uplift, state word count. |
| **Task 6: AI Critical Review + Friday 2-Min Pitch** | Awareness of Uncertainty & Ownership (`10 pts`) | DOCX `6.1–6.2` | Checked AI review table (`94` words), reflection (`39` words <= `150`), pitch (`203` words) | **Partial** | Catches AI chatbot volume trap & F04 fixed-ad-spend error; **but** omits actual AI prompt used, cites unweighted `107.50` / `182.50` in table rows, and pitch quotes `CAD 185` / `over CAD 450`. | Add exact AI prompt in `6.1`, fix AOV quotes (`107.58`, `182.64`), state reflection word count, update pitch numbers cleanly. |
| **Submission Format, Sharing & Tenx Portal** | Format & deadline compliance (pp. 6, 8) | Local `docs/harborhome-submission/`; Chrome/Tenx | Verified local `.docx` & `.xlsx`; Chrome DevTools blocked (`DevToolsActivePort` missing) | **Unverified** | Author says `Salem` (`verify`); `File` links in DOCX aren't live Google Sheet URLs; Google Drive `anyone-can-view` access and Tenx upload status are **unverified online**. | Upload/verify final Doc + Sheet in Google Drive with `anyone-can-view`, replace `File` placeholders with real Sheet URL, verify author name, and submit on Tenx before **11:00 PM EAT**. |

---

## 5. HarborHome Spreadsheet Calculation Verification

Every output cell in `HarborHome Week 1 Analytical Spreadsheet.xlsx` was audited against `TRP2_W1_HarborHome_Data.xlsx` (`Journey counts`, `Business facts`, `Provider capacity`). All figures in `Task 1 - Performance` and `Task 3 - Funnel` use live formulas with **zero hardcoded outputs** (`B2=0.18` and `F2=5.0` are the only model inputs on Task 1).

### 5.1 Task 1 & Task 3 Recalculation vs. Gemini/Spreadsheet vs. DOCX Report

| Metric | Recalculated Source Truth (`TRP2_W1_HarborHome_Data.xlsx`) | Analytical Spreadsheet (`XLSX`) | DOCX Report (`1.2` / `3.1`) | Match Verdict |
|---|---|---|---|---|
| **Plumbing Completed & Paid** | `34+35+38+39 = 146` | `146` | `146` | XLSX Pass / DOCX Pass |
| **Electrical Completed & Paid** | `30+31+33+34 = 128` | `128` | **`127` (ERROR)** | XLSX Pass / **DOCX Fail (-1)** |
| **Cleaning Completed & Paid** | `85+87+90+93 = 355` | `355` | `355` | XLSX Pass / DOCX Pass |
| **Total Completed & Paid** | **`629`** | **`629`** | **`628` (ERROR)** | XLSX Pass / **DOCX Fail (-1)** |
| **Total Completed-Job Value** | `CAD 94,630.00` (`26,665 + 29,775 + 38,190`) | `CAD 94,630.00` | `CAD 94,630.00` | Both Pass (DOCX value inconsistent w/ `127`) |
| **HarborHome Commission (18%)** | `CAD 17,033.40` | `CAD 17,033.40` | `CAD 17,033.40` | Both Pass |
| **Provider Payout (82%)** | `CAD 77,596.60` | `CAD 77,596.60` | Not shown in `1.2` table | XLSX Pass / DOCX Omitted from table |
| **Variable Costs (CAD 5/job)** | `629 * 5 = CAD 3,145.00` | `CAD 3,145.00` | **`CAD 3,140.00` (ERROR)** | XLSX Pass / **DOCX Fail (-$5)** |
| **Contribution Before Ads** | `17,033.40 - 3,145.00 = CAD 13,888.40` | `CAD 13,888.40` | **`CAD 13,893.40` (ERROR)** | XLSX Pass / **DOCX Fail (+$5)** |
| **Recorded Ad Spend** | `CAD 4,180.00` (`1,460 + 1,060 + 1,660`) | `CAD 4,180.00` | `CAD 4,180.00` | Both Pass |
| **Contribution After Ads** | `13,888.40 - 4,180.00 = CAD 9,708.40` | `CAD 9,708.40` | **`CAD 9,713.40` (ERROR)** | XLSX Pass / **DOCX Fail (+$5)** |
| **Weighted Avg — Plumbing** | `26,665 / 146 = CAD 182.6370 -> 182.64` | `CAD 182.64` | `182.50` (3.2) / `182.64` (6.1) / `185` (5.2) | XLSX Pass / **DOCX Inconsistent** |
| **Weighted Avg — Electrical** | `29,775 / 128 = CAD 232.6172 -> 232.62` | `CAD 232.62` | Not stated | XLSX Pass |
| **Weighted Avg — Cleaning** | `38,190 / 355 = CAD 107.5775 -> 107.58` | `CAD 107.58` | `CAD 107.50` (3.2, 6.1) | XLSX Pass / **DOCX Unweighted** |
| **Weighted Avg — Marketplace** | `94,630 / 629 = CAD 150.4452 -> 150.45` | `CAD 150.45` | Not stated | XLSX Pass |
| **Overall Completion Rate** | `629 / 1,555 = 40.4502%` (`40.5%` 1-dp) | `40.45%` | **`40.39%` (ERROR)** | XLSX Pass / **DOCX Fail** |
| **Plumbing Details & Quote** | `Details=427 (79.8%)`, `Quote=371 (86.9%)` | `427`, `371` | **`417 (77.9%)`, `361 (86.6%)` (ERROR)** | XLSX Pass / **DOCX Fail** |
| **Plumbing Quote → Time Loss** | `371 - 222 = 149 lost (40.2%)` | `149 lost (40.2%)` | **`139 lost (38.5%)` (ERROR)** | XLSX Pass / **DOCX Fail** |

### 5.2 Task 4 — Uplift & Assumptions Audit (`Task 4 - Uplift`)
- **Formula Hygiene:** All baseline economics link dynamically to `Task 1 - Performance!C22:I25` and `Provider capacity!C2:C4`. Capacity check formula (`(D22/4)<=INDEX(...)`) works dynamically for whichever vertical is selected in `B13`.
- **UNVERIFIED Assumptions Flagged Properly in Sheet:**
  - `B14 = 2%` (Low), `B15 = 5%` (Base), `B16 = 10%` (High) are **UNVERIFIED placeholders** (`Field guide!B11` explicitly states *"no validated uplift from any intervention"*).
  - `B17 = CAD 0.0` (Experiment Cost) is an **UNVERIFIED placeholder** (`F07` budgets one small discovery experiment next week without stating a CAD figure).
- **Structural Deficit vs. Official Task 4 Requirement:** The official brief (p. 5) requires Low/Base/High projections for the **top two opportunities**, whereas `Task 4 - Uplift` only displays one selector (`Total Marketplace` by default, yielding `+12.58 / +31.45 / +62.9` jobs and `CAD +277.77 / +694.42 / +1,388.84`), which is disconnected from the DOCX's Plumbing-only `+8 / +16 / +28` jobs (`CAD 185`).

---

## 6. HarborHome Written Report Review (`Executive Report.docx`)

- **Strengths:** Correct marketplace economics intuition (`S05` commission vs. GMV, `F04` fixed ad spend excluded from uplift), strong user-story grounding separating `Customer Confirmed` from `Provider Accepted` (`U04`, `U08`, `U09`, `S04`), sound strategic rejection of the CEO/Growth cleaning AI chatbot in favor of a small zero-code Plumbing photo + slot discovery test (`F07`), explicit risk/unknowns section (`P01` weekday-morning bias, rework unmeasured `S03`).
- **Critical Defects to Fix Before Submission:**
  1. Reconcile all wrong numbers against `HarborHome Week 1 Analytical Spreadsheet.xlsx` (`128` Electrical, `629` Total, `CAD 3,145` var cost, `CAD 9,708.40` net contrib after ads, `40.45%` completion, Plumbing `427`/`371` and `149 / 40.2%` loss, weighted AOVs `182.64` and `107.58`).
  2. Synchronize **Task 4** between the Sheet and the Report so both model the exact same Top 2 opportunities (Low/Base/High) using weighted AOVs and `P01–P03` weekly caps.
  3. Add visual diagrams (Money-Flow diagram in Task 1; Initial + Revised Journey maps in Task 2 with `Requests Started` and `Completed & Paid` stages), add word counts for every capped section (`T1 <=180`, `T2 <=150`, `T3 <=120`, `T4 CEO <=150`, `T5 <=350`, `T6 <=150`), standardize Task 5 to the exact 6 required headings (removing QFT table or moving to appendix), add the verbatim AI prompt in `6.1`, verify `Prepared By: Salem` vs. your submitting name, and replace `File` placeholders with the live Google Sheet URL.

---

## 7. Routed Harness Project Concept & Architecture

### 7.1 Verified End-to-End Runtime Data Flow (`src/` + `evaluation/`)
```text
Harbor `RoutedPiAgent` (evaluation/routed_pi_agent.py)
  └─ uploads `src/` + `config.json` -> passes `--extension /tmp/.../src/plugin/index.mjs`
       └─ Pi `before_agent_start` -> switches active model to virtual `routed/auto` (if autoSelectVirtualModel)
            └─ Per-LLM call: `pi.registerVirtualModel` -> `route(request, ctx)`
                 ├─ `extractStructuralContext(request.messages)` (excludes untrusted text from touchedPaths/blocks)
                 ├─ `coordinator.decide({ routingLevel: "between_call", ... })` (src/routing/router.mjs)
                 │    ├─ 1. Engine advice: `deterministic` OR `model_backed` (src/engines/*)
                 │    ├─ 2. Pre-call stay-vs-switch estimate: `estimateSwitchEconomics()` (src/economics/estimator.mjs)
                 │    ├─ 3. Authoritative policy gate: `evaluatePolicy()` (src/policy/enforcer.mjs)
                 │    ├─ 4. Context integrity & prefix guard: `prepareBetweenCallContext()` + `guardOutgoingPrefix()` (src/context/tracker.mjs)
                 │    └─ 5. Append `routing_decision` JSONL record (src/telemetry/trace-writer.mjs)
                 └─ `resolveAndVerifyPhysicalModel(ctx.modelRegistry, finalSelection)` -> returns `{ model, thinkingLevel, state }`
            ├─ Tool/Compaction hooks: `tool_execution_end` -> `signalTracker`; `session_compact` -> `contextTracker.recordCompaction()`
            ├─ `message_end` -> maps `msg.usage`, appends `actual_usage` JSONL, updates `cumulativeCostUsd`
            │                  [BUG: never calls contextTracker.recordCallCompleted()!]
            ├─ `agent_end` / `session_shutdown` -> `buildTaskReceipt()` + `formatReceiptSummary()` -> `receiptsDir`
            └─ Slash command `/route [off|on|receipt]` -> `formatRouteExplanation()` / `createRoutingControl()`
```

### 7.2 Documented vs. Implemented vs. Tested vs. Live-Verified Status
- **Implemented & Tested Offline (`62/62` with mocks/temp dirs):** Advisory `DecisionEngine` contract, both engines (`deterministic` & injected `model_backed`), `PolicyEnforcer` (floors, latency, cost ceiling, step-up `>=2` signals, step-down, no-switch, manual pin, injection isolation), `estimateSwitchEconomics`, `createContextTracker` + `createSubtaskContext` + `guardOutgoingPrefix`, append-only JSONL `createJsonlTraceWriter`, deterministic `replayTraceRecords`/`replayTraceFile`, `createRoutingCoordinator`, `/route` + `createRoutingControl` + `buildTaskReceipt`, and Pi/Harbor wrapper plumbing.
- **Implemented in Offline Core Only (Not Wired in Pi Plugin):** `subtask` fresh-context routing works in `router.mjs`, `context/tracker.mjs`, and `economics/estimator.mjs`, **but `src/plugin/index.mjs` only calls `routingLevel: "between_call"`**; `clean_turn` / `no_progress_turn` signals exist in `signals.mjs` **but are not emitted in `src/plugin/index.mjs`**.
- **Broken Link in Live Plugin (`src/plugin/index.mjs`):** `contextTracker.recordCallCompleted()` is never called in `message_end`, preventing warm incumbent cache transitions during multi-call Pi sessions.
- **Not Created / Not Executed Yet:** `policy/*.json`, real pricing catalog (`Prompt caching prices A/B`), live LLM calls, Harbor SWE-rebench tuning (`A`–`F`), Friday frozen tag/commit, 20-task `HELDOUT.md` draw, `A`/`B`/`Best` runs, real `runs/`/`traces/`/`receipts/`, 5-task injection test on SWE-rebench, and all evaluation reports (`RESULTS.md`, `REPLAY.md`, `FAILURES.md`, `CLAIMS.md`, `MEMO.md`).

---

## 8. Matrix B — Routed Harness Technical Assessment Matrix

| Requirement | Official Rubric Criterion | Evidence Location | Verification Performed | Status | Gap | Recommended Action |
|---|---|---|---|---|---|---|
| **`REQ-01/02/03`: Policy Separation & 2 Engines** | Policy and engines (`15%`, `C4`) | `src/engines/*`, `src/policy/*`, `POLICY.md`, `tests/policy-boundary.test.mjs`, `tests/engine-swap.test.mjs` | Inspected all source files; ran `15` boundary/swap tests (`PASS` offline) | **Partial** | Code enforces strict engine/policy split cleanly in tests; **however**, no concrete `policy/*.json` exists (`POLICY.md` has `[TBD]`), and `REQ-02` requires 1:1 match between `POLICY.md`, `policy/`, and code. | Author verified `policy/default.policy.json` (with version, pool, ceiling, latency, sensitive paths, thresholds) and align `POLICY.md` 1:1. |
| **`REQ-04`: Pre-Switch Pricing & Reconciliation** | Switch economics (`15%`, `C4`) | `src/economics/estimator.mjs`, `src/plugin/index.mjs`, `src/telemetry/trace-writer.mjs` | Inspected code & ran `9` economics + `10` trace tests (`PASS` offline) | **Partial** | Estimator refuses unknown rates/TTLs and separates estimates from billing; **but** (1) `message_end` in `index.mjs` never calls `recordCallCompleted()`, so live sessions treat stay cache as cold every turn; (2) no verified real provider pricing catalog committed; (3) `billingVerified` is hardcoded `false`. | Wire `contextTracker.recordCallCompleted()` in `src/plugin/index.mjs` `message_end`; commit sourced Anthropic/OpenAI pricing JSON (`Prompt caching prices A/B`). |
| **`REQ-05/06`: 2 Routing Levels & Context Integrity** | Context integrity (`10%`, `C4`) | `src/context/tracker.mjs`, `src/routing/router.mjs`, `src/plugin/index.mjs` | Inspected code & ran `10` context + `8` router tests (`PASS` offline) | **Partial** | Offline `subtask` isolation, thinking-block filtering, compaction cache reset, and prefix-purity guard work cleanly; **but** `src/plugin/index.mjs` never wires `subtask` tool/dispatch in Pi (`between_call` only), and live Pi `session_compact` firing with real providers is untested. | Add bounded `subtask` Pi tool/dispatcher in `src/plugin/index.mjs` calling `coordinator.decide({ routingLevel: "subtask", ... })`. |
| **`REQ-07`: Live Session Signals (Step-Up & Step-Down)** | Policy and engines (`15%`, `C4`) | `src/routing/signals.mjs`, `src/plugin/index.mjs`, `tests/routing-coordinator.test.mjs` | Inspected signal mapping & step-up/down code | **Partial** | `tool_execution_end` emits failed/passed commands/tests & repeated file edits; **but** `index.mjs` never hooks `turn_end` or emits `clean_turn` / `no_progress_turn`, stalling turn-stagnation escalation and clean-turn step-down recovery in live sessions. | Wire `turn_end` signal tracking in `src/plugin/index.mjs` for `clean_turn` and `no_progress_turn`. |
| **`REQ-08/09`: `/route`, Off-Switch, Receipts & JSONL Traces** | Explanation (`10%`, `C6`) + Traces | `src/commands/*`, `src/telemetry/*`, `src/plugin/index.mjs` | Inspected code & ran `16` command/receipt checks + `10` trace/replay checks | **Partial** | Plain `/route`, `/route off`, receipts w/ Config A estimate, and JSONL schema work offline; **but** no real `traces/` or `receipts/` exist on disk yet, `routing_decision` records lack direct `taskOutcome` linkage, and `/route` outputs haven't been captured from real Harbor runs. | Capture real run traces/receipts and ensure run-level `taskOutcome` links cleanly to `runs/` & `traces/`. |
| **`REQ-10/11/12`: Pinned Pi, Harbor, Next-Call Test & Effort Cache Check** | Context (`10%`), Economics (`15%`), Ownership (`5%`) | `evaluation/routed_pi_agent.py`, `docs/PI_1_8_0_EXTENSION_API_AUDIT.md`, `docs/FINAL_ENVIRONMENT_READINESS.md`, `README.md` | Verified wrapper source; noted `npm test` vs `node --test`; reviewed audit docs | **Partial** | Pi `1.8.0`, Harbor `0.28.0`, Docker container `jiti` extension load (`routed/auto`) verified without credentials; **but** live HTTP next-call model switch (`REQ-10`), Harbor real trial trace (`REQ-11`), effort-change caching (`REQ-12`), and updated `README.md` install/run commands are **not done**. | Execute 1 containerized credentialed smoke trial proving next-call model switch & effort-change cache behavior; update `README.md`. |
| **`FIN-01..07`: Pool, Tuning, Freeze, Held-Out `A`/`B`/`Best`, Replay & Injection** | Evaluation design / Results (`20%`, `C3`) | `HELDOUT.md`, `RESULTS.md`, `REPLAY.md`, `evaluation/replay.mjs` | Inspected files; checked `runs/`, `traces/`, `git log` (`0` commits) | **Missing** | **Zero** model pool/pricing, **zero** SWE-rebench tuning (`A`–`F`), **zero** Git commits/frozen tag, **zero** 20-task held-out runs (`HELDOUT.md` `[TBD]`), **zero** live 5-task injection traces, and `REPLAY.md` empty. | Finalize plugin+policy, run tuning set, tag frozen baseline before Friday draw, run `A`/`B`/`Best` on 20 held-out tasks + 5 injection tasks + policy replay. |
| **`FIN-08..13`: `DESIGN.md`, `FAILURES.md`, `CLAIMS.md`, `KNOWN_GAPS.md`, `MEMO.md`** | Failure prediction (`10%`), Claims (`15%`), Explanation (`10%`), Ownership (`5%`) | Root Markdown deliverables | Read all root docs in full | **Missing / Stale** | `README.md`, `POLICY.md`, `DESIGN.md`, `PROJECT_STATUS.md` still say `NOT STARTED` despite `src/` existing; `FAILURES.md`, `CLAIMS.md`, `MEMO.md` are empty templates. | Align `DESIGN.md` (`<=2 pp`) & `POLICY.md` to final code; complete `FAILURES.md`, `CLAIMS.md`, `KNOWN_GAPS.md`, and 1-page `MEMO.md` after runs. |
| **Interim Track (`30%`): Sim Hours World, 3 Scenarios, Plays & `PREDICTIONS.md`** | Realism (`35%`), Sealed (`25%`), Predictions (`15%`), Interview (`25%`) | `interim/scenarios/*`, `interim/ADMISSION.md`, `PLAYS.md`, `SOURCES.md`, `PREDICTIONS.md` | Historical artifact inspection only | **Organizer-managed; outside active final technical status** | Historical interim artifacts are preserved; this final technical report does not assess interim grading. | None for this final technical audit. |

---

## 9. Verified Tests and Implementation Evidence

- **Command Re-Executed:** `node --test tests/*.test.mjs` (on `2026-12-10`)
- **Exact Output Summary:** **`62` tests run, `62` passed, `0` failed, `0` skipped, `0` cancelled** (`duration_ms 522.1846`).
- **Scope Qualification (Mandatory Honesty Statement):** All `62` passing tests use **synthetic offline fixtures** (`synth-provider-alpha`, `synth-provider-beta`), mock Pi `ExtensionAPI`/`ModelRegistry` objects, and temporary filesystem directories. Zero tests execute real HTTP calls, real Harbor SWE-rebench benchmarks, or real provider billing/caching.

| Test File | Line Count | Verified Assertions (`node --test`) | Scope Covered |
|---|---|---|---|
| [tests/policy-boundary.test.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/tests/policy-boundary.test.mjs) | 396 | `7` cases PASS | Engine contract, allowlist rejection, sensitive-path floor immunity (`untrustedTaskText`), cost ceiling vs floor rejection, step-down blocking |
| [tests/engine-swap.test.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/tests/engine-swap.test.mjs) | 487 | `6` cases PASS | Deterministic non-LLM heuristic, dependency-injected `model_backed` adapter, malformed JSON fallback, engine interchangeability |
| [tests/economics-estimator.test.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/tests/economics-estimator.test.mjs) | 567 | `9` cases PASS | Warm stay vs cross-provider switch write premium, TTL expiry, compaction invalidation, explicit `"unknown"` on missing inputs |
| [tests/context-integrity.test.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/tests/context-integrity.test.mjs) | 440 | `10` cases PASS | Cross-model thinking-block drop without fabrication, compaction generation reset, sub-task isolation, between-call prefix-purity guard |
| [tests/trace-replay.test.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/tests/trace-replay.test.mjs) | 617 | `10` cases PASS | Append-only JSONL integrity, secret/untrusted-text rejection, linked `actual_usage`, deterministic read-only policy replay |
| [tests/routing-coordinator.test.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/tests/routing-coordinator.test.mjs) | 616 | `8` cases PASS | Full coordinator flow (`STAY`/`SWITCH_MODEL`/`CHANGE_EFFORT`/`DENY_SWITCH`/`REQUIRE_MORE_INFO`), `>=2` live signals, untrusted source rejection |
| [tests/commands-receipts.test.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/tests/commands-receipts.test.mjs) | 525 | `4` test blocks (`16` sub-checks) PASS | `/route` plain-language formatter, `/route off`/`on` control audit events, end-of-task receipt w/ Config A estimate |
| [tests/plugin-integration.test.mjs](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/tests/plugin-integration.test.mjs) | 662 | `8` test blocks PASS | Mock Pi `1.8.0` virtual model, auth checks, effort clamping/floor rejection, `/route` handler, JSONL traces, `replayTraceFile` |

---

## 10. Missing Requirements and Key Risks

1. **Critical — Live Cache Economics Defect (`src/plugin/index.mjs`):** Missing `contextTracker.recordCallCompleted()` in `message_end` causes `hasPriorCallOnCurrentModel` to stay `false`, mispricing warm stay calls as cold during real multi-turn runs.
2. **Critical — HarborHome Report Contradictions & Tonight's 11:00 PM EAT Deadline:** Submitting the current `.docx` unmodified exposes arithmetic mismatches (`628` vs `629`, `$9,713.40` vs `$9,708.40`, `417`/`361`/`139` vs `427`/`371`/`149`), unweighted AOV quotes, a complete Task 4 contradiction vs. the XLSX, and unverified Tenx/Google Drive `anyone-can-view` access.
3. **Critical — Missing Policy Config, Provider Pricing, and Live SWE-rebench Runs:** Without a concrete `policy/` file, verified pricing catalog, sub-task wiring, `clean_turn` signal wiring, and frozen Git baseline (`git commit` + tag), no real Harbor tuning or Friday held-out evaluation can run.
4. **High — Hard Gate Disqualification / Floor Caps in Routed Harness Rubric:** Stale `NOT STARTED` documentation (`README.md`, `POLICY.md`, `DESIGN.md`), undisclosed gaps missing from `KNOWN_GAPS.md`, or empty `PREDICTIONS.md` / `FAILURES.md` trigger automatic rubric caps.
5. **Medium — Host PowerShell Execution Policy:** `npm test` fails on Windows under `Restricted` policy (`npm.ps1`), though `node --test tests/*.test.mjs` passes directly (`README.md` should account for Linux/container vs. Windows execution).

---

## 11. Submission Readiness Assessment

| Deliverable Track | Overall Readiness | Ready Components | Blocking Reasons Not Ready |
|---|---|---|---|
| **HarborHome Delivery Challenge** (Due **Dec 10, 11:00 PM EAT**) | **NOT READY (High-Impact Fixes Required Tonight)** | `HarborHome Week 1 Analytical Spreadsheet.xlsx` Tasks `1` & `3` (`100%` accurate formulas) | XLSX Task `4` only models `Total Marketplace` (needs Top 2 opportunities); DOCX has wrong Task `1.2` & `3.1` figures, mismatched Task `4`, missing visual diagrams & word counts, leftover QFT table, `Salem` author name check, unverified Google Drive permissions & Tenx submission status. |
| **Routed Harness Interim** | **Organizer-managed; outside active final technical scope** | Interim scenario packages and dated historical records remain preserved | This verification report makes no interim grade or performance claim. |
| **Routed Harness Final** (Due **Saturday 20:00/21:00 UTC**) | **NOT READY (Core Code Tested Offline Only)** | Offline modular core (`src/`), Harbor/Pi adapters, `62/62` unit/integration tests | Missing `recordCallCompleted()` & `subtask`/`clean_turn` plugin wiring, missing `policy/*.json` & pricing JSON, zero Git commits/tags, zero live Harbor runs (`runs/`, `traces/`, `receipts/`, `HELDOUT.md`, `RESULTS.md`, `REPLAY.md`, `FAILURES.md`, `CLAIMS.md`, `MEMO.md`). |

---

## 12. Prioritized Next Actions (Strict Execution Order)

1. **[PRIORITY 1 — Immediate / Urgent for Tonight's 11:00 PM EAT Deadline] Fix HarborHome Report & Task 4 Alignment + Verify Google Drive / Tenx:**
   - First update **HarborHome** (do not touch Routed Harness until HarborHome is submitted tonight):
     - Add Top-2 Opportunity Low/Base/High modeling (`Plumbing` & `Electrical`) to `Task 4 - Uplift` in the spreadsheet using weighted AOVs (`182.64`, `232.62`) and capacity caps (`P01=8`, `P02=4`).
     - Correct all arithmetic errors in the DOCX (`128`, `629`, `40.45%`, `CAD 3,145.00`, `CAD 9,708.40`, `427`/`371`, `149 lost / 40.2%`, weighted AOVs `182.64` & `107.58`), align Task 4 exactly to the updated spreadsheet, add diagrams/word counts/prompt/`Anyone with the link: Viewer` Google Sheet URL, verify `Prepared By` name, and confirm Tenx submission before `11:00 PM EAT`.
2. **[PRIORITY 2 — Technical Bug Fixes] Patch `src/plugin/index.mjs` Integration Gaps:**
   - Call `runtime.coordinator.contextTracker.recordCallCompleted({ prefixTokens })` in `message_end`, hook `turn_end` to record `clean_turn`/`no_progress_turn` signals, and expose bounded fresh-context `subtask` routing in Pi.
3. **[PRIORITY 3 — Policy & Pricing Configuration] Lock Concrete `policy/` + Provider Pricing Catalog:**
   - Create a non-engineer-readable `policy/` JSON file + pricing catalog grounded in current Anthropic & OpenAI docs (`Prompt caching prices A/B`), aligned 1:1 with `POLICY.md`.
4. **[PRIORITY 4 — Live Pi/Harbor Verification & Tuning] Run Containerized Credentialed Verification + Reconcile Stale Docs:**
   - Verify live next-call `pi.setModel` switch, effort-change cache behavior, 5+ injection tests, and SWE-rebench tuning (`A`–`F`), then update `README.md`, `POLICY.md`, `DESIGN.md` (`<=2` pages), `PROJECT_STATUS.md`, and `KNOWN_GAPS.md`.
5. **[PRIORITY 5 — Freeze & Held-Out Evaluation] Commit, Push Frozen Tag Before Friday Draw, and Execute `A`/`B`/`Best`:**
   - Commit clean baseline on `main` (never uploading gitignored `docs/references/`), push frozen tag before Friday draw, run `A`/`B`/`Best` on the 20 held-out tasks in `HELDOUT.md`, and complete `REPLAY.md`, `RESULTS.md`, `FAILURES.md`, `CLAIMS.md`, and 1-page `MEMO.md`.
