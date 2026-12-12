# TRP2 Routed Harness — Product Status

**Updated:** 2026-12-12 (Africa/Addis_Ababa)  
**Overall:** `PRODUCT IMPLEMENTED LOCALLY / OFFLINE TESTS PASS / RUNTIME AND SUBMISSION NOT VERIFIED`

## Implemented

- Pi virtual-model routing with deterministic no-LLM and injected model-backed engines, independent policy enforcement, sensitive-path floors, step-up/down rules, controls, and unknown-cost protection.
- Versioned policy and source-backed, provider-specific pricing/cache configuration in `policy/`; default runtime config in `routed-harness-config.json`.
- Fresh in-memory Pi SDK child-session dispatch for explicit `/route subtask <spec>`, with no parent-history copy and linked usage telemetry when returned.
- Harbor custom Pi agent adapter with pinned A/B baselines and Best routed mode.
- Paired A/B/Best Harbor runner, reserved-task protection, 20-ID official-heldout gate, result aggregation, trace/receipt discovery, and read-only replay CLI.
- Append-only decision/usage telemetry, receipts, and replay support remain in place.

## Current tests

- Focused evaluation runner: `node --test tests/evaluation-runner.test.mjs` — **3 passed, 0 failed**.
- Full offline suite: `npm.cmd test` — **79 passed, 0 failed, 0 skipped, 0 cancelled**, exit code 0, duration **1,219.0127 ms**.

These tests include mocks and fixtures. They do not verify live Pi SDK dispatch, provider billing, Harbor execution, or coding-task outcomes.

## Verification boundary

| Stage | Status | Evidence / blocker |
|---|---|---|
| Policy/pricing files | Implemented and schema-tested | `policy/policy.json`, `policy/pricing-catalog.json`; pricing is reference estimation, not account billing |
| Pi extension source | Implemented; mock-tested | `src/plugin/index.mjs`; no current live Pi load or next-call model switch |
| Subtask dispatcher | Implemented; injected-dispatch tested | `src/engines/pi-subtask-dispatcher.mjs`; no provider call was made |
| Harbor agent adapter | Implemented in source | `evaluation/routed_pi_agent.py`; no current Harbor trial or persisted task result |
| A/B/Best runner | Implemented; fake-adapter integration tested | `evaluation/runner.mjs`; official dataset, reserved IDs, and runtime configs still required |
| Official held-out evaluation | Not started | No authoritative task IDs/freeze provenance in the repository; runner requires all 20 IDs and reserved-set match |
| Submission | Not verified | No final submission receipt or final task results |

## External blockers

- Local Pi/Harbor/Docker commands were not available in this Windows shell. The previously recorded WSL check returned `Wsl/E_ACCESSDENIED`; no live runtime check was repeated here.
- Provider authentication and explicit authorization for any potentially billable dispatch are absent; no credentials were read and no provider calls were made.
- Official task IDs, original-list provenance, freeze instructions, and versioned SWE-rebench dataset selection are not present here.

## Preservation and repository state

Historical audit reports, traces, receipts, scenario packages, and ignored reference files were left in place. Git still has an unborn `main` branch with no commits; no commit, tag, push, reset, cleanup, freeze, or submission occurred. No file under `docs/references/` is tracked by Git.

**Readiness:** The local product and offline verification are complete for this implementation pass. Runtime integration and mandatory official evaluation evidence remain incomplete, so this is **not submission-ready**.
