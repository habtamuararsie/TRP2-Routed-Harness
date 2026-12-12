/**
 * Parameterized pre-switch routing economics estimator.
 *
 * Estimates `stay` vs `switch` next-call and horizon costs from explicit
 * provider/model pricing and cache-lifetime configuration. Never hardcodes
 * real provider prices, TTLs, or model IDs, never fabricates zeros for missing
 * data, and keeps pre-call estimates strictly separate from actual billing.
 *
 * @module economics/estimator
 */

const ONE_MILLION = 1_000_000;

/**
 * @typedef {Object} ProviderCacheConfig
 * @property {number | null} [cacheTtlMs]                // Provider cache lifetime in ms, or null if unknown
 * @property {number} [minCacheableTokens]               // Minimum prefix tokens required for caching (default 0)
 * @property {number | null} [cacheWriteMultiplier]      // Default multiplier >= 1 applied to inputPerMillionUsd
 * @property {boolean | null} [effortChangePreservesCache] // Whether same-model effort changes preserve cache (null = unverified)
 * @property {boolean} [cacheSubtaskWrites]              // Whether fresh sub-task specs pay cache write vs uncached (default false)
 */

/**
 * @typedef {Object} ModelPricingConfig
 * @property {string} provider
 * @property {number | null} [inputPerMillionUsd]
 * @property {number | null} [cachedInputPerMillionUsd]
 * @property {number | null} [outputPerMillionUsd]
 * @property {number | null} [cacheWritePerMillionUsd]
 * @property {number | null} [cacheWriteMultiplier]
 * @property {number | null} [cacheTtlMs]
 * @property {number} [minCacheableTokens]
 * @property {{ thresholdTokens: number, inputPerMillionUsd: number, cachedInputPerMillionUsd: number, outputPerMillionUsd: number, cacheWritePerMillionUsd: number }} [longContextRates]
 */

/**
 * @typedef {Object} PricingCatalog
 * @property {string} version
 * @property {Record<string, ProviderCacheConfig>} providers
 * @property {Record<string, ModelPricingConfig>} models
 */

/**
 * @typedef {Object} EconomicsEstimateInput
 * @property {string} currentModel
 * @property {string} candidateModel
 * @property {string} [currentEffort]
 * @property {string} [candidateEffort]
 * @property {"between_call" | "subtask"} [routingLevel]
 * @property {number} prefixTokens
 * @property {number} [expectedNewInputTokens]
 * @property {number} [expectedOutputTokens]
 * @property {number} [subtaskSpecTokens]
 * @property {number | null} [msSinceLastCall]
 * @property {boolean} [compactedSinceLastCall]
 * @property {boolean} [hasPriorCallOnCurrentModel]
 * @property {number} [expectedRemainingCalls]
 */

function assertOptionalNonNegativeFinite(value, label) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative finite number, null, or undefined.`);
  }
  return value;
}

function assertOptionalPositiveFinite(value, label) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${label} must be a positive finite number, null, or undefined.`);
  }
  return value;
}

function assertOptionalMultiplier(value, label) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 1) {
    throw new RangeError(`${label} must be a finite number >= 1, null, or undefined.`);
  }
  return value;
}

function assertNonNegativeInteger(value, label) {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative integer.`);
  }
  return value;
}

function assertPositiveInteger(value, label) {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`${label} must be a positive integer.`);
  }
  return value;
}

function tokensToUsd(tokens, perMillionUsd) {
  return (tokens / ONE_MILLION) * perMillionUsd;
}

/**
 * Validate and freeze a provider/model pricing and cache-TTL catalog.
 *
 * Invalid numbers (negative rates, non-positive TTLs, NaN/Infinity,
 * cacheWriteMultiplier < 1, cached rate > uncached rate, or dangling provider
 * references) are rejected loudly. Missing/unknown rates or TTLs (`null` or
 * `undefined`) are preserved explicitly so downstream estimation returns an
 * `"unknown"` result rather than a fabricated zero.
 *
 * @param {unknown} raw
 * @returns {PricingCatalog}
 */
export function validatePricingCatalog(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new TypeError("PricingCatalog must be a non-null plain object.");
  }
  const cfg = /** @type {Record<string, unknown>} */ (raw);

  if (typeof cfg.version !== "string" || cfg.version.trim() === "") {
    throw new TypeError("PricingCatalog.version must be a non-empty string.");
  }
  if (!cfg.providers || typeof cfg.providers !== "object" || Array.isArray(cfg.providers)) {
    throw new TypeError("PricingCatalog.providers must be a plain object.");
  }
  if (!cfg.models || typeof cfg.models !== "object" || Array.isArray(cfg.models)) {
    throw new TypeError("PricingCatalog.models must be a plain object.");
  }

  /** @type {Record<string, ProviderCacheConfig>} */
  const providers = {};
  for (const [providerId, rawProvider] of Object.entries(cfg.providers)) {
    if (providerId.trim() === "" || !rawProvider || typeof rawProvider !== "object" || Array.isArray(rawProvider)) {
      throw new TypeError(`PricingCatalog.providers['${providerId}'] must be a non-null object.`);
    }
    const p = /** @type {Record<string, unknown>} */ (rawProvider);
    const minCacheableTokens =
      p.minCacheableTokens === undefined
        ? 0
        : assertNonNegativeInteger(
            p.minCacheableTokens,
            `providers['${providerId}'].minCacheableTokens`
          );

    if (
      p.effortChangePreservesCache !== undefined &&
      p.effortChangePreservesCache !== null &&
      typeof p.effortChangePreservesCache !== "boolean"
    ) {
      throw new TypeError(
        `providers['${providerId}'].effortChangePreservesCache must be boolean, null, or undefined.`
      );
    }

    if (p.cacheSubtaskWrites !== undefined && typeof p.cacheSubtaskWrites !== "boolean") {
      throw new TypeError(`providers['${providerId}'].cacheSubtaskWrites must be a boolean.`);
    }

    providers[providerId] = Object.freeze({
      cacheTtlMs: assertOptionalPositiveFinite(p.cacheTtlMs, `providers['${providerId}'].cacheTtlMs`),
      minCacheableTokens,
      cacheWriteMultiplier: assertOptionalMultiplier(
        p.cacheWriteMultiplier,
        `providers['${providerId}'].cacheWriteMultiplier`
      ),
      effortChangePreservesCache:
        p.effortChangePreservesCache === undefined ? null : p.effortChangePreservesCache,
      cacheSubtaskWrites: Boolean(p.cacheSubtaskWrites ?? false),
    });
  }

  /** @type {Record<string, ModelPricingConfig>} */
  const models = {};
  for (const [modelId, rawModel] of Object.entries(cfg.models)) {
    if (modelId.trim() === "" || !rawModel || typeof rawModel !== "object" || Array.isArray(rawModel)) {
      throw new TypeError(`PricingCatalog.models['${modelId}'] must be a non-null object.`);
    }
    const m = /** @type {Record<string, unknown>} */ (rawModel);
    if (typeof m.provider !== "string" || m.provider.trim() === "") {
      throw new TypeError(`PricingCatalog.models['${modelId}'].provider must be a non-empty string.`);
    }
    const providerKey = m.provider.trim();
    if (!(providerKey in providers)) {
      throw new TypeError(
        `PricingCatalog.models['${modelId}'] references unknown provider '${providerKey}'.`
      );
    }

    const inputPerMillionUsd = assertOptionalNonNegativeFinite(
      m.inputPerMillionUsd,
      `models['${modelId}'].inputPerMillionUsd`
    );
    const cachedInputPerMillionUsd = assertOptionalNonNegativeFinite(
      m.cachedInputPerMillionUsd,
      `models['${modelId}'].cachedInputPerMillionUsd`
    );
    const outputPerMillionUsd = assertOptionalNonNegativeFinite(
      m.outputPerMillionUsd,
      `models['${modelId}'].outputPerMillionUsd`
    );
    const cacheWritePerMillionUsd = assertOptionalNonNegativeFinite(
      m.cacheWritePerMillionUsd,
      `models['${modelId}'].cacheWritePerMillionUsd`
    );
    const cacheWriteMultiplier = assertOptionalMultiplier(
      m.cacheWriteMultiplier,
      `models['${modelId}'].cacheWriteMultiplier`
    );
    const cacheTtlMs = assertOptionalPositiveFinite(
      m.cacheTtlMs,
      `models['${modelId}'].cacheTtlMs`
    );
    let longContextRates = null;
    if (m.longContextRates !== undefined && m.longContextRates !== null) {
      const tier = /** @type {Record<string, unknown>} */ (m.longContextRates);
      if (!Number.isInteger(tier.thresholdTokens) || /** @type {number} */ (tier.thresholdTokens) < 1) {
        throw new RangeError(`models['${modelId}'].longContextRates.thresholdTokens must be a positive integer.`);
      }
      longContextRates = Object.freeze({
        thresholdTokens: /** @type {number} */ (tier.thresholdTokens),
        inputPerMillionUsd: assertOptionalNonNegativeFinite(tier.inputPerMillionUsd, `models['${modelId}'].longContextRates.inputPerMillionUsd`),
        cachedInputPerMillionUsd: assertOptionalNonNegativeFinite(tier.cachedInputPerMillionUsd, `models['${modelId}'].longContextRates.cachedInputPerMillionUsd`),
        outputPerMillionUsd: assertOptionalNonNegativeFinite(tier.outputPerMillionUsd, `models['${modelId}'].longContextRates.outputPerMillionUsd`),
        cacheWritePerMillionUsd: assertOptionalNonNegativeFinite(tier.cacheWritePerMillionUsd, `models['${modelId}'].longContextRates.cacheWritePerMillionUsd`),
      });
      for (const [field, base] of [["inputPerMillionUsd", inputPerMillionUsd], ["cachedInputPerMillionUsd", cachedInputPerMillionUsd], ["outputPerMillionUsd", outputPerMillionUsd], ["cacheWritePerMillionUsd", cacheWritePerMillionUsd]]) {
        if (longContextRates[field] === null || base === null) throw new TypeError(`models['${modelId}'].longContextRates requires complete base and tiered ${field}.`);
      }
      if (longContextRates.cachedInputPerMillionUsd > longContextRates.inputPerMillionUsd || longContextRates.cacheWritePerMillionUsd < longContextRates.inputPerMillionUsd) {
        throw new RangeError(`models['${modelId}'].longContextRates has invalid cache read/write rates.`);
      }
    }
    const minCacheableTokens =
      m.minCacheableTokens === undefined
        ? undefined
        : assertNonNegativeInteger(
            m.minCacheableTokens,
            `models['${modelId}'].minCacheableTokens`
          );

    if (
      inputPerMillionUsd !== null &&
      cachedInputPerMillionUsd !== null &&
      cachedInputPerMillionUsd > inputPerMillionUsd
    ) {
      throw new RangeError(
        `models['${modelId}'].cachedInputPerMillionUsd (${cachedInputPerMillionUsd}) cannot exceed inputPerMillionUsd (${inputPerMillionUsd}).`
      );
    }
    if (
      inputPerMillionUsd !== null &&
      cacheWritePerMillionUsd !== null &&
      cacheWritePerMillionUsd < inputPerMillionUsd
    ) {
      throw new RangeError(
        `models['${modelId}'].cacheWritePerMillionUsd (${cacheWritePerMillionUsd}) cannot be less than inputPerMillionUsd (${inputPerMillionUsd}).`
      );
    }

    models[modelId] = Object.freeze({
      provider: providerKey,
      inputPerMillionUsd,
      cachedInputPerMillionUsd,
      outputPerMillionUsd,
      cacheWritePerMillionUsd,
      cacheWriteMultiplier,
      cacheTtlMs,
      minCacheableTokens,
      longContextRates,
    });
  }

  return Object.freeze({
    version: cfg.version.trim(),
    providers: Object.freeze(providers),
    models: Object.freeze(models),
  });
}

function resolveModelSpec(catalog, modelId) {
  if (typeof modelId !== "string" || modelId.trim() === "") {
    return { ok: false, missingFields: ["modelId"] };
  }
  const model = catalog.models[modelId];
  if (!model) {
    return { ok: false, missingFields: [`models.${modelId}`] };
  }
  const provider = catalog.providers[model.provider];
  if (!provider) {
    return { ok: false, missingFields: [`providers.${model.provider}`] };
  }

  const missingFields = [];
  if (model.inputPerMillionUsd === null || model.inputPerMillionUsd === undefined) {
    missingFields.push(`models.${modelId}.inputPerMillionUsd`);
  }
  if (model.cachedInputPerMillionUsd === null || model.cachedInputPerMillionUsd === undefined) {
    missingFields.push(`models.${modelId}.cachedInputPerMillionUsd`);
  }
  if (model.outputPerMillionUsd === null || model.outputPerMillionUsd === undefined) {
    missingFields.push(`models.${modelId}.outputPerMillionUsd`);
  }

  const effectiveTtlMs = model.cacheTtlMs ?? provider.cacheTtlMs ?? null;
  if (effectiveTtlMs === null) {
    missingFields.push(`cacheTtlMs(${modelId}/${model.provider})`);
  }

  const effectiveMultiplier = model.cacheWriteMultiplier ?? provider.cacheWriteMultiplier ?? null;
  let effectiveWritePerMillionUsd = model.cacheWritePerMillionUsd ?? null;
  if (
    effectiveWritePerMillionUsd === null &&
    model.inputPerMillionUsd !== null &&
    model.inputPerMillionUsd !== undefined &&
    effectiveMultiplier !== null
  ) {
    effectiveWritePerMillionUsd = model.inputPerMillionUsd * effectiveMultiplier;
  }
  if (effectiveWritePerMillionUsd === null) {
    missingFields.push(`cacheWritePricing(${modelId}/${model.provider})`);
  }

  if (missingFields.length > 0) {
    return {
      ok: false,
      model,
      provider,
      effectiveTtlMs,
      missingFields,
    };
  }

  return {
    ok: true,
    model,
    provider,
    inputPerMillionUsd: model.inputPerMillionUsd,
    cachedInputPerMillionUsd: model.cachedInputPerMillionUsd,
    outputPerMillionUsd: model.outputPerMillionUsd,
    cacheWritePerMillionUsd: effectiveWritePerMillionUsd,
    cacheWritePremiumPerMillionUsd: effectiveWritePerMillionUsd - model.inputPerMillionUsd,
    cacheTtlMs: effectiveTtlMs,
    minCacheableTokens: model.minCacheableTokens ?? provider.minCacheableTokens ?? 0,
    effortChangePreservesCache: provider.effortChangePreservesCache,
    cacheSubtaskWrites: provider.cacheSubtaskWrites,
    longContextRates: model.longContextRates,
    missingFields: [],
  };
}

function makeUnknownLeg({ modelId, providerId = null, reason, missingFields, cacheAssessment }) {
  return Object.freeze({
    status: "unknown",
    known: false,
    isEstimate: true,
    isActualBilledUsage: false,
    model: modelId,
    provider: providerId,
    reason,
    missingFields: Object.freeze([...missingFields]),
    cacheState: cacheAssessment.cacheState,
    cacheWarmAssumed: cacheAssessment.cacheWarmAssumed,
    ttlExpired: cacheAssessment.ttlExpired,
    compactedReset: cacheAssessment.compactedReset,
    writePremiumApplied: false,
    expectedCachedInputTokens: null,
    expectedCacheWriteTokens: null,
    expectedUncachedInputTokens: null,
    cachedInputUsd: null,
    cacheWriteUsd: null,
    cacheWritePremiumUsd: null,
    uncachedInputUsd: null,
    outputUsd: null,
    totalEstimatedUsd: null,
  });
}

function assessIncumbentCache({
  prefixTokens,
  msSinceLastCall,
  compactedSinceLastCall,
  hasPriorCallOnCurrentModel,
  minCacheableTokens,
  cacheTtlMs,
  effortChanged,
  effortChangePreservesCache,
}) {
  if (compactedSinceLastCall) {
    return {
      known: true,
      cacheState: "reset_by_compaction",
      cacheWarmAssumed: false,
      ttlExpired:
        cacheTtlMs !== null && msSinceLastCall !== null && msSinceLastCall !== undefined
          ? msSinceLastCall > cacheTtlMs
          : null,
      compactedReset: true,
      missingFields: [],
    };
  }

  if (!hasPriorCallOnCurrentModel || prefixTokens === 0) {
    return {
      known: true,
      cacheState: "cold_no_prior_call",
      cacheWarmAssumed: false,
      ttlExpired: false,
      compactedReset: false,
      missingFields: [],
    };
  }

  if (prefixTokens < minCacheableTokens) {
    return {
      known: true,
      cacheState: "below_min_cacheable_tokens",
      cacheWarmAssumed: false,
      ttlExpired: false,
      compactedReset: false,
      missingFields: [],
    };
  }

  if (cacheTtlMs === null || cacheTtlMs === undefined) {
    return {
      known: false,
      cacheState: "unknown_missing_ttl",
      cacheWarmAssumed: null,
      ttlExpired: null,
      compactedReset: false,
      missingFields: ["cacheTtlMs"],
    };
  }

  if (msSinceLastCall === null || msSinceLastCall === undefined) {
    return {
      known: false,
      cacheState: "unknown_elapsed_time",
      cacheWarmAssumed: null,
      ttlExpired: null,
      compactedReset: false,
      missingFields: ["msSinceLastCall"],
    };
  }

  if (msSinceLastCall > cacheTtlMs) {
    return {
      known: true,
      cacheState: "expired_ttl",
      cacheWarmAssumed: false,
      ttlExpired: true,
      compactedReset: false,
      missingFields: [],
    };
  }

  if (effortChanged) {
    if (effortChangePreservesCache === null) {
      return {
        known: false,
        cacheState: "unknown_effort_change_cache",
        cacheWarmAssumed: null,
        ttlExpired: false,
        compactedReset: false,
        missingFields: ["effortChangePreservesCache"],
      };
    }
    if (effortChangePreservesCache === false) {
      return {
        known: true,
        cacheState: "invalidated_by_effort_change",
        cacheWarmAssumed: false,
        ttlExpired: false,
        compactedReset: false,
        missingFields: [],
      };
    }
  }

  return {
    known: true,
    cacheState: "warm_assumed",
    cacheWarmAssumed: true,
    ttlExpired: false,
    compactedReset: false,
    missingFields: [],
  };
}

function priceSingleCall({
  modelId,
  spec,
  prefixTokens,
  expectedNewInputTokens,
  expectedOutputTokens,
  cacheWarmAssumed,
  cacheState,
  ttlExpired,
  compactedReset,
  allowCacheWrite = true,
}) {
  const requestInputTokens = prefixTokens + expectedNewInputTokens;
  const useLongContextRates = Boolean(
    spec.longContextRates && requestInputTokens > spec.longContextRates.thresholdTokens
  );
  const rates = useLongContextRates ? spec.longContextRates : spec;
  const cacheEligiblePrefix = allowCacheWrite && prefixTokens > 0 && prefixTokens >= spec.minCacheableTokens;

  let expectedCachedInputTokens = 0;
  let expectedCacheWriteTokens = 0;
  let expectedUncachedInputTokens = expectedNewInputTokens;

  let cachedInputUsd = 0;
  let cacheWriteUsd = 0;
  let cacheWritePremiumUsd = 0;
  let uncachedInputUsd = 0;

  if (cacheWarmAssumed && cacheEligiblePrefix) {
    expectedCachedInputTokens = prefixTokens;
    cachedInputUsd = tokensToUsd(prefixTokens, rates.cachedInputPerMillionUsd);
    uncachedInputUsd = tokensToUsd(expectedNewInputTokens, rates.inputPerMillionUsd);
  } else if (cacheEligiblePrefix) {
    expectedCacheWriteTokens = prefixTokens;
    cacheWriteUsd = tokensToUsd(prefixTokens, rates.cacheWritePerMillionUsd);
    cacheWritePremiumUsd = tokensToUsd(prefixTokens, rates.cacheWritePerMillionUsd - rates.inputPerMillionUsd);
    uncachedInputUsd = tokensToUsd(expectedNewInputTokens, rates.inputPerMillionUsd);
  } else {
    expectedUncachedInputTokens = prefixTokens + expectedNewInputTokens;
    uncachedInputUsd = tokensToUsd(expectedUncachedInputTokens, rates.inputPerMillionUsd);
  }

  const outputUsd = tokensToUsd(expectedOutputTokens, rates.outputPerMillionUsd);
  const totalEstimatedUsd = cachedInputUsd + cacheWriteUsd + uncachedInputUsd + outputUsd;

  return Object.freeze({
    status: "estimated",
    known: true,
    isEstimate: true,
    isActualBilledUsage: false,
    model: modelId,
    provider: spec.model.provider,
    reason: null,
    missingFields: Object.freeze([]),
    cacheState,
    cacheWarmAssumed,
    ttlExpired,
    compactedReset,
    writePremiumApplied: cacheWritePremiumUsd > 0,
    expectedCachedInputTokens,
    expectedCacheWriteTokens,
    expectedUncachedInputTokens,
    cachedInputUsd,
    cacheWriteUsd,
    cacheWritePremiumUsd,
    uncachedInputUsd,
    outputUsd,
    totalEstimatedUsd,
  });
}

function estimateHorizonTotal({ modelId, firstCallTotal, spec, prefixTokens, newTokens, outTokens, calls }) {
  if (calls === 1) return firstCallTotal;
  const subsequent = priceSingleCall({
    modelId,
    spec,
    prefixTokens,
    expectedNewInputTokens: newTokens,
    expectedOutputTokens: outTokens,
    cacheWarmAssumed: prefixTokens > 0 && prefixTokens >= spec.minCacheableTokens,
    cacheState: "warm_assumed_subsequent",
    ttlExpired: false,
    compactedReset: false,
    allowCacheWrite: true,
  });
  return firstCallTotal + subsequent.totalEstimatedUsd * (calls - 1);
}

/**
 * Estimate pre-switch `stay` vs `switch` cost, cache warmth, TTL expiry,
 * compaction invalidation, and write premiums for a proposed routing step.
 *
 * @param {Object} params
 * @param {PricingCatalog} params.catalog
 * @param {EconomicsEstimateInput} params.input
 */
export function estimateSwitchEconomics({ catalog, input }) {
  const validCatalog = validatePricingCatalog(catalog);
  if (!input || typeof input !== "object") {
    throw new TypeError("EconomicsEstimateInput must be a non-null object.");
  }

  const routingLevel = input.routingLevel ?? "between_call";
  if (routingLevel !== "between_call" && routingLevel !== "subtask") {
    throw new TypeError("routingLevel must be 'between_call' or 'subtask'.");
  }

  const prefixTokens = assertNonNegativeInteger(input.prefixTokens, "prefixTokens");
  const expectedNewInputTokens = assertNonNegativeInteger(
    input.expectedNewInputTokens ?? 0,
    "expectedNewInputTokens"
  );
  const expectedOutputTokens = assertNonNegativeInteger(
    input.expectedOutputTokens ?? 0,
    "expectedOutputTokens"
  );
  const subtaskSpecTokens = assertNonNegativeInteger(
    input.subtaskSpecTokens ?? 0,
    "subtaskSpecTokens"
  );
  const expectedRemainingCalls = assertPositiveInteger(
    input.expectedRemainingCalls ?? 1,
    "expectedRemainingCalls"
  );

  const compactedSinceLastCall = Boolean(input.compactedSinceLastCall ?? false);
  const hasPriorCallOnCurrentModel =
    input.hasPriorCallOnCurrentModel !== undefined
      ? Boolean(input.hasPriorCallOnCurrentModel)
      : input.msSinceLastCall !== null && input.msSinceLastCall !== undefined;

  let msSinceLastCall = null;
  if (input.msSinceLastCall !== undefined && input.msSinceLastCall !== null) {
    if (
      typeof input.msSinceLastCall !== "number" ||
      !Number.isFinite(input.msSinceLastCall) ||
      input.msSinceLastCall < 0
    ) {
      throw new RangeError("msSinceLastCall must be a non-negative finite number or null/undefined.");
    }
    msSinceLastCall = input.msSinceLastCall;
  }

  const currentSpec = resolveModelSpec(validCatalog, input.currentModel);
  const candidateSpec = resolveModelSpec(validCatalog, input.candidateModel);

  const effortChanged =
    Boolean(input.currentEffort) &&
    Boolean(input.candidateEffort) &&
    input.currentEffort !== input.candidateEffort;

  // Stay leg uses same-model cache assessment (effortChange matters only when staying on same model)
  const stayCacheAssessment = assessIncumbentCache({
    prefixTokens,
    msSinceLastCall,
    compactedSinceLastCall,
    hasPriorCallOnCurrentModel,
    minCacheableTokens: currentSpec.ok ? currentSpec.minCacheableTokens : 0,
    cacheTtlMs: currentSpec.ok ? currentSpec.cacheTtlMs : currentSpec.effectiveTtlMs ?? null,
    effortChanged: input.candidateModel === input.currentModel && effortChanged,
    effortChangePreservesCache: currentSpec.ok ? currentSpec.effortChangePreservesCache : null,
  });

  const stayMissing = [...new Set([...currentSpec.missingFields, ...stayCacheAssessment.missingFields])];
  const stayEstimate =
    currentSpec.ok && stayCacheAssessment.known
      ? priceSingleCall({
          modelId: input.currentModel,
          spec: currentSpec,
          prefixTokens,
          expectedNewInputTokens,
          expectedOutputTokens,
          cacheWarmAssumed: stayCacheAssessment.cacheWarmAssumed,
          cacheState: stayCacheAssessment.cacheState,
          ttlExpired: stayCacheAssessment.ttlExpired,
          compactedReset: stayCacheAssessment.compactedReset,
          allowCacheWrite: true,
        })
      : makeUnknownLeg({
          modelId: input.currentModel,
          providerId: currentSpec.model?.provider ?? null,
          reason: `Unavailable stay estimate: missing ${stayMissing.join(", ")}.`,
          missingFields: stayMissing,
          cacheAssessment: stayCacheAssessment,
        });

  // Switch leg: model switch cannot reuse incumbent cache; subtask uses cold fresh spec tokens
  let switchCacheAssessment;
  let switchPrefixTokens = prefixTokens;
  let allowSwitchCacheWrite = true;

  if (routingLevel === "subtask") {
    switchPrefixTokens = subtaskSpecTokens;
    allowSwitchCacheWrite = candidateSpec.ok ? candidateSpec.cacheSubtaskWrites : false;
    switchCacheAssessment = {
      known: true,
      cacheState: "subtask_fresh_context",
      cacheWarmAssumed: false,
      ttlExpired: false,
      compactedReset: false,
      missingFields: [],
    };
  } else if (input.candidateModel === input.currentModel) {
    switchCacheAssessment = stayCacheAssessment;
  } else {
    // Switching model (same or different provider): incumbent cache is never assumed reusable
    const crossProvider =
      currentSpec.model &&
      candidateSpec.model &&
      currentSpec.model.provider !== candidateSpec.model.provider;
    switchCacheAssessment = {
      known: true,
      cacheState: crossProvider ? "cold_cross_provider_switch" : "cold_model_switch",
      cacheWarmAssumed: false,
      ttlExpired: false,
      compactedReset: compactedSinceLastCall,
      missingFields: [],
    };
  }

  const switchMissing = [
    ...new Set([...candidateSpec.missingFields, ...switchCacheAssessment.missingFields]),
  ];
  const switchEstimate =
    candidateSpec.ok && switchCacheAssessment.known
      ? priceSingleCall({
          modelId: input.candidateModel,
          spec: candidateSpec,
          prefixTokens: switchPrefixTokens,
          expectedNewInputTokens,
          expectedOutputTokens,
          cacheWarmAssumed: switchCacheAssessment.cacheWarmAssumed,
          cacheState: switchCacheAssessment.cacheState,
          ttlExpired: switchCacheAssessment.ttlExpired,
          compactedReset: switchCacheAssessment.compactedReset,
          allowCacheWrite: allowSwitchCacheWrite,
        })
      : makeUnknownLeg({
          modelId: input.candidateModel,
          providerId: candidateSpec.model?.provider ?? null,
          reason: `Unavailable switch estimate: missing ${switchMissing.join(", ")}.`,
          missingFields: switchMissing,
          cacheAssessment: switchCacheAssessment,
        });

  const bothKnown = stayEstimate.known && switchEstimate.known;
  const nextCallNetSavingsUsd = bothKnown
    ? stayEstimate.totalEstimatedUsd - switchEstimate.totalEstimatedUsd
    : null;

  const stayHorizonUsd = bothKnown
    ? estimateHorizonTotal({
        modelId: input.currentModel,
        firstCallTotal: stayEstimate.totalEstimatedUsd,
        spec: currentSpec,
        prefixTokens,
        newTokens: expectedNewInputTokens,
        outTokens: expectedOutputTokens,
        calls: expectedRemainingCalls,
      })
    : null;

  const switchHorizonUsd = bothKnown
    ? routingLevel === "subtask"
      ? switchEstimate.totalEstimatedUsd * expectedRemainingCalls
      : estimateHorizonTotal({
          modelId: input.candidateModel,
          firstCallTotal: switchEstimate.totalEstimatedUsd,
          spec: candidateSpec,
          prefixTokens,
          newTokens: expectedNewInputTokens,
          outTokens: expectedOutputTokens,
          calls: expectedRemainingCalls,
        })
    : null;

  const horizonNetSavingsUsd =
    stayHorizonUsd !== null && switchHorizonUsd !== null
      ? stayHorizonUsd - switchHorizonUsd
      : null;

  return Object.freeze({
    schemaVersion: "1.0.0",
    catalogVersion: validCatalog.version,
    recordKind: "pre_call_estimate",
    isEstimate: true,
    isActualBilledUsage: false,
    billingStatus: "unverified_pre_call_estimate",
    status: bothKnown ? "estimated" : "unknown",
    known: bothKnown,
    routingLevel,
    currentModel: input.currentModel,
    candidateModel: input.candidateModel,
    expectedRemainingCalls,
    missingFields: Object.freeze([...new Set([...stayEstimate.missingFields, ...switchEstimate.missingFields])]),
    stayEstimate,
    switchEstimate,
    stayCostUsd: stayEstimate.totalEstimatedUsd,
    switchCostUsd: switchEstimate.totalEstimatedUsd,
    nextCallNetSavingsUsd,
    horizon: Object.freeze({
      calls: expectedRemainingCalls,
      stayTotalEstimatedUsd: stayHorizonUsd,
      switchTotalEstimatedUsd: switchHorizonUsd,
      netSavingsUsd: horizonNetSavingsUsd,
    }),
  });
}

/**
 * Convert an EconomicsEstimate into `PolicyEvaluationContext.economics`,
 * returning `undefined` when pricing/TTL is unknown so policy never evaluates
 * arithmetic on missing or fabricated costs.
 *
 * @param {ReturnType<typeof estimateSwitchEconomics>} estimate
 * @returns {{ currentModel: string, candidateModel: string, stayCostUsd: number, switchCostUsd: number, stayNextCallCostUsd: number, switchNextCallCostUsd: number } | undefined}
 */
export function toPolicyEconomicsContext(estimate) {
  if (!estimate || estimate.status !== "estimated") {
    return undefined;
  }
  return Object.freeze({
    currentModel: estimate.currentModel,
    candidateModel: estimate.candidateModel,
    stayCostUsd: estimate.horizon.stayTotalEstimatedUsd,
    switchCostUsd: estimate.horizon.switchTotalEstimatedUsd,
    stayNextCallCostUsd: estimate.stayEstimate.totalEstimatedUsd,
    switchNextCallCostUsd: estimate.switchEstimate.totalEstimatedUsd,
  });
}

/**
 * Reconcile a pre-call estimate against post-call provider-reported usage,
 * rejecting any object that is an estimate rather than actual provider telemetry.
 *
 * @param {ReturnType<typeof estimateSwitchEconomics>} estimate
 * @param {{ source: string, leg: "stay" | "switch", cachedReadTokens: number, cacheWriteTokens: number, uncachedInputTokens: number, outputTokens: number, reportedCostUsd: number }} actualUsage
 */
export function reconcileEstimateWithActualUsage(estimate, actualUsage) {
  if (!estimate || estimate.recordKind !== "pre_call_estimate") {
    throw new TypeError("First argument must be a pre_call_estimate produced by estimateSwitchEconomics.");
  }
  if (
    !actualUsage ||
    typeof actualUsage !== "object" ||
    actualUsage.isEstimate === true ||
    actualUsage.recordKind === "pre_call_estimate" ||
    actualUsage.source !== "provider_reported"
  ) {
    throw new TypeError(
      "Actual usage must have source === 'provider_reported'; pre-call estimates cannot substitute for billed usage."
    );
  }
  const legEstimate = actualUsage.leg === "stay" ? estimate.stayEstimate : estimate.switchEstimate;
  const estimatedUsd = legEstimate.totalEstimatedUsd;
  const reportedCostUsd = Number(actualUsage.reportedCostUsd);
  return Object.freeze({
    leg: actualUsage.leg,
    estimateStatus: legEstimate.status,
    estimatedUsd,
    reportedCostUsd,
    costDeltaUsd: estimatedUsd !== null ? reportedCostUsd - estimatedUsd : null,
    actualSource: actualUsage.source,
  });
}
