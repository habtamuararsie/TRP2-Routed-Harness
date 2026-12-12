# Sim Hours Admission and Evaluation Evidence Recovery Report

**Recovery Date:** 2026-12-10  
**Target World:** `software/habtamuararsie-copperline-agent-platform@1.0.0` (`sha256:b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74`)  
**Scope:** Read-only recovery from local Antigravity transcripts, helper artifacts, Swan MCP schemas, and workspace files. No MCP writes, OAuth retries, submissions, or file mutations occurred.

---

## 1. Exact Evidence Found (By Source & Provenance Tier)

### Tier 1 — Direct Swan MCP Server Responses (Preserved in [transcript_full.jsonl](file:///C:/Users/habta/.gemini/antigravity/brain/d624398b-337b-48ac-84ae-7c71c554951d/.system_generated/logs/transcript_full.jsonl))
All direct server responses stop at `2026-12-09T06:33:04Z`. **No server-side scenario admission responses exist in the transcript.**

| Timestamp (UTC) | Transcript Line | Swan MCP Tool | Exact Returned State |
|---|---|---|---|
| `2026-12-09T02:01:07Z` | `L653` (`versions[2]`) | `world_save_draft` | Initial 4-component draft `sha256:64af835fd2b5f3e4b9e8744dbc3cc977e64d730c46eca37e6202f5a1e76f7e28` (`state: draft`, `v1.0.0`). |
| `2026-12-09T02:55:10Z` | `L553` | `attempt_status` | `{"attempts": []}` (zero scenario play attempts on MCP). |
| `2026-12-09T03:29:34Z` | `L653` (`versions[1]`) | `world_save_draft` | 5-component draft `sha256:468ddbe0870e58d5288a153efeebae24c1c5fdc16e0c8fff34c2cf4cf641fde5` (added `audit-log`). |
| `2026-12-09T06:24:12Z` | `L648` | `world_validate` | `ok: true`, `storable: true`, `issues: []`, `world_hash: sha256:b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74`. |
| `2026-12-09T06:25:06Z` | `L651` | `world_save_draft` | `created: true`, `stored_as: world.v2`, `hash: sha256:b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74`. |
| `2026-12-09T06:32:39Z` | `L660` | `content_versions` | Confirms `head_hash: null`, all 3 drafts `state: draft`. |
| `2026-12-09T06:33:04Z` | `L662` | `world_scenarios` | `{"scenarios": []}` (no scenarios saved on server at this timestamp). |
| `2026-12-09T07:35Z–07:40Z` | `L796`, `L797`, `L799` | `content_versions`, `world_graph` | Failed with HTTP `504 Gateway Time-out` (nginx / `mcp-remote`). |
| `2026-12-09T15:56Z` | `L1498` | MCP OAuth / `admission_run` | Blocked by platform maintenance (`invalid_scope: Client was not registered with scope queues.manage`); MCP scenario authoring/admission could not run. |

### Tier 2 — Contemporaneous User Statements Reporting Web UI Observations (`USER_EXPLICIT`)
Because MCP admission/queues were blocked, scenario uploads happened via the Sim Hours browser UI (`Import & check`). The transcript captures exact platform outputs pasted by the user:

| Timestamp (UTC) | Line | Reported UI Observation |
|---|---|---|
| `2026-12-09T16:27Z–17:59Z` | `L1666`, `L1682`, `L1708`, `L1723`, `L1732` | Live compiler & admission errors pasted for `silent-floor-drop` (`schema.string_pattern_mismatch`, `component_state` params, `clean_world_shows_symptom`), each fixed locally and repacked (`18:09:20Z`). |
| `2026-12-09T18:18:11Z` | `L1786` | *"The `silent-floor-drop` scenario has successfully passed Sim Hours admission. The project currently has **1 of 3 scenarios admitted**."* |
| `2026-12-09T18:34:57Z` | `L1818` | Live compile error pasted for `provider-usage-mismatch` (`personas[0].card.saw: reporter_cannot_describe`); fixed and repacked `18:35:57Z`. |
| `2026-12-09T19:24:25Z` | `L1862` | *"Scenario 1 `silent-floor-drop`: ADMITTED. Scenario 2 `provider-usage-mismatch`: ADMITTED. Scenario 3 `fallback-ignores-floor`: rejected."* |
| `2026-12-09T19:30:46Z` | `L1879` | Full UI checklist pasted: `World compilation: PASS`, `Software domain: PASS`, `Observability: PASS`, `Components: 6/6 PASS`, `Admitted scenarios: 2/3`, `Sealed halves: 2/2 PASS`, `Submit is locked only because one admitted scenario is missing.` |
| `2026-12-09T19:46:11Z` | `L1977` | Live compile error pasted for `compound-schema-drift` (`brief.fields: brief_vague`); fixed and repacked at `19:48:55Z` (`L2006`). |
| `2026-12-10T09:08:14Z` | `L2137` | *"Our Interim submission was submitted on December 9, 2026, and received a reported grade of 43/100. Three out of three scenarios were admitted."* |

### Tier 3 — Browser Subagent & Session History Check
- **Browser Subagent (`402536a0-6d34-42bc-ae4b-1d59ed2fb2cd`):** Spawned at `2026-12-09T07:29:51Z` (`L782`) to read the Sim Hours assignment UI. Returned at `07:30:28Z` (`L785`) with **`Unable to perform the browser inspection ... Could not find DevToolsActivePort ... No pages were accessed and no mutations occurred`**. Its separate brain directory is sandbox-isolated (`Access is denied`).
- **Helper Artifacts (`C:\Users\habta\.gemini\antigravity\brain\d624398b-...\`):** Contains `run_check.py`, `check_single.py`, `check_scen2.py`, `check_scen3.py`, `check_compound.py` (`2026-12-09T16:15Z–19:36Z`) used strictly for local offline validation before manual upload; none store platform admission IDs or play logs.
- **Unrelated browser history:** Deliberately not inspected per restrictions.

---

## 2. Individual Admission vs. Shared Submission Architecture

Per Swan MCP documentation retrieved at `L201` (`docs/glossary.md`, anchor `project-assignment`) and `00-mcp-tools.md` (`L1518`), plus user checklist logs (`L1879`):
- **Scenarios were compiled and admitted INDIVIDUALLY:** Each ZIP was uploaded separately via `Import & check` (`admission_run`), validated against `software/habtamuararsie-copperline-agent-platform@1.0.0`, and counted toward the project (`0/3` -> `1/3` -> `2/3` -> `3/3`, while `fallback-ignores-floor` was individually rejected).
- **The overall Interim assignment was submitted THROUGH A SHARED PROJECT RECORD:** `Week 1 Interim: A World Where Routing Fails` is a `project` assignment (`swan.project.checks`). Completing all checklist gates (`1` world + `3` admitted scenarios + `3` sealed halves) unlocks **Submit**, creating an insert-only `project_submission` row (recording the world hash, scenario hashes, and checklist state — or auto-submitted at due time by `project.due_sweep`).

---

## 3. Scenario-to-Admission Mapping

| # | Scenario ID & Package | Local Build Cutoff (UTC) | Local Check (`check.py`) | Server Response in Logs | User-Reported Platform State |
|---|---|---|---|---|---|
| 1 | `habtamuararsie-silent-floor-drop` ([silent-floor-drop.zip](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/scenarios/silent-floor-drop.zip)) | `2026-12-09T18:09:20Z` | Ran via `check_single.py` / `check.py` (only `v1` catalog mismatch expected) | None (web UI upload) | **Reported ADMITTED** (`L1786`, `L1862`, `L1879`, `L2137`). Exact admission ID & upload timestamp **Missing locally**. |
| 2 | `habtamuararsie-provider-usage-mismatch` ([provider-usage-mismatch.zip](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/scenarios/provider-usage-mismatch.zip)) | `2026-12-09T18:35:57Z` | Ran before pack (`0` non-catalog errors) | None (web UI upload) | **Reported ADMITTED** (`L1862`, `L1879`, `L2137`). Exact admission ID & upload timestamp **Missing locally**. |
| 3 | `habtamuararsie-compound-schema-drift` ([compound-schema-drift.zip](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/scenarios/compound-schema-drift.zip)) | `2026-12-09T19:48:55Z` | Verified `50` catalog errors only, `0` schema/leak errors (`L2001`) | None (web UI upload) | **Reported ADMITTED (3/3)** (`L2137`). Exact upload timestamp (`19:49Z–20:00Z+`) & admission ID **Missing locally**. |
| *X* | `software/habtamuararsie-fallback-ignores-floor` ([fallback-ignores-floor.zip](file:///C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/scenarios/fallback-ignores-floor.zip)) | `2026-12-09T18:42:36Z` | Invalid against `model-router@1.0.0` | None | **Rejected (`L1862`)**; replaced by `compound-schema-drift`. |

---

## 4. Available Evaluation Evidence vs. Missing Records

- **Available locally:**
  - Server-side `world_validate`, `world_save_draft`, `content_versions`, and `world_graph` logs for `world.v2` (`sha256:b5fc4693...`) up to `2026-12-09T06:32:55Z`.
  - Complete ZIP packages and YAML sources (public, sealed, rubric) for all three admitted scenarios matching Dec 9 pre-deadline timestamps.
  - Contemporaneous user-pasted compiler errors and project checklist pass states (`L1666–L1977`).
- **Explicitly Missing locally (Does NOT exist in transcripts, workspace, or repo files):**
  1. **Admission IDs, admission job logs, and exact admission timestamps** for all three scenarios (`interim/ADMISSION.md` remains `NOT STARTED` / `NOT RUN`).
  2. **Baseline-agent play records, trajectories, and Sim Hours debrief scores** (`attempt_status` was `[]` at `02:55:10Z`; `interim/PLAYS.md` says `0 of 3 Scenarios Played`).
  3. **Human play logs or manual Sim Hours session transcripts.**
  4. **Project submission receipt / timestamp** (`project_submission` ID, whether `Submit` completed before `20:00Z` vs `21:00Z` or via `project.due_sweep`).
  5. **Original grade breakdown behind `43/100`**, evaluator comments, and **Parrot interview transcript** (`Realism 35%`, `Sealed half 25%`, `Predictions 15%`, `Interview 25%` sub-scores are all absent).
  6. **Post-`06:32:55Z` world state** (whether the UI showed a `draft` or published state after `06:32Z`).

---

## 5. Confidence and Limitations

- **High Confidence:** Exact `world.v2` draft JSON and `sha256:b5fc4693...` (`transcript_full.jsonl` L646–661), exact Dec 9 ZIP hashes/contents/timestamps (`silent-floor-drop`, `provider-usage-mismatch`, `compound-schema-drift`), individual-scenario vs. project-level submission mechanics (`L201`), and complete absence of play/grade breakdown logs locally.
- **Strict Limitation:** Aside from `world.v2` drafts (`<= 06:32:55Z`), **all post-`07:00Z` Sim Hours admissions and the `43/100` grade are known locally only through user statements (`L1786–L2137`), not direct server receipts**. Any regrade claim relying on official admission IDs, baseline plays, or rubric sub-scores requires pulling those records directly from the Sim Hours portal or program grader.

---

## 6. Recommended Next Step

**Open your Sim Hours project page (`Week 1 Interim: A World Where Routing Fails`) and scenario detail views in Chrome to export or screenshot the three scenario admission IDs/statuses, the baseline-agent play/debrief results, the `project_submission` timestamp, and any visible `43/100` rubric feedback before writing a regrade request or updating `interim/` files.**
