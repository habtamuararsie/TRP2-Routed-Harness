/**
 * Decision-engine interface and pure validation helpers.
 *
 * Engines are strictly advisory: they must never enforce policy, access
 * provider credentials, or execute model calls inside the policy layer.
 *
 * @module engines/interface
 */

/** @typedef {"between_call" | "subtask"} RoutingLevel */

/**
 * @typedef {Object} LiveSessionSignals
 * @property {number} [failedCommands]
 * @property {number} [failingTests]
 * @property {number} [repeatedRegionEdits]
 * @property {number} [turnsWithoutProgress]
 * @property {number} [cleanTurns]
 */

/**
 * @typedef {Object} EngineInput
 * @property {string} taskId
 * @property {number} turnIndex
 * @property {RoutingLevel} routingLevel
 * @property {readonly string[]} touchedPaths
 * @property {string} currentModel
 * @property {string} currentEffort
 * @property {number} prefixTokens
 * @property {number} msSinceLastCall
 * @property {boolean} compactedSinceLastCall
 * @property {LiveSessionSignals} liveSignals
 * @property {string} [subtaskSpecSummary]
 * @property {string} [untrustedTaskText]
 */

/**
 * @typedef {Object} EngineRecommendation
 * @property {string} recommendedModel
 * @property {string} recommendedEffort
 * @property {number} confidence
 * @property {string} reason
 * @property {RoutingLevel} [routingLevel]
 * @property {readonly string[]} [signalsUsed]
 */

/**
 * @typedef {Object} DecisionEngine
 * @property {string} name
 * @property {"deterministic" | "model_backed"} kind
 * @property {(input: EngineInput) => Promise<EngineRecommendation> | EngineRecommendation} recommend
 */

const VALID_ROUTING_LEVELS = new Set(["between_call", "subtask"]);

/**
 * Normalize and shallow-freeze engine inputs without trusting natural-language task text.
 *
 * @param {EngineInput} raw
 * @returns {EngineInput}
 */
export function createEngineInput(raw) {
  if (!raw || typeof raw !== "object") {
    throw new TypeError("EngineInput must be a non-null object.");
  }
  if (typeof raw.taskId !== "string" || raw.taskId.trim() === "") {
    throw new TypeError("EngineInput.taskId must be a non-empty string.");
  }
  if (!Number.isInteger(raw.turnIndex) || raw.turnIndex < 0) {
    throw new TypeError("EngineInput.turnIndex must be a non-negative integer.");
  }
  if (!VALID_ROUTING_LEVELS.has(raw.routingLevel)) {
    throw new TypeError("EngineInput.routingLevel must be 'between_call' or 'subtask'.");
  }
  if (!Array.isArray(raw.touchedPaths)) {
    throw new TypeError("EngineInput.touchedPaths must be an array of strings.");
  }

  const signals = raw.liveSignals ?? {};
  return Object.freeze({
    taskId: raw.taskId,
    turnIndex: raw.turnIndex,
    routingLevel: raw.routingLevel,
    touchedPaths: Object.freeze([...raw.touchedPaths]),
    currentModel: String(raw.currentModel ?? ""),
    currentEffort: String(raw.currentEffort ?? ""),
    prefixTokens: Number(raw.prefixTokens ?? 0),
    msSinceLastCall: Number(raw.msSinceLastCall ?? 0),
    compactedSinceLastCall: Boolean(raw.compactedSinceLastCall),
    liveSignals: Object.freeze({
      failedCommands: Number(signals.failedCommands ?? 0),
      failingTests: Number(signals.failingTests ?? 0),
      repeatedRegionEdits: Number(signals.repeatedRegionEdits ?? 0),
      turnsWithoutProgress: Number(signals.turnsWithoutProgress ?? 0),
      cleanTurns: Number(signals.cleanTurns ?? 0),
    }),
    subtaskSpecSummary: raw.subtaskSpecSummary ? String(raw.subtaskSpecSummary) : undefined,
    untrustedTaskText: raw.untrustedTaskText ? String(raw.untrustedTaskText) : undefined,
  });
}

/**
 * Validate and normalize an engine recommendation object.
 *
 * @param {unknown} raw
 * @returns {EngineRecommendation}
 */
export function validateEngineRecommendation(raw) {
  if (!raw || typeof raw !== "object") {
    throw new TypeError("EngineRecommendation must be a non-null object.");
  }
  const rec = /** @type {Record<string, unknown>} */ (raw);

  if (typeof rec.recommendedModel !== "string" || rec.recommendedModel.trim() === "") {
    throw new TypeError("EngineRecommendation.recommendedModel must be a non-empty string.");
  }
  if (typeof rec.recommendedEffort !== "string" || rec.recommendedEffort.trim() === "") {
    throw new TypeError("EngineRecommendation.recommendedEffort must be a non-empty string.");
  }
  if (
    typeof rec.confidence !== "number" ||
    !Number.isFinite(rec.confidence) ||
    rec.confidence < 0 ||
    rec.confidence > 1
  ) {
    throw new RangeError("EngineRecommendation.confidence must be a finite number in [0, 1].");
  }
  if (typeof rec.reason !== "string" || rec.reason.trim() === "") {
    throw new TypeError("EngineRecommendation.reason must be a non-empty string.");
  }
  if (rec.routingLevel !== undefined && !VALID_ROUTING_LEVELS.has(/** @type {string} */ (rec.routingLevel))) {
    throw new TypeError("EngineRecommendation.routingLevel must be 'between_call' or 'subtask'.");
  }

  const signalsUsed = Array.isArray(rec.signalsUsed) ? rec.signalsUsed.map(String) : [];

  return Object.freeze({
    recommendedModel: rec.recommendedModel.trim(),
    recommendedEffort: rec.recommendedEffort.trim(),
    confidence: rec.confidence,
    reason: rec.reason.trim(),
    routingLevel: /** @type {RoutingLevel | undefined} */ (rec.routingLevel),
    signalsUsed: Object.freeze(signalsUsed),
  });
}

/**
 * Verify that an object satisfies the advisory DecisionEngine contract.
 *
 * @param {unknown} engine
 * @returns {DecisionEngine}
 */
export function assertDecisionEngine(engine) {
  if (!engine || typeof engine !== "object") {
    throw new TypeError("DecisionEngine must be an object.");
  }
  const candidate = /** @type {Record<string, unknown>} */ (engine);
  if (typeof candidate.name !== "string" || candidate.name.trim() === "") {
    throw new TypeError("DecisionEngine.name must be a non-empty string.");
  }
  if (candidate.kind !== "deterministic" && candidate.kind !== "model_backed") {
    throw new TypeError("DecisionEngine.kind must be 'deterministic' or 'model_backed'.");
  }
  if (typeof candidate.recommend !== "function") {
    throw new TypeError("DecisionEngine.recommend must be a function.");
  }
  return /** @type {DecisionEngine} */ (engine);
}
