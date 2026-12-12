# Known Gaps - The Routed Harness

**Last independently updated:** 2026-12-12. This list reflects repository evidence and current execution blockers. No gap is marked closed solely because code or a template exists.

## Platform and runtime

| ID | Gap | Current evidence | Consequence / next evidence |
|---|---|---|---|
| GAP-004 | Pi 1.8.0 extension load is recorded historically, but actual next-call model switching and live compaction behavior are unverified; current WSL call returns `Wsl/E_ACCESSDENIED`. | `docs/PI_1_8_0_EXTENSION_API_AUDIT.md`, current tool output | Restore isolated WSL/container; record exact Pi lifecycle and next-call selection with a safe non-billable test mechanism. |
| GAP-005 | Harbor 0.28.0 install-only check is reported historically; no Harbor trial has proven this extension loaded and persisted a trace. The Harbor audit could not run because `python` is unavailable in PowerShell. | `evaluation/routed_pi_agent.py`; no Harbor run outputs under `runs/` | Run Harbor 0.28.0 no-credential plugin-load trial in isolated Docker; keep install-only distinct from agent execution. |
| GAP-006 | **Implemented at source/config level:** model identifiers and provider-specific published rates/cache tiers are recorded. Runtime registry availability, account rates, actual cache policy, and observed cache behavior are not verified. | `policy/pricing-catalog.json`; `POLICY.md`; official Pi/provider references | Runtime check with Pi and account configuration; do not treat published estimate rates as actual billing. |
| GAP-007 | Model-backed engine is an injected caller adapter, not a configured hosted service. | `src/engines/model-backed-engine.mjs`, `src/plugin/index.mjs` | Keep naming honest; choose/configure caller only after provider and policy decisions. |
| GAP-008 | **Resolved at local configuration level:** versioned policy, path floors, thresholds, fallback, ceiling, and latency target are defined and schema-tested. Runtime measurement of latency and policy suitability still require evaluation. | `policy/policy.json`; `POLICY.md`; `tests/evaluation-runner.test.mjs` | Review operator-selected defaults before authorized benchmark; collect real latency evidence. |
| GAP-009 | Diagnostic JSONL exists, but no held-out Best records or task outcomes. | `src/telemetry/trace-writer.mjs`; `traces/` | Capture actual run-linked traces, including unavailable actual usage when applicable. |
| GAP-016 | **Implemented at source/test level:** `/route subtask` invokes the Pi SDK dispatcher using a fresh in-memory session and records actual usage when returned. Live SDK/provider dispatch has not been run. | `src/engines/pi-subtask-dispatcher.mjs`; `src/plugin/index.mjs`; plugin test 8b | Verify through Pi with explicit authorization before any potentially billable dispatch. |
| GAP-017 | `/route`/receipt implementation is tested with mocks; no authentic interactive Pi or task receipt from Harbor. | `src/commands/`; `receipts/` | Verify commands and receipt against a real no-credential run, then provider usage if authorized. |
| GAP-018 | Model change applying to the next actual Pi LLM call is unverified; a mock `setModel` assertion is not sufficient. | `tests/plugin-integration.test.mjs`; Pi API audit | Controlled isolated next-call test and trace. |

## Provider economics and evaluation

| ID | Gap | Current evidence | Consequence / next evidence |
|---|---|---|---|
| GAP-019 | Published rates in the configured pool have a greater than 3x spread, and policy/pricing identifiers are configured. Actual Pi account availability and task performance are not verified. | `policy/policy.json`; `policy/pricing-catalog.json`; `POLICY.md` | Runtime-selectability check and paired task evidence; no performance claim yet. |
| GAP-020 | No official held-out 20-task draw or exact unchanged IDs. | `HELDOUT.md`; heldout audit reports 0 rows | Receive the official draw only after the required freeze; do not substitute tasks. |
| GAP-021 | No tuning, A/B/Best held-out, or injection benchmark has run. Reproducible runner and result aggregation are implemented. | `evaluation/runner.mjs`; `policy/evaluation-configs.json`; `runs/` has no task output | Obtain authorized development set and official held-out provenance; cannot report benchmark outcomes yet. |
| GAP-022 | No policy replay report over actual evaluation traces. | replay module/tests exist; `REPLAY.md` template | Record a pre-replay prediction then replay actual Best traces. |
| GAP-023 | **Resolved:** PowerShell child `$LASTEXITCODE` is 2 for pricing and held-out evidence gates; the wrapper tool had reported 1. | Current PowerShell command result and script source | Retain both JSON status and child exit code when reporting. |
| GAP-024 | **Closed at code/test level:** missing/null projected cost, unknown cumulative usage, and failed retry attempts without billing now fail closed; estimator costs feed policy when known. | `src/policy/enforcer.mjs`, `src/routing/router.mjs`, `src/plugin/index.mjs`; policy/coordinator/plugin tests; current 75-test suite passed | No production config/pricing or live runtime verification. |
| GAP-030 | Provider failures have no provider-specific classification, health cooldown, retry budget, or automatic alternate-model fallback. | Pi retry is observed and failures are traced; no service-level health state exists. Failed retry cost is marked unknown. | Keep current behavior fail-closed. If runtime resilience is required, define bounded error-specific recovery only after confirming Pi ownership and TRP2 need; test auth/config failures as non-retryable. |
| GAP-031 | Cache reuse depends on provider-specific prefix stability and timing; tracker has no exact prompt/tool fingerprint, and multi-call horizon uses a warm-cache assumption without call-interval input. | Context tracker; economics horizon estimator; Anthropic cache docs | Keep estimates labeled; invalidate on known prefix changes and avoid unqualified horizon savings. Add provider-specific adapters only with verified runtime schema. |
| GAP-032 | Evaluation runner now repeats identical task IDs under A/B/Best, consumes Harbor reward/result files, preserves job logs/traces, and aggregates available measures. No real end-to-end task evidence exists. | `evaluation/runner.mjs`; `tests/evaluation-runner.test.mjs`; empty benchmark `runs/` | Provide authorized development tasks/dataset and runnable Harbor environment; full official held-out run still needs complete IDs and provenance. |

## Interim track

Interim human-level assessment is organizer-managed and excluded from active final technical blockers. Existing scenario artifacts, source evidence, and dated reports remain preserved; this active gap register does not assess interim grading or request historical records.

## Submission and repository

| ID | Gap | Current evidence | Consequence / next evidence |
|---|---|---|---|
| GAP-010 | No frozen tag or held-out list. | Git unborn `main`; `HELDOUT.md` placeholders | Mandatory evaluation cannot begin until authorized freeze and official draw. |
| GAP-026 | No commit, tag, or tracked path; current directory contains all files as untracked. | Read-only Git status; `git ls-files` = 0 | Preserve workspace; no commit/tag/push without explicit approval. |
| GAP-027 | README install/run commands were incomplete/unverified; command templates are now labelled as such. | `README.md` | Verify against Harbor 0.28.0 and Pi 1.8.0 before claiming reproducibility. |
| GAP-028 | Claims/failure/results/memo/replay artifacts cannot be completed with performance claims absent task runs. | Root deliverables and new audit reports | Keep no-result disclosures; fill only from actual runs. |
| GAP-029 | **Resolved:** controlling challenge PDFs were rendered/OCR'd (85 pages across the supplied PDFs) and relevant pages were visually reviewed; requirement mapping was reconciled against the saved extraction. | `%TEMP%/trp2_pdf_audit_20261212/`; `docs/reports/TRP2_Official_Challenge_Evidence_Audit.md`; current review in `docs/reports/TRP2_Consolidated_Forensic_Investigation_and_Remediation_20261212.md` | Keep the original ignored PDFs unchanged. WSL remains unavailable in the current shell, but that does not invalidate the saved extraction. |

## Security and evidence hygiene

- No API keys, secrets, or credentials were intentionally read or used in this audit; no provider API call/authentication was attempted.
- `.gitignore` still excludes `/docs/references/`, `.env*`, credential/auth JSON, PEM/key files. `git check-ignore` confirms the official PDF is excluded; `git ls-files` is empty.
- Local traces/receipts are diagnostic and synthetic/unavailable; no task outcomes or bills are claimed.
- `docs/harborhome-submission/` is a separate legacy folder. It was not included in the technical submission evidence or used to satisfy Routed Harness deliverables.
