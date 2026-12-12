# Observed Failures - The Routed Harness

**Status:** One diagnostic dispatch failure is recorded below. No Harbor benchmark or held-out task failure was observed because no task evaluation ran. The incident is not assigned an interim forecast outcome because `PREDICTIONS.md` is unfilled and has no verified freeze record.

## Failure index

| ID | Date (UTC) | Phase/config | Prediction mapping | Component | Severity/status | Summary |
|---|---|---|---|---|---|---|
| FAIL-PI-001 | 2026-12-11 14:33:49Z | GAP-004 Pi extension diagnostic; synthetic auth-floor fixture | Unscored; no frozen prediction. Mechanism is adjacent to the untrusted-text/floor scenario but not proven to be the same incident. | Pi physical model registry / synthetic fixture setup | Low; diagnostic run stopped safely | Policy raised advice to `synth-alpha-strong` / `high` for `auth/`; Pi registry did not contain that physical model. Actual usage and provider call were unavailable; no provider dispatch/bill is evidenced. |
| FAIL-HARBOR-001 | 2026-12-12 | Controlled custom Harbor adapter trial | Unscored. | Harbor custom-agent startup / no-provider credentials | Low; controlled trial completed with no provider call | A custom trial without `--model` initially produced `ValueError: Model name must be in the format provider/model_name`. Re-running with `--model anthropic/claude-haiku-5-5` completed without exceptions and reported zero routing decisions, zero usage, and null cost. This is a missing-auth boundary, not a benchmark or provider failure. |

## Evidence and interpretation

- Controlled custom Harbor evidence:
  - `2026-12-12__17-24-21`: custom adapter trial errored because Harbor supplied no `provider/model_name`. This error is recorded in `exception.txt`.
  - `2026-12-12__17-29-42` and `2026-12-12__17-40-44`: reruns with `--model anthropic/claude-haiku-5-5` completed with zero exceptions.
  - The prompted rerun wrote an agent receipt with zero decisions and unavailable usage/cost. No provider call, task pass, cache measurement, or benchmark failure is claimed.

- Trace: `traces/gap004-pi180-auth-floor-20261211-1726.jsonl` (routing decision `gap004-pi180-auth-floor-20261211-1726-dec-0001`, followed by unavailable-usage event).
- Receipt: `receipts/gap004-pi180-auth-floor-20261211-1726-receipt.json` and `.txt`.
- The decision shows the intended policy behavior: engine advice was below the `auth/` floor and was adjusted to synthetic tier 3/high. The subsequent integration attempt could not resolve `synth-provider-alpha/synth-alpha-strong` from the Pi `ModelRegistry` and recorded usage unavailable.
- The trace is a diagnostic integration failure, not a held-out task, provider response, or verified production incident. Do not count it as a benchmark failure or provider failure.
- The other GAP-004 trace recorded no actual usage; its selection was held at the incumbent. It is not an observed task failure.
- Earlier development-test runs recorded 71 and 75 passed (the 75-test capture is preserved in `docs/reports/TRP2_Test_Run_Evidence_20261212.md`). A later full `npm.cmd test` run recorded 87 passed / 0 failed / 0 cancelled / 0 skipped / 0 todo; this remediation did not rerun the full suite. One earlier full-suite run during the cost-guard change caught a test expectation regression; the coordinator mapping was corrected before the passing run. These are software test events, not observed plugin runtime incidents.

## Prediction reconciliation

`PREDICTIONS.md` remains a placeholder, so no binary outcomes or Brier score can be computed without fabricating the forecast. The existing scenario identifiers also do not map one-to-one to `FAIL-PI-001`. No prediction was edited or retrospectively scored.

No A/B/Best failures, failed benchmark tasks, or unpredicted held-out incidents can be listed until official held-out runs exist.
