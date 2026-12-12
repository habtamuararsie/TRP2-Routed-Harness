# Routed Harness Policy

**Machine-readable policy:** [`policy/policy.json`](policy/policy.json), version `trp2-policy-1.0.0`  
**Pricing catalog:** [`policy/pricing-catalog.json`](policy/pricing-catalog.json), version `trp2-reference-pricing-2026-12-12`  
**Evaluation presets:** [`policy/evaluation-configs.json`](policy/evaluation-configs.json)  
**Status:** policy and reference pricing files validate locally. Provider registration, credentials, physical dispatch and Harbor execution still require runtime verification.

## Authority

Engines return advisory model/effort selections. `src/policy/enforcer.mjs` applies independent allowlist, cost, latency, path floor, step-up/down, routing-control and stay/switch protections after engine output. The deterministic engine requires no LLM. The model-backed engine uses an injected caller. Unknown projected or cumulative cost remains unknown and fails closed where the rule requires a known budget.

## Configured defaults

The policy permits Anthropic `claude-opus-5-5` (tier 3), OpenAI `gpt-6.2-sol` (tier 2), and Anthropic `claude-haiku-5-5` (tier 1). The fallback is GPT-6.2 Sol. Sensitive floors for `src/policy/`, `src/economics/`, `src/plugin/`, `auth/`, and `payments/` require Opus tier and `high` effort.

The $20 per-task ceiling, 120-second latency target, step-up/down thresholds, and one-cent minimum discretionary savings are initial operator-selected settings. They are configuration defaults, not values claimed to be prescribed by a provider or measured on live tasks. Review them before an authorized benchmark.

## Price and cache assumptions

Rates in the catalog are USD per million tokens, drawn from the linked official provider sources on the catalog version date. Pi's official release history supports Opus 5.5 and GPT-6.2 Sol; the Pi model registry references and Anthropic sources support Haiku 5.5. Opus 5.5 rates are $4 input, $20 output, $5 for 5-minute cache writes, and $0.20 cache reads. Haiku 5.5 is tiered at a 100,000-token prompt: $0.10/$0.50 input and $0.50/$2.50 output below/above the threshold, with matching provider cache-read/write tiers. GPT-6.2 Sol rates are $2 input, $10 output, $2.50 for 30-minute writes, and $0.10 cached input. The models use separate provider cache TTL and minimum-prefix settings.

These rates produce estimates only. The catalog does not establish the account's actual provider, region, discount, billing or runtime request settings. Cache retention across effort changes is `null` (unknown); estimates cannot assume a warm cache when that matters. Provider-reported usage and cost, when available, are stored separately and billing remains unverified without invoice reconciliation.

Sources:

- [Pi releases](https://github.com/earendil-works/pi/releases) and the [Pi Haiku model-registry reference](https://github.com/earendil-works/pi/issues/10753) for provider/model identifiers.
- [Anthropic model pricing](https://platform.claude.com/docs/en/about-claude/pricing) and [prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching).
- [OpenAI API pricing](https://developers.openai.com/api/docs/pricing) and [prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching).

## Evaluation presets

- **A:** strongest configured pool model, Opus 5.5, default effort `medium`; routing starts disabled and policy floors remain active.
- **B:** lowest reference-cost pool model, Claude Haiku 5.5, default effort `medium`; routing starts disabled and policy floors remain active.
- **Best:** deterministic Routed Harness with auto-routing enabled and independent policy enforcement.

The product does not contain the official task list or a frozen task provenance record. The runner therefore requires a versioned dataset, explicit reserved task IDs, and (for official held-out runs) a provenance hash and exactly 20 matching reserved task IDs. Smaller subsets cannot be reported as the official held-out evaluation.

## Verification boundary

The offline suite verifies policy decisions, unknown-cost safety, estimator logic, Pi adapter contracts, evaluation-manifest protections and report aggregation using test fixtures. It does not establish live provider execution, Harbor execution, successful coding tasks, measured savings, or held-out results. Do not run paid calls without authorization.
