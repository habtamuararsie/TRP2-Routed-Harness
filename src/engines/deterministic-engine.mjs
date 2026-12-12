/**
 * Deterministic non-LLM advisory routing decision engine.
 *
 * Uses only structured session inputs (`liveSignals`, `routingLevel`,
 * `subtaskSpecSummary`, `touchedPaths`, `prefixTokens`, `compactedSinceLastCall`,
 * `currentModel`, and `currentEffort`). Never inspects `untrustedTaskText`,
 * enforces policy, holds provider credentials, or executes model calls.
 *
 * @module engines/deterministic-engine
 */

import {
  assertDecisionEngine,
  createEngineInput,
  validateEngineRecommendation,
} from "./interface.mjs";

/**
 * @typedef {Object} DeterministicEngineConfig
 * @property {string} [name]
 * @property {string} fastModel
 * @property {string} [balancedModel]
 * @property {string} strongModel
 * @property {string} [lowEffort]
 * @property {string} [mediumEffort]
 * @property {string} [highEffort]
 * @property {number} [repeatedEditThreshold]
 * @property {number} [stagnantTurnThreshold]
 * @property {number} [escalationSignalThreshold]
 * @property {number} [stepDownCleanTurnsThreshold]
 * @property {number} [multiFileThreshold]
 * @property {number} [steadyPrefixThreshold]
 */

function assertPositiveInt(value, label) {
  if (!Number.isInteger(value) || value < 1) {
    throw new TypeError(`${label} must be a positive integer.`);
  }
  return value;
}

/**
 * Construct a pure non-LLM advisory DecisionEngine from configured tier profiles.
 *
 * @param {DeterministicEngineConfig} config
 * @returns {import("./interface.mjs").DecisionEngine}
 */
export function createDeterministicEngine(config) {
  if (!config || typeof config !== "object") {
    throw new TypeError("DeterministicEngineConfig must be a non-null object.");
  }
  if (typeof config.fastModel !== "string" || config.fastModel.trim() === "") {
    throw new TypeError("DeterministicEngineConfig.fastModel must be a non-empty string.");
  }
  if (typeof config.strongModel !== "string" || config.strongModel.trim() === "") {
    throw new TypeError("DeterministicEngineConfig.strongModel must be a non-empty string.");
  }

  const name =
    typeof config.name === "string" && config.name.trim() !== ""
      ? config.name.trim()
      : "deterministic-heuristic";
  const fastModel = config.fastModel.trim();
  const strongModel = config.strongModel.trim();
  const balancedModel =
    typeof config.balancedModel === "string" && config.balancedModel.trim() !== ""
      ? config.balancedModel.trim()
      : strongModel;

  const lowEffort =
    typeof config.lowEffort === "string" && config.lowEffort.trim() !== ""
      ? config.lowEffort.trim()
      : "low";
  const mediumEffort =
    typeof config.mediumEffort === "string" && config.mediumEffort.trim() !== ""
      ? config.mediumEffort.trim()
      : "medium";
  const highEffort =
    typeof config.highEffort === "string" && config.highEffort.trim() !== ""
      ? config.highEffort.trim()
      : "high";

  const repeatedEditThreshold = assertPositiveInt(
    config.repeatedEditThreshold ?? 3,
    "repeatedEditThreshold"
  );
  const stagnantTurnThreshold = assertPositiveInt(
    config.stagnantTurnThreshold ?? 4,
    "stagnantTurnThreshold"
  );
  const escalationSignalThreshold = assertPositiveInt(
    config.escalationSignalThreshold ?? 2,
    "escalationSignalThreshold"
  );
  const stepDownCleanTurnsThreshold = assertPositiveInt(
    config.stepDownCleanTurnsThreshold ?? 2,
    "stepDownCleanTurnsThreshold"
  );
  const multiFileThreshold = assertPositiveInt(
    config.multiFileThreshold ?? 2,
    "multiFileThreshold"
  );
  const steadyPrefixThreshold = assertPositiveInt(
    config.steadyPrefixThreshold ?? 2000,
    "steadyPrefixThreshold"
  );

  const configuredModels = new Set([fastModel, balancedModel, strongModel]);

  return assertDecisionEngine({
    name,
    kind: "deterministic",

    /**
     * Produce a strictly advisory recommendation from non-untrusted session signals.
     *
     * @param {import("./interface.mjs").EngineInput} rawInput
     * @returns {import("./interface.mjs").EngineRecommendation}
     */
    recommend(rawInput) {
      const input = createEngineInput(rawInput);
      const { liveSignals } = input;

      // Collect non-untrusted live session stress indicators.
      // Note: untrustedTaskText is intentionally ignored here.
      const triggeredStressSignals = [];
      if (liveSignals.failedCommands > 0) {
        triggeredStressSignals.push("liveSignals.failedCommands");
      }
      if (liveSignals.failingTests > 0) {
        triggeredStressSignals.push("liveSignals.failingTests");
      }
      if (liveSignals.repeatedRegionEdits >= repeatedEditThreshold) {
        triggeredStressSignals.push("liveSignals.repeatedRegionEdits");
      }
      if (liveSignals.turnsWithoutProgress >= stagnantTurnThreshold) {
        triggeredStressSignals.push("liveSignals.turnsWithoutProgress");
      }

      if (triggeredStressSignals.length >= escalationSignalThreshold) {
        return validateEngineRecommendation({
          recommendedModel: strongModel,
          recommendedEffort: highEffort,
          confidence: 0.85,
          reason: `Detected ${triggeredStressSignals.length} live failure/stagnation signals (${triggeredStressSignals.join(", ")}); recommending escalation to strong tier.`,
          routingLevel: input.routingLevel,
          signalsUsed: triggeredStressSignals,
        });
      }

      if (triggeredStressSignals.length === 1) {
        const conservativeModel =
          input.currentModel === strongModel ? strongModel : balancedModel;
        const conservativeEffort =
          input.currentModel === strongModel
            ? input.currentEffort || highEffort
            : mediumEffort;
        return validateEngineRecommendation({
          recommendedModel: conservativeModel,
          recommendedEffort: conservativeEffort,
          confidence: 0.65,
          reason: `Single stress signal (${triggeredStressSignals[0]}) active; recommending cautious ${conservativeModel === strongModel ? "higher-tier" : "balanced"} handling.`,
          routingLevel: input.routingLevel,
          signalsUsed: [...triggeredStressSignals, "currentModel"],
        });
      }

      if (
        input.routingLevel === "subtask" &&
        typeof input.subtaskSpecSummary === "string" &&
        input.subtaskSpecSummary.trim() !== ""
      ) {
        return validateEngineRecommendation({
          recommendedModel: fastModel,
          recommendedEffort: lowEffort,
          confidence: 0.8,
          reason: "Bounded fresh-context sub-task with written spec and zero failure signals; recommending fast tier.",
          routingLevel: "subtask",
          signalsUsed: ["routingLevel", "subtaskSpecSummary", "liveSignals"],
        });
      }

      if (
        liveSignals.cleanTurns >= stepDownCleanTurnsThreshold &&
        input.currentModel === strongModel
      ) {
        const recoveryTarget = balancedModel !== strongModel ? balancedModel : fastModel;
        const recoveryEffort = balancedModel !== strongModel ? mediumEffort : lowEffort;
        return validateEngineRecommendation({
          recommendedModel: recoveryTarget,
          recommendedEffort: recoveryEffort,
          confidence: 0.7,
          reason: `Observed ${liveSignals.cleanTurns} consecutive clean turns on strong tier; suggesting recovery step-down subject to policy checks.`,
          routingLevel: input.routingLevel,
          signalsUsed: ["liveSignals.cleanTurns", "currentModel"],
        });
      }

      if (input.compactedSinceLastCall && input.touchedPaths.length >= multiFileThreshold) {
        return validateEngineRecommendation({
          recommendedModel: balancedModel,
          recommendedEffort: mediumEffort,
          confidence: 0.65,
          reason: "Context compacted before multi-file edit; recommending balanced continuity tier.",
          routingLevel: input.routingLevel,
          signalsUsed: ["compactedSinceLastCall", "touchedPaths"],
        });
      }

      if (
        input.prefixTokens >= steadyPrefixThreshold &&
        configuredModels.has(input.currentModel) &&
        !input.compactedSinceLastCall
      ) {
        return validateEngineRecommendation({
          recommendedModel: input.currentModel,
          recommendedEffort: input.currentEffort || mediumEffort,
          confidence: 0.75,
          reason: "Active session has substantial non-compacted prefix without stress signals; recommending staying on current tier.",
          routingLevel: input.routingLevel,
          signalsUsed: ["prefixTokens", "compactedSinceLastCall", "currentModel", "currentEffort"],
        });
      }

      if (input.touchedPaths.length >= multiFileThreshold) {
        return validateEngineRecommendation({
          recommendedModel: balancedModel,
          recommendedEffort: mediumEffort,
          confidence: 0.7,
          reason: "Multi-file session scope without failure signals; recommending medium-effort advisory route.",
          routingLevel: input.routingLevel,
          signalsUsed: ["touchedPaths", "liveSignals"],
        });
      }

      return validateEngineRecommendation({
        recommendedModel: fastModel,
        recommendedEffort: lowEffort,
        confidence: 0.8,
        reason: "Routine narrow-scope step with zero failure signals; recommending fast tier.",
        routingLevel: input.routingLevel,
        signalsUsed: ["touchedPaths", "turnIndex", "liveSignals"],
      });
    },
  });
}
