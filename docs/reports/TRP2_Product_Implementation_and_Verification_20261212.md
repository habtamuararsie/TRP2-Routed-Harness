# TRP2 Routed Harness — Product Implementation and Verification

**Date:** 2026-12-12  
**Scope:** Implement the local product in the existing repository; no provider call, Harbor task, held-out run, submission, or Git-history operation was performed.

## Delivered

- A default Pi runtime config plus versioned, machine-readable policy and pricing files.
- A provider-specific pricing model including different Anthropic/OpenAI cache TTLs, minimum prefix lengths, and Haiku long-context tiers. Unknown cache preservation after effort change remains unknown.
- A Pi SDK child-session dispatcher wired to `/route subtask`. It requires a policy-approved model, checks local Pi availability/authentication, uses a fresh in-memory session, and records returned usage; missing cost or failed dispatch keeps cumulative cost unknown.
- Harbor runtime options for pinned A/B and auto-routed Best sessions.
- A paired A/B/Best runner that uses the same manifest IDs, records task/result/config hashes and wall time, retains Harbor logs, collects available results/traces/receipts, aggregates available metrics, and refuses to overwrite run directories.
- Held-out safeguards: development task IDs must be disjoint from the explicit reserved set. Official held-out mode requires 20 IDs, exact match to the separately reserved set, source-artifact hash metadata, and a verified hash over the ordered task ID list. This validates list integrity supplied to the runner; organizer authenticity still requires external evidence.
- A read-only policy replay CLI and updated operator documentation/status.

## Verification

Focused command:

```text
node --test tests/evaluation-runner.test.mjs
tests 3 | pass 3 | fail 0 | skipped 0 | cancelled 0 | duration 916.2162 ms
```

Full suite:

```text
npm.cmd test
> node --test tests/*.test.mjs
tests 79 | pass 79 | fail 0 | skipped 0 | cancelled 0 | exit 0 | duration 1,219.0127 ms
```

The suite covers existing routing, policy, economics, context, telemetry, receipts, replay, and Pi contracts plus policy/pricing validation, tiered pricing, subtask dispatch through an injected fake dispatcher, held-out manifest safeguards, and A/B/Best aggregation through a fake Harbor adapter. These are offline tests, not evidence of a provider response or Harbor coding-task result.

## Runtime and evaluation boundary

- Windows command discovery found no `pi`, `harbor`, `docker`, `python`, or `py` executable in PATH. The prior WSL check recorded `Wsl/E_ACCESSDENIED`; it was not repeated.
- No credential was read. No provider call, Pi child session, Harbor task, or benchmark was executed.
- Official task IDs, original held-out-list provenance, a freeze procedure, and authorized development tasks/dataset are still absent from this repository.
- Actual provider-reported usage/cost, invoice reconciliation, cache behavior, Pi model registration/authentication, Harbor task success, task transcripts, and official submission evidence remain runtime/submission verification work.

## Files changed

Product source and configuration:

- `src/economics/estimator.mjs` — provider long-context tier rates.
- `src/plugin/index.mjs` — runtime routing-disabled initialization and actual subtask dispatch/usage telemetry.
- `src/engines/pi-subtask-dispatcher.mjs` — isolated Pi SDK child session.
- `evaluation/routed_pi_agent.py` — A/B pinning and policy-control runtime options.
- `evaluation/runner.mjs` — paired Harbor A/B/Best execution and result aggregation.
- `evaluation/replay-cli.mjs` — writes non-overwriting policy replay output.
- `policy/policy.json`, `policy/pricing-catalog.json`, `policy/evaluation-configs.json`, `routed-harness-config.json` — versioned model/policy/evaluation/runtime configuration.
- `package.json` — runner and replay scripts.

Tests and operator documentation:

- `tests/evaluation-runner.test.mjs` — catalog, manifest-safety, and paired-runner contract tests.
- `tests/economics-estimator.test.mjs` — long-context tier test.
- `tests/plugin-integration.test.mjs` — subtask dispatch and actual-usage test.
- `POLICY.md`, `DESIGN.md`, `README.md`, `PROJECT_STATUS.md`, `KNOWN_GAPS.md`, `CLAIMS.md`, `EVIDENCE_MATRIX.md` — current configuration, operator workflow, and evidence levels.

Historical reports, scenario archives, traces, receipts, and original reference files were left untouched. No commit, push, tag, reset, cleanup, freeze, or submission occurred.

## Verdict

The routed harness product and reproducible evaluation infrastructure are implemented locally and pass the full offline suite. Pi/Harbor/provider runtime execution and official task evaluation remain incomplete; therefore, the project is **not ready for final submission**.
