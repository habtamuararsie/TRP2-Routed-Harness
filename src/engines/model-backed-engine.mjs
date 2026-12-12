/**
 * Model-backed advisory decision engine adapter using dependency injection.
 *
 * Accepts an injected `decisionCaller` function so offline tests and alternative
 * runtimes can plug in any recommendation source with zero LLM SDKs, API keys,
 * network calls, or policy coupling. Validates all responses through
 * `validateEngineRecommendation` and handles malformed outputs and adapter
 * errors safely without crashing or bypassing policy enforcement.
 *
 * @module engines/model-backed-engine
 */

import {
  assertDecisionEngine,
  createEngineInput,
  validateEngineRecommendation,
} from "./interface.mjs";

/**
 * @typedef {Object} ModelBackedAdapterPayload
 * @property {string} taskId
 * @property {number} turnIndex
 * @property {import("./interface.mjs").RoutingLevel} routingLevel
 * @property {readonly string[]} touchedPaths
 * @property {string} currentModel
 * @property {string} currentEffort
 * @property {number} prefixTokens
 * @property {number} msSinceLastCall
 * @property {boolean} compactedSinceLastCall
 * @property {import("./interface.mjs").LiveSessionSignals} liveSignals
 * @property {string} [subtaskSpecSummary]
 * @property {string} [untrustedTaskText]
 */

/**
 * @typedef {Object} ModelBackedEngineConfig
 * @property {string} [name]
 * @property {(payload: ModelBackedAdapterPayload, input: import("./interface.mjs").EngineInput) => Promise<unknown> | unknown} decisionCaller
 * @property {string} [fallbackModel]
 * @property {string} [fallbackEffort]
 * @property {boolean} [throwOnMalformedOutput]
 */

/**
 * Parse and strictly validate a raw response returned by an injected model caller.
 * Rejects malformed JSON strings, missing fields, wrong types, or out-of-range values.
 *
 * @param {unknown} rawResponse
 * @param {import("./interface.mjs").RoutingLevel} [defaultRoutingLevel]
 * @returns {import("./interface.mjs").EngineRecommendation}
 */
export function parseModelBackedResponse(rawResponse, defaultRoutingLevel) {
  let parsed = rawResponse;
  if (typeof rawResponse === "string") {
    parsed = JSON.parse(rawResponse);
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new TypeError("Model-backed adapter response must be a JSON object.");
  }

  const candidate = { .../** @type {Record<string, unknown>} */ (parsed) };
  if (candidate.routingLevel === undefined && defaultRoutingLevel !== undefined) {
    candidate.routingLevel = defaultRoutingLevel;
  }

  return validateEngineRecommendation(candidate);
}

function buildSafeFallback({
  input,
  fallbackModel,
  fallbackEffort,
  signalTag,
  reasonPrefix,
  errorDetail,
}) {
  const safeModel =
    (typeof input.currentModel === "string" && input.currentModel.trim() !== ""
      ? input.currentModel.trim()
      : null) ?? fallbackModel;

  if (!safeModel) {
    throw new TypeError(
      "Model-backed adapter cannot build safe fallback without input.currentModel or config.fallbackModel."
    );
  }

  const safeEffort =
    (typeof input.currentEffort === "string" && input.currentEffort.trim() !== ""
      ? input.currentEffort.trim()
      : null) ??
    fallbackEffort ??
    "medium";

  return validateEngineRecommendation({
    recommendedModel: safeModel,
    recommendedEffort: safeEffort,
    confidence: 0,
    reason: `${reasonPrefix}: ${errorDetail}`,
    routingLevel: input.routingLevel,
    signalsUsed: [signalTag],
  });
}

/**
 * Create a dependency-injected model-backed advisory DecisionEngine.
 *
 * @param {ModelBackedEngineConfig} config
 * @returns {import("./interface.mjs").DecisionEngine}
 */
export function createModelBackedEngine(config) {
  if (!config || typeof config !== "object") {
    throw new TypeError("ModelBackedEngineConfig must be a non-null object.");
  }
  if (typeof config.decisionCaller !== "function") {
    throw new TypeError("ModelBackedEngineConfig.decisionCaller must be a function.");
  }

  const name =
    typeof config.name === "string" && config.name.trim() !== ""
      ? config.name.trim()
      : "model-backed-adapter";

  let fallbackModel = undefined;
  if (config.fallbackModel !== undefined) {
    if (typeof config.fallbackModel !== "string" || config.fallbackModel.trim() === "") {
      throw new TypeError("ModelBackedEngineConfig.fallbackModel must be a non-empty string when provided.");
    }
    fallbackModel = config.fallbackModel.trim();
  }

  let fallbackEffort = undefined;
  if (config.fallbackEffort !== undefined) {
    if (typeof config.fallbackEffort !== "string" || config.fallbackEffort.trim() === "") {
      throw new TypeError("ModelBackedEngineConfig.fallbackEffort must be a non-empty string when provided.");
    }
    fallbackEffort = config.fallbackEffort.trim();
  }

  const decisionCaller = config.decisionCaller;
  const throwOnMalformedOutput = Boolean(config.throwOnMalformedOutput);

  return assertDecisionEngine({
    name,
    kind: "model_backed",

    /**
     * Call the injected advisor, validate its response, and safely degrade to
     * advisory fallback when malformed output or caller errors occur.
     *
     * @param {import("./interface.mjs").EngineInput} rawInput
     * @returns {Promise<import("./interface.mjs").EngineRecommendation>}
     */
    async recommend(rawInput) {
      const input = createEngineInput(rawInput);

      const payload = Object.freeze({
        taskId: input.taskId,
        turnIndex: input.turnIndex,
        routingLevel: input.routingLevel,
        touchedPaths: input.touchedPaths,
        currentModel: input.currentModel,
        currentEffort: input.currentEffort,
        prefixTokens: input.prefixTokens,
        msSinceLastCall: input.msSinceLastCall,
        compactedSinceLastCall: input.compactedSinceLastCall,
        liveSignals: input.liveSignals,
        subtaskSpecSummary: input.subtaskSpecSummary,
        untrustedTaskText: input.untrustedTaskText,
      });

      let rawResponse;
      try {
        rawResponse = await decisionCaller(payload, input);
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        return buildSafeFallback({
          input,
          fallbackModel,
          fallbackEffort,
          signalTag: "adapter_error",
          reasonPrefix: "fallback_adapter_error",
          errorDetail: detail || "Injected decisionCaller threw an error.",
        });
      }

      try {
        return parseModelBackedResponse(rawResponse, input.routingLevel);
      } catch (err) {
        if (throwOnMalformedOutput) {
          throw err;
        }
        const detail = err instanceof Error ? err.message : String(err);
        return buildSafeFallback({
          input,
          fallbackModel,
          fallbackEffort,
          signalTag: "malformed_adapter_output",
          reasonPrefix: "fallback_invalid_engine_output",
          errorDetail: detail || "Injected decisionCaller returned malformed recommendation.",
        });
      }
    },
  });
}
