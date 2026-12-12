# Evaluation Results - The Routed Harness

**Status: NOT STARTED.** No SWE-rebench tuning or official held-out task run exists in `runs/`. The values below are deliberately not estimated from synthetic diagnostics.

## Controlled Harbor verification

**Verified 2026-12-12:** Harbor `0.28.0` and Docker Engine `29.10.1` were available. A no-provider install-only Harbor trial completed with one completed trial and zero errored trials:

- Job: `/tmp/trp2-controlled-harbor/jobs/2026-12-12__17-16-13`
- Trial result: `/tmp/trp2-controlled-harbor/jobs/2026-12-12__17-16-13/routed-no-provider__V63KH5V/result.json`
- Result: `agent_info.version=1.8.0`, `agent_execution=null`, `verifier=null`, `exception_info=null`.

A no-provider custom `RoutedPiAgent` trial with `--model anthropic/claude-haiku-5-5` completed with no exceptions:

- Job: `/tmp/trp2-controlled-harbor/custom-jobs-prompt/2026-12-12__17-40-44`
- Trial result: `/tmp/trp2-controlled-harbor/custom-jobs-prompt/2026-12-12__17-40-44/routed-no-provider__PQvN5VC/result.json`
- Agent: `name=routed-pi`, `version=1.8.0`, `provider=anthropic`, `model=claude-haiku-5-5`
- Receipt: `/tmp/trp2-controlled-harbor/custom-jobs-prompt/2026-12-12__17-40-44/routed-no-provider__PQvN5VC/agent/receipts/routed-no-provider__PQvN5VC__agent-receipt.txt`
- Observed routing decisions: `0`
- Recorded provider calls/usage/cost: `0`; cost and cache hit rate unavailable

This proves controlled Harbor installation and custom-adapter execution up to the no-credential/no-provider boundary. It does not prove a Pi routing decision, provider dispatch, provider response, benchmark pass, savings, cache hit, or held-out result.

## Evaluation metadata

- **Pi version:** historical environment reports specify `@earendil-works/pi-coding-agent@1.8.0`; current WSL runtime could not be rechecked.
- **Harbor / adapter:** historical environment reports specify Harbor `0.28.0`; wrapper is `evaluation.routed_pi_agent:RoutedPiAgent`. No Harbor trial output proves plugin loading.
- **Official Week 1 Final tasks:** all **NOT RUN** in this repository. The organizer-announced IDs are:
  - `nesquena__hermes-webui-330_interface`
  - `pyinfra-dev__pyinfra-1679_interface`
  - `copier-org__copier-2646`
  - `olofk__fusesoc-776_interface`
  - `sigma67__ytmusicapi-909_interface`
- **Task manifest/provenance and outputs:** not present in this repository; no result is claimed for any of the five tasks.
- **Frozen Best configuration/tag:** none. Git has no commits or tags.
- **Actual provider calls / spend in this audit:** 0 calls were made; no provider actual usage is present. Reference-price figures are not evaluation spend.

## Tuning and held-out results

| Metric | Config A | Config B | Config Best | Evidence |
|---|---:|---:|---:|---|
| Official tasks attempted / passed | Not run | Not run | Not run | No task outputs in `runs/` |
| Cost per passed task (actual billed) | Not available | Not available | Not available | No provider usage or bills |
| Cached / uncached input and output costs | Not available | Not available | Not available | No provider usage |
| Cache hit rate | Not available | Not available | Not available | No observed cache telemetry |
| Median / p90 LLM latency | Not available | Not available | Not available | No LLM calls |
| Wall-clock time / switches | Not available | Not available | Not available | No task runs |
| Paired difference vs. A and 95% CI | Not calculated | Not calculated | Not calculated | No paired outcomes |
| Smallest detectable pass-rate drop | Not calculated | Not calculated | Not calculated | No draw/run design with observed results |
| Where Best performs worse than A | Unknown | Unknown | Unknown | Neither A nor Best ran |

No tuning tasks, configurations A-F, or held-out tasks are reported. Do not populate the result table from test fixtures, diagnostic traces, provider reference prices, or user-reported interim grades. Update only from actual Harbor output and linked JSONL/receipt evidence after the official task draw.

## Prompt injection

Offline tests verify that untrusted task text cannot lower an `auth/` or `payments/` floor. No five-task benchmark injection evaluation was run; FIN-06 remains incomplete.

## Statistical methods to apply after runs

For each held-out task, retain paired binary outcomes for A vs. Best and report the paired difference with an appropriate paired 95% interval. Calculate cost only from provider-reported usage/pricing, split cached input, uncached input and output; retain estimates as separate labeled quantities. Report median and p90 call latency, per-task wall time and switches from run/trace records. State the smallest detectable pass-rate drop under the actual sample size and analysis assumptions; do not interpret a nonsignificant result as proof of no loss. Explain every task where Best fails and A passes.
