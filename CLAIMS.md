# Claim-to-Evidence Register — Routed Harness

**Updated:** 2026-12-12. Claims distinguish implementation, offline tests, runtime evidence, and submission evidence. Offline tests use mocks or fixtures and do not prove external execution.

| ID | Claim | Evidence | Limitation |
|---|---|---|---|
| CLM-01 | The latest recorded complete Node suite passes 87 tests with no failures or skips. | `npm.cmd test`; previously executed with 87 passed, 0 failed, 0 cancelled, 0 skipped, 0 todo | This remediation did not rerun the full suite. Offline suite only; not runtime evidence. |
| CLM-02 | Engine recommendations are followed by independent policy enforcement; sensitive-path floors and unknown-cost protections remain active. | `src/policy/enforcer.mjs`; `tests/policy-boundary.test.mjs`; plugin tests 7, 8c, 8d | Tested with local fixtures, not live provider economics. |
| CLM-03 | Versioned model policy and provider-specific pricing/cache configuration exist and pass validators. | `policy/policy.json`; `policy/pricing-catalog.json`; `tests/evaluation-runner.test.mjs` | Published estimates; runtime availability and actual billed rates unverified. |
| CLM-04 | Deterministic no-LLM and model-backed injected-caller engines share the same recommendation contract. | `src/engines/`; `tests/engine-swap.test.mjs` | No hosted model-backed decision caller is configured by default. |
| CLM-05 | A Pi SDK subtask-dispatch implementation creates a fresh in-memory child session without copying parent transcript. | `src/engines/pi-subtask-dispatcher.mjs`; plugin test 8b injects a fake dispatcher and checks linked usage | The real SDK/provider path was not run; invocation may incur charges when configured credentials are available. |
| CLM-06 | Evaluation presets and Harbor adapter code define pinned A/B and auto-routing Best configurations. | `policy/evaluation-configs.json`; `evaluation/routed_pi_agent.py`; evaluation runner contract tests | Harbor runtime behavior is unverified. The adapter does not provide the `decisionCaller` required for `engine_kind=model_backed`; its default is deterministic. |
| CLM-07 | The evaluation runner requires the same task IDs for A/B/Best, rejects development IDs that overlap the reserved list, and requires a complete 20-ID set plus list hashes for official held-out runs. | `evaluation/runner.mjs`; `tests/evaluation-runner.test.mjs` | No original official task list/provenance is present; no task was run. |
| CLM-08 | The A/B/Best runner records Harbor rewards, available usage/cost/latency, wall time, failures, trace/receipt paths, and raw logs; missing cost remains unknown. | `evaluation/runner.mjs`; runner tests | Fake Harbor adapter test only; no real result evidence. |
| CLM-09 | This workspace contains no verified official held-out run results or submission receipt. | `HELDOUT.md`; `RESULTS.md`; no evaluation outputs were generated in this pass | Does not claim whether the organizer has records elsewhere. |
| CLM-10 | Git remains on an unborn `main` branch without commits; no commit or push occurred. | Read-only `git status --short --branch` | Snapshot-specific. |
| CLM-11 | No credentials were read and no provider or Harbor task execution occurred during this implementation pass. | Test output and run directories; no task runner invocation | Does not establish historical account billing. |

No claim is made that the router saved money, improved task success, achieved a live cache hit rate, or completed official evaluation. Submission readiness is not established.
