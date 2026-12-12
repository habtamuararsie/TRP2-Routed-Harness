# TRP2 Runtime and Evaluation Evidence

**Audit date:** 2026-12-12 (Africa/Addis_Ababa)  
**Scope:** The Routed Harness only. No authentication, paid calls, provider dispatch, or changes to external systems were performed for this audit.

## Commands and observed results

| Command / inspection | Result | Evidence class and limitation |
|---|---|---|
| `node --test tests/plugin-integration.test.mjs` | 13 tests, 13 passed, 0 failed; 339.3385 ms | Focused offline test run. Mocks/synthetic data; no network/provider calls. |
| `node --test tests/*.test.mjs` | 75 tests, 75 passed, 0 failed, 0 skipped, 0 cancelled; 448.5034 ms | Latest full offline test run in `TRP2_Test_Run_Evidence_20261212.md`. Mocks/synthetic data; no network/provider calls. |
| `node evaluation/provider-pricing-audit.mjs` | JSON status `NOT_VERIFIED`, no pricing evidence, 0 actual calls/spend, 0 providers | Expected evidence gate; script ran and reported absent evidence. PowerShell child `$LASTEXITCODE` was 2. |
| `node evaluation/heldout-audit.mjs` | `NOT_READY`, 0 task rows, placeholders present, exact rows not verified | Expected evidence gate; script ran and correctly rejects the template. PowerShell child `$LASTEXITCODE` was 2. |
| `python evaluation/harbor-runtime-audit.py` | PowerShell: `python` is not recognized | This invocation did not execute the script. No conclusion about Docker from this failed invocation. |
| `wsl.exe -d Ubuntu-24.04 -- /home/black-hat/.npm-global/bin/pi --version` | WSL returns `Wsl/E_ACCESSDENIED` | Current shell cannot access WSL. It does not establish that Pi is absent or broken. Historical report states Pi 1.8.0; not reverified in this session. |
| `git -c safe.directory='C:/Users/habta/OneDrive/Documents/GitHub/TRP2-Routed-Harness' status --short --branch` | `## No commits yet on main`; all project files show `??` | Read-only Git inspection. No commits, branches beyond unborn main, tags, pushes, or freezes. Safe-directory option is command-local. |
| `git ... check-ignore -v docs/references/'The Delivery and Technical Challenge TRP2 week1.pdf'` | `.gitignore:31:/docs/references/` | Reference exclusion confirmed. `git ls-files` contains zero tracked paths. |

## Runtime state

- Historical local reports record Pi `@earendil-works/pi-coding-agent` 1.8.0, Harbor 0.28.0, and Pi installed in an isolated Harbor container with `install_only`. They explicitly do not show plugin execution, provider calls, or SWE-rebench results.
- The local `evaluation/routed_pi_agent.py` wrapper attaches `src/plugin/index.mjs` to Harbor. No actual trial output or plugin-load trace is present in `runs/`.
- `traces/` contains two diagnostic GAP-004 JSONL files. Each contains a routing decision followed by unavailable actual usage; one records an `auth/` policy-floor adjustment to a synthetic model. These are neither held-out traces nor evidence of provider dispatch.
- Three receipts exist, including the two GAP-004 receipts. They report synthetic/unavailable state; they are not graded task receipts.
- No provider calls or actual spend occurred in this audit. Historical repository statements also report no provider calls and $0 spend. The pricing audit found no evidence file, so the current workspace itself does not substantiate a cumulative bill statement beyond the inspected artifacts.

## Provider prices and cache references (static reference evidence)

Official pricing pages were checked on 2026-12-12. They establish published price schedules only; they do not establish Pi model availability, account access, real billing, or model performance.

| Candidate | Published standard input / output per MTok | Cache read / writes | Cache lifetime / caveat | Source |
|---|---:|---:|---|---|
| Anthropic Claude Haiku 5.5 | $0.10 / $0.50 up to 100K input; $0.50 / $2.50 above 100K | $0.01 read; $0.125 5-minute write; $0.20 1-hour write up to 100K; over-100K rates are $0.05 / $0.625 / $1 | Prompt cache 5 minutes default; 1-hour option is charged at higher write rate. Price depends on full request prompt length. | [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing), [prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) |
| OpenAI GPT-6.3 Astra (published API pricing name) | $8 / $40 standard | Search-indexed official pricing page shows cached input $0.40 and 30m/12h cache writes $10/$20 per MTok; confirm API model identifier and current pricing table directly before policy use | Prompt cache retention and exact request behavior are model/API-dependent; no observed cache hit. | [OpenAI API pricing](https://platform.openai.com/pricing), [prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching) |

The published base-token ratios are 80x for input and 80x for output, but the candidate identifiers are **not verified as selectable by Pi 1.8.0**, and no machine-readable policy catalog is created from them. Pricing search results may vary by tier/region/processing mode; these candidates do not close `FIN-01` or authorize paid use. Do not use these figures as actual evaluation cost.

Official docs also say Anthropic cache has a default 5-minute lifetime and that response generation time counts against it. OpenAI docs describe a 30-minute minimum lifetime for GPT-5.6+ and a 12-hour option in Responses API; a compatible longer-lived cache is not guaranteed to hit. OpenAI's doc states reasoning-effort changes can preserve an earlier prefix only with supported configuration updates; this is not evidence that Pi's provider adapters actually preserve it.

## Test scope and environment blockers

The current 75-test suite covers policy floors, engine swapping, synthetic economics, cache expiry/reset, context integrity, usage normalization, mock Pi lifecycle events, route controls, receipts, JSONL and replay. Integration assertions verify that missing projected/cumulative cost, including an unpriced failed retry, cannot authorize execution. A fake-clock test verifies TTL age is measured from prior request start. Tests do not establish a physical model selection, HTTP request, next-call model cutover, real provider usage, cache hit, Harbor plugin load, benchmark outcome, or hosted spend.

This execution environment has Node, but no `python`/`py` or PDF text utility in PowerShell. WSL launch returned access denied. The combined and standalone source PDFs and supplied authoring ZIPs are nonetheless present under `docs/references/`. Exact authority and page mapping were reconciled against the existing extracted `docs/REQUIREMENTS_TRACEABILITY.md`; this session could not independently re-extract/layout-inspect the PDF because Word COM failed with a missing logon session and Poppler/Python tools were unavailable.

## Exact external actions still needed

1. Restore authorized WSL/container access and run the Harbor runtime audit using the pinned environment.
2. Run a no-credential Harbor trial that demonstrably loads the extension and writes a trace; do not call a provider.
3. Run a controlled isolated Pi test that changes the routed model between calls with a safe mock/test provider or explicitly authorized credentials, and records actual next-call selection.
4. Check that intended model IDs are actually exposed by the installed Pi provider registry. Do not authenticate or make billable requests without explicit authorization.
5. Obtain official held-out IDs and freeze timing from the program. No task ID, result, or confidence interval can be generated before the official draw and actual runs.
6. Retrieve Sim Hours official admission/submission records and plays/debriefs, plus authoritative program/mentor guidance on the deadline discrepancy.
