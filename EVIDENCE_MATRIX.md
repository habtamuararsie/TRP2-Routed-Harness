# Evidence Matrix - The Routed Harness

**As of:** 2026-12-12 implementation pass. Labels are separate: DOCUMENTED, IMPLEMENTED, TESTED, RUNTIME VERIFIED, SUBMISSION VERIFIED. Mock/synthetic tests are not runtime evidence.

## Current exact checks

| Check | Result | Evidence class |
|---|---|---|
| Focused `node --test tests/evaluation-runner.test.mjs` | 3 passed, 0 failed; exit 0 | TESTED offline |
| Current `npm.cmd test` (`node --test tests/*.test.mjs`) | 79 passed, 0 failed, 0 skipped, 0 cancelled; exit 0; 1,219.0127 ms | TESTED offline; current implementation pass |
| `npm.cmd run audit:provider-pricing` | `NOT_VERIFIED`; no provider rows; audit invocation reports 0 calls/spend | Expected evidence gate (exit 2); does not verify actual project/task spend |
| `npm.cmd run audit:heldout` | `NOT_READY`; 0 task rows; placeholders present; exact rows not verified | Expected evidence gate (exit 2); official held-out list absent |
| Pi/Harbor/Docker runtime | No current executable found in Windows PATH; prior WSL launch returned `Wsl/E_ACCESSDENIED` | Runtime not verified; this is not evidence the tools are absent in WSL |
| Git | unborn `main`, 0 commits/tags/tracked paths; all project files untracked | Read-only hygiene check |
| Reference exclusion | `.gitignore` rule `/docs/references/` confirmed by `git check-ignore` | SUBMISSION hygiene verified; no tracked references |

## Core technical requirements

| Local trace IDs | Implementation evidence | Test evidence | Runtime/submission evidence | Status |
|---|---|---|---|---|
| REQ-01 | Virtual model `routed/auto`, `src/plugin/index.mjs` | Plugin mock suite | No live model response | IMPLEMENTED / TESTED |
| REQ-02 | `src/policy/enforcer.mjs`, `policy/policy.json`, `POLICY.md`; hostile text isolated and unknown cost fails closed | Policy tests 4c-4d; config validation in evaluation runner tests | Runtime model availability and live floor trial absent | IMPLEMENTED / TESTED |
| REQ-03 | Shared `src/engines/interface.mjs`, deterministic and injected model-backed | `engine-swap.test.mjs` | No hosted engine call | IMPLEMENTED / TESTED |
| REQ-04 | `src/economics/estimator.mjs`, coordinator candidate-call cost into policy, request-start TTL and trace usage separation | Economics, routing and usage tests | No actual provider usage/cache reconciliation | PARTIAL |
| REQ-05 | `src/context/`, `src/engines/pi-subtask-dispatcher.mjs`; fresh in-memory child dispatch and no parent-history copy | Context tests; plugin test 8b with injected dispatcher and usage trace | Live Pi SDK/provider subtask not run | IMPLEMENTED / TESTED; runtime partial |
| REQ-06 | Context tracker, thinking-block exclusion, compaction reset | Context/plugin tests | No live Pi compaction/switch observation | PARTIAL |
| REQ-07 | Structured command/test/edit and turn signals wired in plugin | Signals/coordinator/plugin tests | Only mocked events | PARTIAL |
| REQ-08 | `/route`, off/on and receipt modules | Commands/receipts tests | Diagnostic receipts only; no Harbor task receipt | PARTIAL |
| REQ-09 | Append-only JSONL decision/usage events and replay | Trace tests; 2 diagnostic trace files | Actual usage unavailable; no Best records | PARTIAL |
| REQ-10 | Pi extension source and historical Pi 1.8.0 records | Mock setModel tests | No next-real-call verification | PARTIAL |
| REQ-11 | `evaluation/routed_pi_agent.py` custom Harbor wrapper with pinned-run and Best runtime options | Runner contract tests and full suite | No actual Harbor plugin-load/task trace | IMPLEMENTED / TESTED; runtime partial |
| REQ-12 (advisory) | Discussion question, not an extra requirement; provider effort/cache docs | Synthetic estimator tests | No effort-change cache observation | Advisory evidence incomplete; not a mandatory gate |

## Interim, final evaluation and handoff requirements

| Local trace IDs | Current evidence | Status |
|---|---|---|
| Interim human-level component | Organizer-managed; interim scenario artifacts and dated reports remain preserved | Excluded from active final technical assessment |
| FIN-01 | Versioned provider-specific pricing, cache TTL, and long-context tiers in `policy/pricing-catalog.json` | PARTIAL |
| FIN-02..05 | A/B/Best runner implemented; no tuning task set, official held-out list, or benchmark runs | NOT STARTED / infrastructure implemented |
| FIN-06 | Unit tests cover floors; no five-task benchmark test | PARTIAL |
| FIN-07 | `REPLAY.md` records read-only replay over two diagnostic traces after a timestamped pre-replay prediction | PARTIAL; not actual evaluation traces |
| FIN-08 | `DESIGN.md`, `POLICY.md`, machine-readable policy and evaluation presets | IMPLEMENTED / TESTED; runtime evidence absent |
| FIN-09 | `FAILURES.md` records one diagnostic failure; no forecast/Brier score | PARTIAL |
| FIN-10 | `CLAIMS.md` and `KNOWN_GAPS.md` now disclose evidence levels | PARTIAL; no held-out claims |
| FIN-11 | `MEMO.md` gives a no-deployment recommendation and states metrics unknown | DOCUMENTED, not performance evidence |
| FIN-12..13 | No commit/tag/final submission or five Best trace interview | NOT STARTED |

## Evaluation claims and rubric bands

- **Supported today:** implementation and offline test claims in the rows above, versioned policy/pricing validation, and synthetic replay behavior.
- **Not supported:** savings, pass-rate improvement, actual cache-hit percentage, account spend, real Harbor task execution, held-out outcomes, or Brier score.
- Rubric scoring remains an evaluator decision; this matrix does not predict a score.
- **Interim assessment:** organizer-managed and outside this final technical evidence matrix. No interim grade or performance claim is made here.

## Security/repository hygiene

No credential/API call was used in this audit. `docs/references/` remains ignored; `git ls-files` is empty. The root is not frozen or submitted. Diagnostic traces/receipts contain synthetic or unavailable usage, not real billing evidence.
