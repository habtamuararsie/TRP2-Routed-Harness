/**
 * DecisionResult contract combining advisory engine output with independent
 * policy rule evaluations and the authoritative final routing decision.
 *
 * @module policy/decision-result
 */

/** @typedef {"accepted" | "adjusted" | "rejected"} PolicyOutcome */
/** @typedef {"pass" | "adjust" | "reject" | "skip"} RuleAction */

/**
 * @typedef {Object} RuleEvaluation
 * @property {string} ruleId
 * @property {boolean} passed
 * @property {RuleAction} action
 * @property {string} detail
 */

/**
 * @typedef {Object} FinalRoutingSelection
 * @property {string | null} provider
 * @property {string | null} model
 * @property {string | null} effort
 * @property {number | null} tierRank
 */

/**
 * @typedef {Object} DecisionResult
 * @property {string} schemaVersion
 * @property {string} timestampUtc
 * @property {string} engineName
 * @property {string} policyVersion
 * @property {"between_call" | "subtask"} routingLevel
 * @property {import("../engines/interface.mjs").EngineRecommendation} engineRecommendation
 * @property {PolicyOutcome} outcome
 * @property {boolean} allowExecution
 * @property {boolean} switched
 * @property {string} primaryRuleFired
 * @property {boolean} floorEnforced
 * @property {boolean} routingDisabled
 * @property {readonly RuleEvaluation[]} rulesEvaluated
 * @property {FinalRoutingSelection} finalDecision
 */

/**
 * Construct an immutable DecisionResult record for downstream tracing and receipts.
 *
 * @param {Omit<DecisionResult, "schemaVersion" | "timestampUtc"> & { schemaVersion?: string, timestampUtc?: string }} params
 * @returns {DecisionResult}
 */
export function buildDecisionResult(params) {
  return Object.freeze({
    schemaVersion: params.schemaVersion ?? "1.0.0",
    timestampUtc: params.timestampUtc ?? new Date().toISOString(),
    engineName: params.engineName,
    policyVersion: params.policyVersion,
    routingLevel: params.routingLevel,
    engineRecommendation: params.engineRecommendation,
    outcome: params.outcome,
    allowExecution: Boolean(params.allowExecution),
    switched: Boolean(params.switched),
    primaryRuleFired: params.primaryRuleFired,
    floorEnforced: Boolean(params.floorEnforced),
    routingDisabled: Boolean(params.routingDisabled),
    rulesEvaluated: Object.freeze(params.rulesEvaluated.map((r) => Object.freeze({ ...r }))),
    finalDecision: Object.freeze({ ...params.finalDecision }),
  });
}
