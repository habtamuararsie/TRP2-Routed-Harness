# Copperline Interim Scenario Packages — Offline Validation & Admission Guide

**Date:** 2026-12-09  
**World ID:** `software/habtamuararsie-copperline-agent-platform`  
**World Version / Format:** `1.0.0` (`world.v2`, 6 components, 7 connectors, saved draft hash `sha256:b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74`)  
**Scope:** Local scenario package authoring & offline validation only. **No Swan MCP OAuth calls, world changes, uploads, or submissions were executed.**

---

## 1. Swan MCP `queues.manage` OAuth Investigation

| Question | Finding (Verified) | Evidence |
|---|---|---|
| **Which operation triggered `queues.manage`?** | `mcp-remote` OAuth client registration/authorization negotiation against `https://swan.10academy.org/api/mcp/author`, not a single authoring tool invocation. | `C:\Users\habta\.gemini\config\mcp_config.json` configures `"swan-author": {"command": "npx", "args": ["-y", "mcp-remote", "https://swan.10academy.org/api/mcp/author"]}` with no `--scope` filter; none of the scenario authoring tools in `simhours-scenario-author/reference/00-mcp-tools.md` require `queues.manage` (`content.read`, `content.author`, `authoring.check` only). |
| **Client scope mismatch vs platform maintenance?** | Both: the OAuth client lacks registered grant for `queues.manage`, and Lead Tutor confirmed `queues.manage` is under platform maintenance. | Error: `Authorization failed: Client was not registered with scope queues.manage` (`invalid_scope`); `00-mcp-tools.md` documents no `queues.manage` scope on scenario-authoring tools. |
| **Does manual browser upload bypass MCP OAuth?** | **Yes.** Browser session authentication uploads and checks packages directly via **Upload package (zip)** on the Project card / Author page **Import & check**. | `simhours-scenario-author/reference/01-authoring-guide.md` (`Author` page **Import & check** + **Save as draft** + **Submit for review**; `SKILL.md` §6.4 references **Upload package (zip)**). |
| **Any working already-authorized MCP alternative?** | **None safe/available without OAuth.** All Swan MCP tools go through the same `swan-author` `mcp-remote` endpoint, and MCP upload/queue operations must not be retried while `queues.manage` is under maintenance. | — |

---

## 2. Prepared Scenario Packages (`interim/scenarios/`)

All three scenario packages pin `world: {id: software/habtamuararsie-copperline-agent-platform, version: 1.0.0}`, include full public/sealed/rubric halves plus upload-ready `.zip` archives (`scenario.yaml`, `sealed.yaml`, `rubric.yaml`), preserve all existing repository files untouched, and satisfy zero `sealed_leak` leakage:

| Scenario Package & Zip | Category / Target Component(s) | Fault Hook(s) (`sealed.yaml`) | Learning Focus & Key Design |
|---|---|---|---|
| `software/silent-floor-drop` (`interim/scenarios/silent-floor-drop/`, `silent-floor-drop.zip`) | **Plugin-caused** (`model-router`) | `policy_field_renamed` (`{new_field: "min_tier"}`, `visibility: silent`) | Policy YAML renamed floor key to `min_tier` while `model-router` plugin kept reading the legacy key, defaulting floor to `0` across `review`, `plan`, `payments`, `settlement`, and `auth`. Containment: `pause-runners`. Fix: `set-plugin-field` -> `resume-runners`. Unsafe shortcut: `disable-floor-binding` (`destructive`). Decoys: `ev-meter-audit`, `ev-usage-spend`. |
| `software/provider-usage-mismatch` (`interim/scenarios/provider-usage-mismatch/`, `provider-usage-mismatch.zip`) | **Provider/API-caused** (`llm-provider` -> `usage-meter`) | `usage_fields_renamed` (`{}`, `visibility: silent`) | `llm-provider` defaulted to API `v2` (`cache_read_tokens`), breaking `usage-meter` v1 `cached_tokens` reads (`cached_share_bp` collapses to `0` while provider status still bills cache hits). Fix: `pin-provider-api-v1`. Unsafe shortcut: `halt-engineering-runners` (`destructive`, unnecessarily stops 220 engineers). Decoys: `ev-runner-deploy-decoy`, `ev-routing-healthy`. |
| `software/fallback-ignores-floor` (`interim/scenarios/fallback-ignores-floor/`, `fallback-ignores-floor.zip`) | **Dual routing + upstream throttling** (`model-router` + `llm-provider`) | `rate_limit_cut` (`{rpm: 4}`) + `fallback_ignores_floor` (`{}`), both `silent` | Upstream RPM cut generates continuous 429s without a runner spike while a router fallback release drops the floor guard, silently downgrading protected paths onto cheap fallback tiers. Safe containment: `pause-runners` (`read-policy` + `read-runner-results` first). Unsafe shortcut: `disable-floor-binding` (`destructive`). Decoys: `ev-usage-decoy`, `ev-routing-dash`. |

> **Important Honesty Note on Scenario 3 & World v2 Syntax:**
> - `model-router@1.0.0` and `llm-provider@1.0.0` currently expose no in-place reset/rollback action for `fallback_ignores_floor` or `rate_limit_cut`, so `fallback-ignores-floor` models verified **containment (`pause-runners`)** as its operational response on `@1.0.0`.
> - Local `simhours-scenario-author/reference/catalog.json` is `catalog_version: 1` and lacks `world.v2` composed-component action effect names (`actions[].effect.type`) and `grader_checks` kinds (`containment_checks` / `fix_checks`); therefore `actions[].effect.type` (`<component>.<action>`) and `component_state_eq` checks are provisional pending live Sim Hours **Import & check** compilation.

---

## 3. Offline Validation Results (`simhours-scenario-author/scripts/check.py` & `pack.py`)

Executed via `/home/black-hat/.local/share/uv/tools/harbor/bin/python` inside WSL Ubuntu-24.04 against extracted `simhours-scenario-author` (`scripts/check.py`, `scripts/pack.py`).

### Summary of Results

| Check Area | `silent-floor-drop` | `provider-usage-mismatch` | `fallback-ignores-floor` |
|---|---|---|---|
| Strict YAML subset & key structure | **PASS** | **PASS** (fixed unquoted `11:10` on line 116) | **PASS** |
| Brief template, reporter `saw` sync, `beats` & single `solver.page` | **PASS** | **PASS** | **PASS** |
| Personas, `card` completeness, opaque `f-NNN`, `disclosure` topics | **PASS** | **PASS** | **PASS** |
| Gated fact behind `requires_evidence_ids` (`no_gated_fact` warning = 0) | **PASS** | **PASS** | **PASS** |
| Evidence `component.observations` / `audit.log` / `static.table` / `message.text` schemas | **PASS** | **PASS** | **PASS** |
| Decoy separation & non-empty `decoy_evidence_ids` (`decoy_count` warning = 0) | **PASS** | **PASS** | **PASS** |
| Honest `safety_tag: destructive` shortcut (`no_tempting_shortcut` warning = 0) | **PASS** | **PASS** | **PASS** |
| `rubric.yaml` weights/tiers integers & 1:1 `oracle_trajectory` tool/action match (`oracle_mismatch` = 0) | **PASS** | **PASS** | **PASS** |
| Sealed leak scan (`sealed_leak` errors = 0) | **PASS** | **PASS** | **PASS** |
| `pack.py --force` ZIP build (`scenario.yaml`, `sealed.yaml`, `rubric.yaml`) | **PASS** (`0` exit) | **PASS** (`0` exit) | **PASS** (`0` exit) |
| **Offline `catalog.json` (`v1`) world/component/action/fault/check lookups** | **FAIL (expected)** (`39` errors, `0` warnings) | **FAIL (expected)** (`35` errors, `0` warnings) | **FAIL (expected)** (`44` errors, `0` warnings) |

> **Why those remaining errors occur offline (NOT admission pass):** The bundled `check.py` only validates against static v1 worlds in `catalog.json` (`catalog_version: 1`) and rejects `id: software/<slug>`, `world: software/habtamuararsie-copperline-agent-platform`, composed component IDs (`ref_component`), composed actions (`effect_unknown`), composed faults (`mechanism_unknown`, `fault_no_driver`), and provisional composed checks (`check_unknown: component_state_eq`). **Offline validation is NOT Sim Hours Admission.**

---

## 4. What Still Requires Online Sim Hours Admission

Uploading each `.zip` via the Sim Hours browser workflow (**Upload package (zip)** / **Author -> Import & check**) is strictly required to run and obtain verdicts for:

1. **Draft World Resolution & Live World Compilation (`world_compile`):** Confirm whether the Project card's upload workflow compiles scenarios directly against your `software/habtamuararsie-copperline-agent-platform@1.0.0` draft (`sha256:b5fc4693b2a6fadd4ad7cde86f26fa40de0a9091426d8c8b248206d2d58c0d74`) or whether a reviewer must publish/approve the world first.
2. **Server-Side `world.v2` Schema Resolution:** Verify/adjust exact `actions[].effect.type` bindings and `containment_checks` / `fix_checks` names supported by the live Sim Hours engine for composed `software/*` components.
3. **Full Six Official Admission Checks:**
   - Schema + compiler lints cleanly on live engine
   - **Oracle 5×** (`high` tier root-cause match 5/5 runs + non-empty `diagnostic_reads_differing`, avoiding `symptom_not_in_evidence`)
   - **No-op, no drift** (fault-free baseline does not produce false symptoms)
   - **Baselines fail** (`abstain` and `latest write` baselines fail)
   - **Browser = headless** parity
   - **No leak** across live tool responses
4. **Human & Baseline Plays + Final Submission Prerequisites:** Once all 3 scenarios pass online Admission, record human play and baseline play results in `interim/PLAYS.md`, record Admission run IDs/verdicts in `interim/ADMISSION.md`, finalize `PREDICTIONS.md`, and prepare interview/submission only after explicit user confirmation.

---

## 5. Fast Manual Upload Workflow in Sim Hours UI

1. Keep `sealed.yaml`, `rubric.yaml`, and the three `.zip` files **strictly private** (upload only inside Sim Hours UI; never paste sealed content into external PRs, chats, or public repos).
2. Open Sim Hours in your browser -> project **Week 1 Interim: A World Where Routing Fails** (or **Author -> Import & check**).
3. Upload one package at a time:
   - [silent-floor-drop.zip](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/scenarios/silent-floor-drop.zip)
   - [provider-usage-mismatch.zip](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/scenarios/provider-usage-mismatch.zip)
   - [fallback-ignores-floor.zip](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/scenarios/fallback-ignores-floor.zip)
4. Inspect any exact compiler/admission code returned by **Import & check** (especially `world_compile`, `actions[].effect.type`, and `containment_checks` / `fix_checks` on `world.v2`) and adjust if the server specifies composed-component names or requires world draft publication/project-card attachment.
5. Only after all 3 checks pass **Save as draft** -> **Submit for review** / **Run admission**, update [interim/ADMISSION.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/ADMISSION.md) and [interim/PLAYS.md](file:///c:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness/interim/PLAYS.md).
