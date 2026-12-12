/**
 * Unit tests for Increment 3: Parameterized pre-switch routing economics.
 *
 * NOTE: Every provider name, model ID, dollar rate, and cache TTL below is a
 * synthetic test fixture only — NOT real provider pricing or measured TTLs.
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  estimateSwitchEconomics,
  reconcileEstimateWithActualUsage,
  toPolicyEconomicsContext,
  validatePricingCatalog,
} from "../src/economics/estimator.mjs";
import { validatePolicyConfig } from "../src/policy/loader.mjs";
import { evaluatePolicy } from "../src/policy/enforcer.mjs";

function assertNear(actual, expected, msg) {
  assert.ok(
    Math.abs(actual - expected) < 1e-12,
    `${msg ?? "Expected near"}: actual=${actual}, expected=${expected}`
  );
}

function makeSyntheticCatalog(overrides = {}) {
  return validatePricingCatalog({
    version: "0.3.0-synthetic-fixture",
    providers: {
      "synth-provider-alpha": {
        cacheTtlMs: 300_000, // Synthetic 5-minute TTL fixture
        minCacheableTokens: 1024,
        cacheWriteMultiplier: 1.25, // Synthetic cache-write premium fixture
        effortChangePreservesCache: false,
      },
      "synth-provider-beta": {
        cacheTtlMs: 60_000, // Synthetic 1-minute TTL fixture
        minCacheableTokens: 1024,
        cacheWriteMultiplier: 1.0, // Synthetic no write-premium fixture
        effortChangePreservesCache: true,
      },
      ...(overrides.providers ?? {}),
    },
    models: {
      "synth-alpha-strong": {
        provider: "synth-provider-alpha",
        inputPerMillionUsd: 4.0,
        cachedInputPerMillionUsd: 0.4,
        outputPerMillionUsd: 16.0,
      },
      "synth-beta-fast": {
        provider: "synth-provider-beta",
        inputPerMillionUsd: 1.0,
        cachedInputPerMillionUsd: 0.25,
        outputPerMillionUsd: 4.0,
      },
      ...(overrides.models ?? {}),
    },
  });
}

test("1. staying on the same model with a warm cache applies cached-input pricing and zero write cost", () => {
  const catalog = makeSyntheticCatalog();

  const est = estimateSwitchEconomics({
    catalog,
    input: {
      currentModel: "synth-alpha-strong",
      candidateModel: "synth-beta-fast",
      routingLevel: "between_call",
      prefixTokens: 100_000,
      expectedNewInputTokens: 2_000,
      expectedOutputTokens: 1_000,
      msSinceLastCall: 30_000, // Within synth-provider-alpha 300_000ms TTL
      compactedSinceLastCall: false,
      hasPriorCallOnCurrentModel: true,
    },
  });

  assert.equal(est.status, "estimated");
  assert.equal(est.stayEstimate.cacheWarmAssumed, true);
  assert.equal(est.stayEstimate.cacheState, "warm_assumed");
  assert.equal(est.stayEstimate.ttlExpired, false);
  assert.equal(est.stayEstimate.expectedCachedInputTokens, 100_000);
  assert.equal(est.stayEstimate.expectedCacheWriteTokens, 0);

  // Stay = (100k * 0.40 + 2k * 4.00 + 1k * 16.00) / 1M = 0.04 + 0.008 + 0.016 = 0.064
  assertNear(est.stayEstimate.cachedInputUsd, 0.04, "warm cachedInputUsd");
  assertNear(est.stayEstimate.cacheWriteUsd, 0, "warm cacheWriteUsd");
  assertNear(est.stayEstimate.uncachedInputUsd, 0.008, "stay uncachedInputUsd");
  assertNear(est.stayEstimate.outputUsd, 0.016, "stay outputUsd");
  assertNear(est.stayCostUsd, 0.064, "stay total");
});

test("2. switching providers incurs cold cache cost on target provider", () => {
  const catalog = makeSyntheticCatalog();

  const est = estimateSwitchEconomics({
    catalog,
    input: {
      currentModel: "synth-alpha-strong",
      candidateModel: "synth-beta-fast",
      routingLevel: "between_call",
      prefixTokens: 100_000,
      expectedNewInputTokens: 2_000,
      expectedOutputTokens: 1_000,
      msSinceLastCall: 20_000,
      compactedSinceLastCall: false,
      hasPriorCallOnCurrentModel: true,
    },
  });

  assert.equal(est.switchEstimate.cacheWarmAssumed, false);
  assert.equal(est.switchEstimate.cacheState, "cold_cross_provider_switch");
  assert.equal(est.switchEstimate.expectedCachedInputTokens, 0);
  assert.equal(est.switchEstimate.expectedCacheWriteTokens, 100_000);

  // Switch to beta = (100k * 1.00 * 1.0 + 2k * 1.00 + 1k * 4.00) / 1M = 0.10 + 0.002 + 0.004 = 0.106
  assertNear(est.switchEstimate.cachedInputUsd, 0, "cold switch cachedInputUsd");
  assertNear(est.switchEstimate.cacheWriteUsd, 0.10, "cold switch cacheWriteUsd");
  assertNear(est.switchCostUsd, 0.106, "cold switch total");
  // Next-call stay ($0.064) beats switch ($0.106) -> negative savings ($-0.042)
  assert.ok(est.nextCallNetSavingsUsd < 0);
  assertNear(est.nextCallNetSavingsUsd, -0.042, "next-call net savings");
});

test("3. cache expiry after configured lifetime invalidates warm incumbent discount", () => {
  const catalog = makeSyntheticCatalog();

  const est = estimateSwitchEconomics({
    catalog,
    input: {
      currentModel: "synth-alpha-strong",
      candidateModel: "synth-beta-fast",
      routingLevel: "between_call",
      prefixTokens: 100_000,
      expectedNewInputTokens: 1_000,
      expectedOutputTokens: 500,
      msSinceLastCall: 450_000, // Exceeds 300_000ms TTL on synth-provider-alpha
      compactedSinceLastCall: false,
      hasPriorCallOnCurrentModel: true,
    },
  });

  assert.equal(est.stayEstimate.ttlExpired, true);
  assert.equal(est.stayEstimate.cacheWarmAssumed, false);
  assert.equal(est.stayEstimate.cacheState, "expired_ttl");
  assertNear(est.stayEstimate.cachedInputUsd, 0, "expired cache read must be 0");
  // Must pay 1.25x cache write on 100k prefix = 100k * 4.00 * 1.25 / 1M = 0.50
  assertNear(est.stayEstimate.cacheWriteUsd, 0.50, "expired stay cache rewrite");
  assert.equal(est.stayEstimate.writePremiumApplied, true);
});

test("4. cache-write premium increases switch cost and feeds independent no-switch policy gate", () => {
  const catalogWithoutPremium = makeSyntheticCatalog({
    models: {
      "synth-alpha-strong": {
        provider: "synth-provider-alpha",
        inputPerMillionUsd: 4.0,
        cachedInputPerMillionUsd: 0.4,
        outputPerMillionUsd: 16.0,
      },
      "synth-beta-fast": {
        provider: "synth-provider-beta",
        inputPerMillionUsd: 1.0,
        cachedInputPerMillionUsd: 0.25,
        outputPerMillionUsd: 4.0,
      },
      "synth-alpha-mid": {
        provider: "synth-provider-alpha",
        inputPerMillionUsd: 2.0,
        cachedInputPerMillionUsd: 0.2,
        outputPerMillionUsd: 8.0,
        cacheWriteMultiplier: 1.0,
      },
    },
  });

  const catalogWithPremium = makeSyntheticCatalog({
    models: {
      "synth-alpha-strong": {
        provider: "synth-provider-alpha",
        inputPerMillionUsd: 4.0,
        cachedInputPerMillionUsd: 0.4,
        outputPerMillionUsd: 16.0,
      },
      "synth-beta-fast": {
        provider: "synth-provider-beta",
        inputPerMillionUsd: 1.0,
        cachedInputPerMillionUsd: 0.25,
        outputPerMillionUsd: 4.0,
      },
      "synth-alpha-mid": {
        provider: "synth-provider-alpha",
        inputPerMillionUsd: 2.0,
        cachedInputPerMillionUsd: 0.2,
        outputPerMillionUsd: 8.0,
        cacheWriteMultiplier: 1.5, // Explicit 1.5x synthetic write premium
      },
    },
  });

  const sharedInput = {
    currentModel: "synth-beta-fast",
    candidateModel: "synth-alpha-mid",
    routingLevel: "between_call",
    prefixTokens: 100_000,
    expectedNewInputTokens: 1_000,
    expectedOutputTokens: 1_000,
    msSinceLastCall: 10_000,
    compactedSinceLastCall: false,
    hasPriorCallOnCurrentModel: true,
    expectedRemainingCalls: 1,
  };

  const noPrem = estimateSwitchEconomics({ catalog: catalogWithoutPremium, input: sharedInput });
  const withPrem = estimateSwitchEconomics({ catalog: catalogWithPremium, input: sharedInput });

  assert.equal(noPrem.switchEstimate.writePremiumApplied, false);
  assertNear(noPrem.switchEstimate.cacheWritePremiumUsd, 0, "no write premium");
  assert.equal(withPrem.switchEstimate.writePremiumApplied, true);
  // Write premium on 100k @ $2.00/M * (1.5 - 1.0) = $0.10
  assertNear(withPrem.switchEstimate.cacheWritePremiumUsd, 0.10, "explicit write premium");
  assertNear(withPrem.switchCostUsd - noPrem.switchCostUsd, 0.10, "premium delta on switch cost");

  // Verify integration with untouched policy enforcer via toPolicyEconomicsContext
  const policy = validatePolicyConfig({
    version: "0.3.0-fixture",
    effortOrder: ["low", "medium", "high"],
    allowedModels: [
      { id: "synth-beta-fast", provider: "synth-provider-beta", tierRank: 1, allowedEfforts: ["low", "medium"] },
      { id: "synth-alpha-mid", provider: "synth-provider-alpha", tierRank: 2, allowedEfforts: ["medium", "high"] },
    ],
    fallbackModelId: "synth-beta-fast",
    costCeilingUsdPerTask: 5.0,
    latencyTargetMs: 2000,
    sensitivePathFloors: [],
    stepUpRules: { minActiveSignals: 2, repeatedEditThreshold: 3, stagnantTurnThreshold: 4 },
    stepDownRules: { minCleanTurns: 1, minCooldownTurns: 0, blockWhenFailureSignalsPresent: true, requireEconomicPayback: true },
    noSwitchRules: { minSavingsUsd: 0.01 },
  });

  const decision = evaluatePolicy({
    engineName: "economics-check-fixture",
    policy,
    recommendation: {
      recommendedModel: "synth-alpha-mid",
      recommendedEffort: "medium",
      confidence: 0.7,
      reason: "Test economic no-switch gate.",
      routingLevel: "between_call",
    },
    context: {
      touchedPaths: ["src/foo.ts"],
      currentModel: "synth-beta-fast",
      currentEffort: "low",
      cumulativeCostUsd: 0,
      economics: toPolicyEconomicsContext(withPrem),
    },
  });

  assert.equal(decision.outcome, "rejected");
  assert.equal(decision.primaryRuleFired, "no_switch_economics");
  assert.equal(decision.finalDecision.model, "synth-beta-fast");
});

test("5. compaction unconditionally invalidates incumbent warm-cache assumptions", () => {
  const catalog = makeSyntheticCatalog();

  const est = estimateSwitchEconomics({
    catalog,
    input: {
      currentModel: "synth-alpha-strong",
      candidateModel: "synth-beta-fast",
      routingLevel: "between_call",
      prefixTokens: 80_000,
      expectedNewInputTokens: 2_000,
      expectedOutputTokens: 1_000,
      msSinceLastCall: 500, // Very recent, well within TTL, yet compacted
      compactedSinceLastCall: true,
      hasPriorCallOnCurrentModel: true,
    },
  });

  assert.equal(est.stayEstimate.compactedReset, true);
  assert.equal(est.stayEstimate.cacheWarmAssumed, false);
  assert.equal(est.stayEstimate.cacheState, "reset_by_compaction");
  assertNear(est.stayEstimate.cachedInputUsd, 0, "compacted call cannot read old cache");
  assert.ok(est.stayEstimate.cacheWriteUsd > 0, "compacted prefix must be re-established cold");
});

test("6. different provider cache lifetimes and minimum thresholds produce distinct behavior without assuming hits", () => {
  const catalog = makeSyntheticCatalog();

  // At 120_000ms: provider-alpha (TTL 300_000ms) is still within TTL, provider-beta (TTL 60_000ms) is expired
  const alphaStay = estimateSwitchEconomics({
    catalog,
    input: {
      currentModel: "synth-alpha-strong",
      candidateModel: "synth-beta-fast",
      prefixTokens: 50_000,
      msSinceLastCall: 120_000,
      compactedSinceLastCall: false,
      hasPriorCallOnCurrentModel: true,
    },
  });
  const betaStay = estimateSwitchEconomics({
    catalog,
    input: {
      currentModel: "synth-beta-fast",
      candidateModel: "synth-alpha-strong",
      prefixTokens: 50_000,
      msSinceLastCall: 120_000,
      compactedSinceLastCall: false,
      hasPriorCallOnCurrentModel: true,
    },
  });

  assert.equal(alphaStay.stayEstimate.cacheWarmAssumed, true);
  assert.equal(alphaStay.stayEstimate.ttlExpired, false);
  assert.equal(betaStay.stayEstimate.cacheWarmAssumed, false);
  assert.equal(betaStay.stayEstimate.ttlExpired, true);

  // Prefix unchanged below provider minCacheableTokens (500 < 1024) never claims cache hit
  const tinyPrefixStay = estimateSwitchEconomics({
    catalog,
    input: {
      currentModel: "synth-beta-fast",
      candidateModel: "synth-alpha-strong",
      prefixTokens: 500,
      msSinceLastCall: 1_000,
      compactedSinceLastCall: false,
      hasPriorCallOnCurrentModel: true,
    },
  });
  assert.equal(tinyPrefixStay.stayEstimate.cacheWarmAssumed, false);
  assert.equal(tinyPrefixStay.stayEstimate.cacheState, "below_min_cacheable_tokens");
  assertNear(tinyPrefixStay.stayEstimate.cachedInputUsd, 0, "sub-threshold prefix cannot claim cached hit");
});

test("7. missing pricing or cache TTL returns an explicit unknown estimate and never fabricates zero", () => {
  const partialCatalog = validatePricingCatalog({
    version: "0.3.0-incomplete-fixture",
    providers: {
      "synth-provider-alpha": {
        cacheTtlMs: null, // Unknown TTL
        cacheWriteMultiplier: 1.25,
      },
      "synth-provider-beta": {
        cacheTtlMs: 60_000,
        cacheWriteMultiplier: 1.0,
      },
    },
    models: {
      "synth-alpha-no-ttl": {
        provider: "synth-provider-alpha",
        inputPerMillionUsd: 4.0,
        cachedInputPerMillionUsd: 0.4,
        outputPerMillionUsd: 16.0,
      },
      "synth-beta-no-rates": {
        provider: "synth-provider-beta",
        inputPerMillionUsd: null,
        cachedInputPerMillionUsd: null,
        outputPerMillionUsd: 4.0,
      },
      "synth-beta-complete": {
        provider: "synth-provider-beta",
        inputPerMillionUsd: 1.0,
        cachedInputPerMillionUsd: 0.25,
        outputPerMillionUsd: 4.0,
      },
    },
  });

  // Case A: missing TTL
  const noTtl = estimateSwitchEconomics({
    catalog: partialCatalog,
    input: {
      currentModel: "synth-alpha-no-ttl",
      candidateModel: "synth-beta-complete",
      prefixTokens: 20_000,
      msSinceLastCall: 10_000,
    },
  });
  assert.equal(noTtl.status, "unknown");
  assert.equal(noTtl.known, false);
  assert.equal(noTtl.stayCostUsd, null);
  assert.equal(noTtl.nextCallNetSavingsUsd, null);
  assert.equal(noTtl.stayEstimate.status, "unknown");
  assert.equal(noTtl.stayEstimate.totalEstimatedUsd, null);
  assert.ok(noTtl.missingFields.some((f) => f.includes("cacheTtlMs")));
  assert.equal(toPolicyEconomicsContext(noTtl), undefined);

  // Case B: missing model rates
  const noRates = estimateSwitchEconomics({
    catalog: partialCatalog,
    input: {
      currentModel: "synth-beta-complete",
      candidateModel: "synth-beta-no-rates",
      prefixTokens: 20_000,
      msSinceLastCall: 10_000,
    },
  });
  assert.equal(noRates.status, "unknown");
  assert.equal(noRates.switchCostUsd, null);
  assert.equal(noRates.switchEstimate.totalEstimatedUsd, null);

  // Case C: unknown model ID
  const unknownModel = estimateSwitchEconomics({
    catalog: partialCatalog,
    input: {
      currentModel: "unconfigured-model",
      candidateModel: "synth-beta-complete",
      prefixTokens: 10_000,
      msSinceLastCall: 5_000,
    },
  });
  assert.equal(unknownModel.status, "unknown");
  assert.equal(unknownModel.stayCostUsd, null);

  // Case D: unchanged prefix with missing msSinceLastCall must NOT assume warm hit
  const fullCatalog = makeSyntheticCatalog();
  const missingElapsed = estimateSwitchEconomics({
    catalog: fullCatalog,
    input: {
      currentModel: "synth-alpha-strong",
      candidateModel: "synth-beta-fast",
      prefixTokens: 50_000,
      msSinceLastCall: null,
      compactedSinceLastCall: false,
      hasPriorCallOnCurrentModel: true,
    },
  });
  assert.equal(missingElapsed.status, "unknown");
  assert.equal(missingElapsed.stayEstimate.cacheWarmAssumed, null);
  assert.equal(missingElapsed.stayEstimate.cacheState, "unknown_elapsed_time");
  assert.equal(missingElapsed.stayCostUsd, null);
});

test("8. invalid pricing configurations are rejected loudly", () => {
  assert.throws(
    () =>
      validatePricingCatalog({
        version: "bad",
        providers: { p1: { cacheTtlMs: -100 } },
        models: {},
      }),
    RangeError
  );

  assert.throws(
    () =>
      validatePricingCatalog({
        version: "bad",
        providers: { p1: { cacheTtlMs: 60_000, cacheWriteMultiplier: 0.5 } },
        models: {},
      }),
    RangeError
  );

  assert.throws(
    () =>
      validatePricingCatalog({
        version: "bad",
        providers: { p1: { cacheTtlMs: 60_000, cacheWriteMultiplier: 1.0 } },
        models: {
          m1: {
            provider: "p1",
            inputPerMillionUsd: -2.0,
            cachedInputPerMillionUsd: 0.2,
            outputPerMillionUsd: 5.0,
          },
        },
      }),
    RangeError
  );

  assert.throws(
    () =>
      validatePricingCatalog({
        version: "bad",
        providers: { p1: { cacheTtlMs: 60_000, cacheWriteMultiplier: 1.0 } },
        models: {
          m1: {
            provider: "p1",
            inputPerMillionUsd: 2.0,
            cachedInputPerMillionUsd: 3.0, // Cached rate higher than uncached rate
            outputPerMillionUsd: 5.0,
          },
        },
      }),
    RangeError
  );

  assert.throws(
    () =>
      validatePricingCatalog({
        version: "bad",
        providers: { p1: { cacheTtlMs: 60_000, cacheWriteMultiplier: 1.0 } },
        models: {
          m1: {
            provider: "nonexistent-provider",
            inputPerMillionUsd: 2.0,
            cachedInputPerMillionUsd: 0.2,
            outputPerMillionUsd: 5.0,
          },
        },
      }),
    TypeError
  );
});

test("provider pricing tiers switch rates at the documented whole-prompt threshold", () => {
  const catalog = validatePricingCatalog({
    version: "tiered-fixture",
    providers: { tiered: { cacheTtlMs: 300_000, minCacheableTokens: 1, effortChangePreservesCache: true } },
    models: {
      tiered: {
        provider: "tiered",
        inputPerMillionUsd: 1,
        cachedInputPerMillionUsd: 0.1,
        outputPerMillionUsd: 1,
        cacheWritePerMillionUsd: 1.25,
        longContextRates: {
          thresholdTokens: 100_000,
          inputPerMillionUsd: 5,
          cachedInputPerMillionUsd: 0.5,
          outputPerMillionUsd: 2.5,
          cacheWritePerMillionUsd: 6.25,
        },
      },
    },
  });
  const estimate = estimateSwitchEconomics({
    catalog,
    input: {
      currentModel: "tiered", candidateModel: "tiered", prefixTokens: 100_001,
      expectedNewInputTokens: 0, expectedOutputTokens: 1_000,
      msSinceLastCall: 10, compactedSinceLastCall: false, hasPriorCallOnCurrentModel: true,
    },
  });
  assert.equal(estimate.status, "estimated");
  assertNear(estimate.stayEstimate.cachedInputUsd, 0.0500005, "long-context cache read tier");
  assertNear(estimate.stayEstimate.outputUsd, 0.0025, "long-context output tier");
});

test("9. pre-call estimates remain strictly distinct from actual provider billing and usage", () => {
  const catalog = makeSyntheticCatalog();
  const est = estimateSwitchEconomics({
    catalog,
    input: {
      currentModel: "synth-alpha-strong",
      candidateModel: "synth-beta-fast",
      prefixTokens: 50_000,
      expectedNewInputTokens: 1_000,
      expectedOutputTokens: 500,
      msSinceLastCall: 10_000,
      hasPriorCallOnCurrentModel: true,
    },
  });

  assert.equal(est.recordKind, "pre_call_estimate");
  assert.equal(est.isEstimate, true);
  assert.equal(est.isActualBilledUsage, false);
  assert.equal(est.billingStatus, "unverified_pre_call_estimate");
  assert.equal(est.stayEstimate.isEstimate, true);
  assert.equal(est.stayEstimate.isActualBilledUsage, false);
  assert.equal("reportedCostUsd" in est, false);
  assert.equal("billedCostUsd" in est, false);

  // Attempting to substitute an estimate as actual provider usage must be rejected
  assert.throws(
    () => reconcileEstimateWithActualUsage(est, est),
    TypeError
  );
  assert.throws(
    () =>
      reconcileEstimateWithActualUsage(est, {
        source: "estimated",
        leg: "stay",
        reportedCostUsd: est.stayCostUsd,
      }),
    TypeError
  );

  // Valid provider-reported telemetry can be reconciled explicitly against the estimate
  const rec = reconcileEstimateWithActualUsage(est, {
    source: "provider_reported",
    leg: "stay",
    cachedReadTokens: 45_000,
    cacheWriteTokens: 0,
    uncachedInputTokens: 6_000,
    outputTokens: 500,
    reportedCostUsd: 0.05,
  });
  assert.equal(rec.actualSource, "provider_reported");
  assertNear(rec.estimatedUsd, est.stayCostUsd, "preserved estimatedUsd");
  assertNear(rec.costDeltaUsd, 0.05 - est.stayCostUsd, "reconciled delta");
});
