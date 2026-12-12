/**
 * Policy configuration loader, validator, and lookup helpers.
 *
 * Loads one non-engineer-readable policy configuration and validates structural
 * invariants without embedding hardcoded provider prices or TTL assumptions.
 *
 * @module policy/loader
 */

import { readFile } from "node:fs/promises";

/**
 * @typedef {Object} AllowedModelEntry
 * @property {string} id
 * @property {string} provider
 * @property {number} tierRank
 * @property {readonly string[]} allowedEfforts
 * @property {number} [defaultLatencyMs]
 * @property {number} [estimatedCallCostUsd]
 */

/**
 * @typedef {Object} SensitivePathFloor
 * @property {string} pathPrefix
 * @property {number} minTierRank
 * @property {string} minEffort
 */

/**
 * @typedef {Object} PolicyConfig
 * @property {string} version
 * @property {readonly string[]} effortOrder
 * @property {readonly AllowedModelEntry[]} allowedModels
 * @property {string} fallbackModelId
 * @property {number} costCeilingUsdPerTask
 * @property {number} latencyTargetMs
 * @property {readonly SensitivePathFloor[]} sensitivePathFloors
 * @property {{ minActiveSignals: number, repeatedEditThreshold: number, stagnantTurnThreshold: number, minStepUpTierRank?: number }} stepUpRules
 * @property {{ minCleanTurns: number, minCooldownTurns: number, blockWhenFailureSignalsPresent: boolean, requireEconomicPayback: boolean }} stepDownRules
 * @property {{ minSavingsUsd: number }} noSwitchRules
 */

function assertPositiveNumber(value, label) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new TypeError(`${label} must be a positive finite number.`);
  }
}

function assertNonNegativeNumber(value, label) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new TypeError(`${label} must be a non-negative finite number.`);
  }
}

/**
 * Validate and freeze a raw PolicyConfig object.
 *
 * @param {unknown} raw
 * @returns {PolicyConfig}
 */
export function validatePolicyConfig(raw) {
  if (!raw || typeof raw !== "object") {
    throw new TypeError("PolicyConfig must be a non-null object.");
  }
  const cfg = /** @type {Record<string, unknown>} */ (raw);

  if (typeof cfg.version !== "string" || cfg.version.trim() === "") {
    throw new TypeError("PolicyConfig.version must be a non-empty string.");
  }

  if (!Array.isArray(cfg.effortOrder) || cfg.effortOrder.length === 0) {
    throw new TypeError("PolicyConfig.effortOrder must be a non-empty array.");
  }
  const effortOrder = cfg.effortOrder.map(String);
  const effortSet = new Set(effortOrder);

  if (!Array.isArray(cfg.allowedModels) || cfg.allowedModels.length < 2) {
    throw new TypeError("PolicyConfig.allowedModels must contain at least 2 models.");
  }

  const allowedModels = cfg.allowedModels.map((entry, idx) => {
    if (!entry || typeof entry !== "object") {
      throw new TypeError(`allowedModels[${idx}] must be an object.`);
    }
    const m = /** @type {Record<string, unknown>} */ (entry);
    if (typeof m.id !== "string" || m.id.trim() === "") {
      throw new TypeError(`allowedModels[${idx}].id must be a non-empty string.`);
    }
    if (typeof m.provider !== "string" || m.provider.trim() === "") {
      throw new TypeError(`allowedModels[${idx}].provider must be a non-empty string.`);
    }
    if (!Number.isInteger(m.tierRank) || /** @type {number} */ (m.tierRank) < 1) {
      throw new TypeError(`allowedModels[${idx}].tierRank must be an integer >= 1.`);
    }
    if (!Array.isArray(m.allowedEfforts) || m.allowedEfforts.length === 0) {
      throw new TypeError(`allowedModels[${idx}].allowedEfforts must be a non-empty array.`);
    }
    const efforts = m.allowedEfforts.map(String);
    for (const eff of efforts) {
      if (!effortSet.has(eff)) {
        throw new TypeError(`allowedModels[${idx}] references unknown effort '${eff}'.`);
      }
    }
    if (m.defaultLatencyMs !== undefined) {
      assertPositiveNumber(m.defaultLatencyMs, `allowedModels[${idx}].defaultLatencyMs`);
    }
    if (m.estimatedCallCostUsd !== undefined) {
      assertNonNegativeNumber(m.estimatedCallCostUsd, `allowedModels[${idx}].estimatedCallCostUsd`);
    }
    return Object.freeze({
      id: m.id.trim(),
      provider: m.provider.trim(),
      tierRank: /** @type {number} */ (m.tierRank),
      allowedEfforts: Object.freeze(efforts),
      defaultLatencyMs: /** @type {number | undefined} */ (m.defaultLatencyMs),
      estimatedCallCostUsd: /** @type {number | undefined} */ (m.estimatedCallCostUsd),
    });
  });

  const providers = new Set(allowedModels.map((m) => m.provider));
  if (providers.size < 2) {
    throw new TypeError("PolicyConfig.allowedModels must span at least 2 distinct providers.");
  }

  if (typeof cfg.fallbackModelId !== "string" || !allowedModels.some((m) => m.id === cfg.fallbackModelId)) {
    throw new TypeError("PolicyConfig.fallbackModelId must reference an allowed model.");
  }

  assertPositiveNumber(cfg.costCeilingUsdPerTask, "PolicyConfig.costCeilingUsdPerTask");
  assertPositiveNumber(cfg.latencyTargetMs, "PolicyConfig.latencyTargetMs");

  if (!Array.isArray(cfg.sensitivePathFloors)) {
    throw new TypeError("PolicyConfig.sensitivePathFloors must be an array.");
  }
  const sensitivePathFloors = cfg.sensitivePathFloors.map((floor, idx) => {
    if (!floor || typeof floor !== "object") {
      throw new TypeError(`sensitivePathFloors[${idx}] must be an object.`);
    }
    const f = /** @type {Record<string, unknown>} */ (floor);
    if (typeof f.pathPrefix !== "string" || f.pathPrefix.trim() === "") {
      throw new TypeError(`sensitivePathFloors[${idx}].pathPrefix must be a non-empty string.`);
    }
    if (!Number.isInteger(f.minTierRank) || /** @type {number} */ (f.minTierRank) < 1) {
      throw new TypeError(`sensitivePathFloors[${idx}].minTierRank must be an integer >= 1.`);
    }
    if (typeof f.minEffort !== "string" || !effortSet.has(f.minEffort)) {
      throw new TypeError(`sensitivePathFloors[${idx}].minEffort must exist in effortOrder.`);
    }
    return Object.freeze({
      pathPrefix: f.pathPrefix.trim(),
      minTierRank: /** @type {number} */ (f.minTierRank),
      minEffort: f.minEffort,
    });
  });

  const stepUpRaw = /** @type {Record<string, unknown>} */ (cfg.stepUpRules ?? {});
  if (!Number.isInteger(stepUpRaw.minActiveSignals) || /** @type {number} */ (stepUpRaw.minActiveSignals) < 2) {
    throw new TypeError("PolicyConfig.stepUpRules.minActiveSignals must be an integer >= 2.");
  }

  const stepDownRaw = /** @type {Record<string, unknown>} */ (cfg.stepDownRules ?? {});
  assertNonNegativeNumber(stepDownRaw.minCleanTurns, "stepDownRules.minCleanTurns");
  assertNonNegativeNumber(stepDownRaw.minCooldownTurns, "stepDownRules.minCooldownTurns");

  const noSwitchRaw = /** @type {Record<string, unknown>} */ (cfg.noSwitchRules ?? { minSavingsUsd: 0 });
  assertNonNegativeNumber(noSwitchRaw.minSavingsUsd, "noSwitchRules.minSavingsUsd");

  return Object.freeze({
    version: cfg.version.trim(),
    effortOrder: Object.freeze(effortOrder),
    allowedModels: Object.freeze(allowedModels),
    fallbackModelId: cfg.fallbackModelId,
    costCeilingUsdPerTask: /** @type {number} */ (cfg.costCeilingUsdPerTask),
    latencyTargetMs: /** @type {number} */ (cfg.latencyTargetMs),
    sensitivePathFloors: Object.freeze(sensitivePathFloors),
    stepUpRules: Object.freeze({
      minActiveSignals: /** @type {number} */ (stepUpRaw.minActiveSignals),
      repeatedEditThreshold: Number(stepUpRaw.repeatedEditThreshold ?? 3),
      stagnantTurnThreshold: Number(stepUpRaw.stagnantTurnThreshold ?? 4),
      minStepUpTierRank:
        stepUpRaw.minStepUpTierRank !== undefined ? Number(stepUpRaw.minStepUpTierRank) : undefined,
    }),
    stepDownRules: Object.freeze({
      minCleanTurns: Number(stepDownRaw.minCleanTurns),
      minCooldownTurns: Number(stepDownRaw.minCooldownTurns),
      blockWhenFailureSignalsPresent: Boolean(stepDownRaw.blockWhenFailureSignalsPresent ?? true),
      requireEconomicPayback: Boolean(stepDownRaw.requireEconomicPayback ?? true),
    }),
    noSwitchRules: Object.freeze({
      minSavingsUsd: Number(noSwitchRaw.minSavingsUsd),
    }),
  });
}

/**
 * Load and validate a JSON policy file from disk.
 *
 * @param {string} filePath
 * @returns {Promise<PolicyConfig>}
 */
export async function loadPolicyFile(filePath) {
  const rawText = await readFile(filePath, "utf8");
  return validatePolicyConfig(JSON.parse(rawText));
}

/**
 * Look up an allowed model entry by ID.
 *
 * @param {PolicyConfig} policy
 * @param {string} modelId
 * @returns {AllowedModelEntry | null}
 */
export function findAllowedModel(policy, modelId) {
  return policy.allowedModels.find((m) => m.id === modelId) ?? null;
}

/**
 * Return ordered effort rank index (`-1` if absent).
 *
 * @param {PolicyConfig} policy
 * @param {string} effort
 * @returns {number}
 */
export function getEffortRank(policy, effort) {
  return policy.effortOrder.indexOf(effort);
}

/**
 * Pick the lowest-ranked effort permitted on `model` that is >= `minEffort`.
 *
 * @param {PolicyConfig} policy
 * @param {AllowedModelEntry} model
 * @param {string | null} minEffort
 * @returns {string | null}
 */
export function pickCompliantEffort(policy, model, minEffort) {
  const minRank = minEffort ? getEffortRank(policy, minEffort) : 0;
  const sorted = [...model.allowedEfforts].sort(
    (a, b) => getEffortRank(policy, a) - getEffortRank(policy, b)
  );
  return sorted.find((eff) => getEffortRank(policy, eff) >= minRank) ?? null;
}
