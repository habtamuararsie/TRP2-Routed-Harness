# TRP2 Interview Preparation - Evidence and Limits

**As of:** 2026-12-12. Routed Harness only. Use this guide to explain what is implemented and label what has only been simulated. Actual held-out decision records are unavailable, so five real-record walkthroughs are not supplied; a template appears at the end.

| # | Question | Defensible answer | Evidence / limitation |
|---:|---|---|---|
| 1 | Why is a router needed? | Task difficulty and risk vary during work; routing can allocate model/effort to the current call, but value must be measured against failures and cost. This project has not established savings yet. | `src/routing/router.mjs`; no `RESULTS.md` data |
| 2 | Why not route once per session? | Failures, test results and lack of progress can emerge during a session; decisions between calls can react to these events. | `src/plugin/index.mjs` lifecycle hooks and `src/routing/signals.mjs`; tested with mock events |
| 3 | Model routing vs harness routing? | Model routing chooses the model for a call. Harness routing chooses which agent/runtime executes a task. The design routes models within Pi; Harbor is the evaluation harness. | `DESIGN.md`, `evaluation/routed_pi_agent.py`; no real benchmark run |
| 4 | Why separate policy from engine? | Engines offer advice; policy is the deterministic authorization boundary. An engine error or hostile task text cannot lower the policy floor. | `src/engines/interface.mjs`, `src/policy/enforcer.mjs`, `tests/policy-boundary.test.mjs` |
| 5 | How do sensitive floors work? | The enforcer checks touched paths after engine advice and raises a lower recommendation or rejects execution if the required tier is unavailable/over budget. | `src/policy/enforcer.mjs`; hostile-text/floor tests; synthetic auth trace in `traces/gap004-pi180-auth-floor-20261211-1726.jsonl` |
| 6 | How can engines swap? | Both expose the shared recommendation interface; coordinator invokes the selected engine and then the same policy. Deterministic is non-LLM; model-backed takes an injected callback. | `src/engines/`; `tests/engine-swap.test.mjs`; no claim of live hosted engine |
| 7 | How does it decide stay or switch? | It computes estimated stay/switch cost, provides the engine advice to independent policy checks and can stay, switch, change effort, deny, or request more information. Unknown rates do not become zero. | `src/economics/estimator.mjs`, `src/policy/enforcer.mjs`, `src/routing/router.mjs`; synthetic tests |
| 8 | How do warm caches affect economics? | Same-provider reused prefix may use read pricing only when cache state is recent enough; another provider starts with a cold prefix estimate and may incur write premium. A predicted warm cache is not a guaranteed cache hit. | `src/economics/estimator.mjs`; TTL/write premium tests; no live hit data |
| 9 | Why compaction resets cache assumptions? | Compaction changes the prefix, so the old prefix's reuse assumption is invalidated. Code advances context generation and clears warmth. | `src/context/tracker.mjs`; compaction tests; live Pi compaction unverified |
| 10 | What changes when reasoning effort changes? | Pi may reset effort on a model set; the extension explicitly returns/sets policy-approved effort. Whether a provider cache survives an effort change depends on provider request prefix/settings and is not established for these Pi adapters. | `src/plugin/index.mjs`; mock tests; provider doc in runtime report; no observed cache behavior |
| 11 | What context does a subtask receive? | A written spec and explicitly selected inputs; parent history and thinking blocks are excluded by the context assembler. The current slash command only previews the route; it does not dispatch. | `src/context/tracker.mjs`; coordinator tests and plugin test 8b |
| 12 | How do step-up/down signals work? | Failures/repeated edits can trigger step-up; clean turns support step-down only after policy conditions/cooldown. Live plugin consumes tool and turn lifecycle events. | `src/routing/signals.mjs`, `src/policy/enforcer.mjs`, `src/plugin/index.mjs`; simulated event coverage |
| 13 | How do `/route` and `/route off` work? | `/route` explains the last decision in plain words. Off disables automatic routing and pins to configured selection while safety floors still apply; on restores routing subject to policy. | `src/commands/`; `tests/commands-receipts.test.mjs`; not captured in live session |
| 14 | How are receipts and traces generated? | Decisions append JSONL, actual usage is a separate linked event, and task receipt aggregates calls. Missing usage stays unavailable; Config A comparison is labelled estimate. | `src/telemetry/trace-writer.mjs`, `src/commands/receipt.mjs`; tests; current receipts diagnostic only |
| 15 | How is provider-reported usage reconciled? | Pi's input/cache-read/cache-write/output/cost fields are mapped when supplied and raw records are kept separate from estimates. No provider response has been observed, so there is no actual reconciliation result. | `src/plugin/index.mjs`, trace tests; no live provider usage |
| 16 | How was mid-run Pi model switching tested? | It has not been proven against the next real LLM HTTP call. Mock model registry tests verify adapter logic; prior Pi source/load inspection is not a runtime cutover test. | `tests/plugin-integration.test.mjs`; `docs/PI_1_8_0_EXTENSION_API_AUDIT.md` |
| 17 | How does Harbor load the plugin? | A custom Harbor Pi subclass uploads `src/` and config and passes `--extension` to the Pi CLI. Historical install-only checks prove Pi installed, not extension loaded. | `evaluation/routed_pi_agent.py`; no Harbor plugin-load trace in `runs/` |
| 18 | How are A/B/Best compared? | Same official held-out tasks: strongest pinned, cheapest pinned, and named routed configuration. The current task file is a placeholder; no comparisons exist. | `HELDOUT.md`, `RESULTS.md`; audit shows 0 rows |
| 19 | How are confidence intervals and detectable pass drops calculated? | Not yet calculated. They require paired per-task A vs Best outcomes and the predeclared analysis method. With only 20 tasks, uncertainty will be material. | No run data in `runs/`; do not quote a numeric CI/MDE |
| 20 | Where does Best do worse than A? | Unknown: Best and A have not run on held-out tasks. | `RESULTS.md` is a template |
| 21 | Which claims are weakest? | Any assertion of live provider behavior, Harbor extension loading, cache hits, saved cost, or success-rate change. Current evidence is code, unit tests and synthetic diagnostics. | `CLAIMS.md` and this audit |
| 22 | What remains unverified? | Pi next-call switch, provider dispatch/usage/cache, actual Harbor extension trace, official held-out draw/runs, Sim Hours plays/debriefs, frozen predictions, and submission. | `KNOWN_GAPS.md`, `docs/reports/TRP2_Runtime_and_Evaluation_Evidence.md` |
| 23 | What was discovered beyond requirements? | Two repository hygiene/evidence issues: the entire repository is uncommitted on an unborn branch, and older project-status/audit documents predate the present code and contain contradictory state. A no-credential diagnostic trace also shows a policy floor can recommend a synthetic target Pi cannot resolve, which correctly ends in unavailable dispatch rather than a fabricated success. | `git status`; `traces/gap004-pi180-auth-floor-20261211-1726.jsonl`; not a formal Ownership claim about production behavior |

## Decision-record walkthrough template

Use only actual held-out `Best` JSONL records after those exist. For each selected record, state:

1. Run/task ID and trace path.
2. Engine input signals and advice (model, effort, confidence).
3. Policy version and rule fired; whether a sensitive floor applied.
4. Stay and switch estimates, including prefix/cache assumptions and unknowns.
5. Intended and actual provider/model; if unavailable, say so.
6. Raw and normalized actual usage, or `unavailable` with reason.
7. Linked task outcome and receipt; distinguish estimates from actual cost.

No real held-out records are available as of this audit; do not substitute the GAP-004 synthetic diagnostic traces for those five examples.
