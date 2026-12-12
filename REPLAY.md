# Policy Replay — Diagnostic Traces

**Status:** This file preserves a historical account of an offline replay over two GAP-004 diagnostic traces. It is not an official SWE-rebench evaluation, provider result, or billed-cost measurement.

## Historical alternative-policy account

The earlier record described an in-memory replay using policy version `0.8.1-replay-stepdown-relaxed` against traces recorded under `0.8.0-plugin-fixture`. The single intended change was `minCleanTurns: 0`, `minCooldownTurns: 0`, and `requireEconomicPayback: false`, retaining the failure-signal block. A pre-replay prediction was recorded as 2026-12-12 06:03 EAT: the non-sensitive routine recommendation held at low effort would be allowed to step down to off, while the `auth/` decision would remain at tier 3/high. No dollar-impact prediction was made because one trace had unknown comparison cost and neither trace was billing evidence.

The exact alternative-policy object, command transcript, and generated replay report were not retained as files. The following table preserves what the earlier document reported; it is historical evidence, not independently reproducible verification from the current artifacts.

| Trace | Decisions | Previously reported change and outcome |
|---|---:|---|
| `traces/gap004-pi180-offline-20261211-1718.jsonl` | 1 | Model unchanged (`synth-beta-fast`); effort `low` to `off`; policy outcome `step_down_blocked` to `policy_accepted`. The earlier note said the prediction matched. Estimated cost impact unavailable; no actual usage. |
| `traces/gap004-pi180-auth-floor-20261211-1726.jsonl` | 1 | No change; remained `synth-alpha-strong`, `high`, with `sensitive_path_floor_enforced`. The earlier note said the prediction matched and the synthetic estimate had $0 delta; this is not actual savings or provider spend. |

The historical account reported 1 changed and 1 unchanged decision, no model changes, one effort change, and a model/effort selection counter change from 0 to 1. Aggregate dollar impact was unavailable because one estimate was unknown. The prediction-match statements have not been independently re-evaluated in this audit.

## Replay supported by the current CLI

`evaluation/replay-cli.mjs` accepts an existing JSONL trace and a policy JSON file. It re-evaluates recorded recommendations without rerunning the engine or calling a provider, and refuses to overwrite an existing output file.

From the repository root, the following commands replay each included trace under the checked-in policy. Run only if the output filenames do not already exist; choose unused output paths otherwise.

```powershell
npm.cmd run eval:replay -- --trace traces/gap004-pi180-offline-20261211-1718.jsonl --policy policy/policy.json --out replay-offline-baseline.json
npm.cmd run eval:replay -- --trace traces/gap004-pi180-auth-floor-20261211-1726.jsonl --policy policy/policy.json --out replay-auth-floor-baseline.json
```

These commands reproduce a replay under `policy/policy.json`; they do **not** reproduce the historical alternative-policy outcomes above. No replay command was run during this remediation.

## Limitations

The traces contain synthetic model/provider identifiers and unavailable actual usage. Replay does not rerun an engine, Pi, a provider, or a task. The historical note does not close FIN-07's need for replay over actual evaluation/held-out traces tied to task outcomes. The five official Week 1 Final SWE-rebench tasks remain **NOT RUN**.
