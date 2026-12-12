/**
 * Append-only JSONL decision-trace and post-call actual-usage writer.
 *
 * Writes one deterministic JSONL file per run under `<tracesDir>/<runId>.jsonl`.
 * Keeps pre-call economics estimates strictly separate from post-call usage,
 * represents unavailable fields explicitly, and blocks credentials, API keys,
 * secrets, and raw sensitive task prompt text from entering trace files.
 *
 * @module telemetry/trace-writer
 */

import { appendFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { validateEngineRecommendation } from "../engines/interface.mjs";

export const TRACE_SCHEMA_VERSION = "1.0.0";

const SAFE_RUN_ID_RE = /^[A-Za-z0-9._-]+$/;

const PROHIBITED_RAW_KEYS = new Set([
  "untrustedtasktext",
  "rawtasktext",
  "rawprompt",
  "systemprompt",
  "fullconversationhistory",
  "parentmessages",
  "parentthinkingblocks",
  "apikey",
  "api_key",
  "secret",
  "secretkey",
  "clientsecret",
  "password",
  "authorization",
  "authheader",
  "bearertoken",
  "accesstoken",
  "refreshtoken",
  "privatekey",
  "credentials",
]);

const SECRET_VALUE_PATTERNS = [
  /\bsk-[A-Za-z0-9_-]{12,}\b/,
  /\bsk-ant-[A-Za-z0-9_-]{10,}\b/,
  /\bAIza[0-9A-Za-z_-]{20,}\b/,
  /\bghp_[A-Za-z0-9]{20,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}\b/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

/**
 * Recursively sort object keys so JSONL serialization is deterministic.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function stableStringify(value) {
  function canonicalize(node) {
    if (node === null || typeof node !== "object") {
      return node;
    }
    if (Array.isArray(node)) {
      return node.map(canonicalize);
    }
    const sorted = {};
    for (const key of Object.keys(node).sort()) {
      const val = /** @type {Record<string, unknown>} */ (node)[key];
      if (val !== undefined) {
        sorted[key] = canonicalize(val);
      }
    }
    return sorted;
  }
  return JSON.stringify(canonicalize(value));
}

function assertSafeRunId(runId) {
  if (typeof runId !== "string" || !SAFE_RUN_ID_RE.test(runId) || runId.includes("..")) {
    throw new TypeError(
      "runId must match /^[A-Za-z0-9._-]+$/ and must not contain path traversal segments."
    );
  }
  return runId;
}

function assertNonEmptyString(val, label) {
  if (typeof val !== "string" || val.trim() === "") {
    throw new TypeError(`${label} must be a non-empty string.`);
  }
  return val.trim();
}

function assertValidIsoTimestamp(ts, label) {
  const s = assertNonEmptyString(ts, label);
  if (Number.isNaN(Date.parse(s))) {
    throw new TypeError(`${label} must be a valid ISO-8601 timestamp.`);
  }
  return s;
}

/**
 * Scan any nested object/array/string for prohibited field names or secret patterns.
 *
 * @param {unknown} node
 * @param {string} path
 */
export function assertNoSecretsOrProhibitedFields(node, path = "record") {
  if (node === null || node === undefined) return;
  if (typeof node === "string") {
    for (const pattern of SECRET_VALUE_PATTERNS) {
      if (pattern.test(node)) {
        throw new TypeError(`Refusing to serialize potential secret/credential at ${path}.`);
      }
    }
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((item, idx) => assertNoSecretsOrProhibitedFields(item, `${path}[${idx}]`));
    return;
  }
  if (typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      const normalizedKey = key.toLowerCase();
      if (PROHIBITED_RAW_KEYS.has(normalizedKey)) {
        throw new TypeError(`Prohibited sensitive/raw field '${key}' rejected at ${path}.${key}.`);
      }
      assertNoSecretsOrProhibitedFields(value, `${path}.${key}`);
    }
  }
}

function resolveNullableString(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new TypeError("Expected string or null.");
  }
  return value.trim() === "" ? null : value.trim();
}

function resolveNullableNumber(value, label) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError(`${label} must be a finite number or null.`);
  }
  return value;
}

function resolveNullableNonNegInt(value, label) {
  if (value === undefined || value === null) return null;
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative integer or null.`);
  }
  return value;
}

function normalizeEconomicsSnapshot(economicsEstimate) {
  if (!economicsEstimate) {
    return Object.freeze({
      status: "unavailable",
      isEstimate: true,
      isActualBilledUsage: false,
      stayCostUsd: null,
      switchCostUsd: null,
      stayCacheState: null,
      switchCacheState: null,
      stayCacheWarmAssumed: null,
      writePremiumApplied: null,
      horizonCalls: null,
      horizonStayTotalUsd: null,
      horizonSwitchTotalUsd: null,
      nextCallNetSavingsUsd: null,
      missingFields: Object.freeze(["economics_estimate_not_computed"]),
      reason: "Pre-call economics estimate unavailable.",
    });
  }

  return Object.freeze({
    status: economicsEstimate.status === "estimated" ? "estimated" : economicsEstimate.status === "unknown" ? "unknown" : "unavailable",
    isEstimate: true,
    isActualBilledUsage: false,
    stayCostUsd: economicsEstimate.stayCostUsd ?? null,
    switchCostUsd: economicsEstimate.switchCostUsd ?? null,
    stayCacheState: economicsEstimate.stayEstimate?.cacheState ?? economicsEstimate.stayCacheState ?? null,
    switchCacheState: economicsEstimate.switchEstimate?.cacheState ?? economicsEstimate.switchCacheState ?? null,
    stayCacheWarmAssumed:
      economicsEstimate.stayEstimate?.cacheWarmAssumed ?? economicsEstimate.stayCacheWarmAssumed ?? null,
    writePremiumApplied:
      economicsEstimate.switchEstimate?.writePremiumApplied ?? economicsEstimate.writePremiumApplied ?? null,
    horizonCalls: economicsEstimate.horizon?.calls ?? economicsEstimate.horizonCalls ?? null,
    horizonStayTotalUsd:
      economicsEstimate.horizon?.stayTotalEstimatedUsd ?? economicsEstimate.horizonStayTotalUsd ?? null,
    horizonSwitchTotalUsd:
      economicsEstimate.horizon?.switchTotalEstimatedUsd ?? economicsEstimate.horizonSwitchTotalUsd ?? null,
    nextCallNetSavingsUsd: economicsEstimate.nextCallNetSavingsUsd ?? null,
    missingFields: Object.freeze([...(economicsEstimate.missingFields ?? [])]),
    reason:
      economicsEstimate.reason ??
      economicsEstimate.stayEstimate?.reason ??
      economicsEstimate.switchEstimate?.reason ??
      null,
  });
}

function normalizeContextSnapshot(contextIntegrity) {
  if (!contextIntegrity) {
    return Object.freeze({
      available: false,
      contextGeneration: null,
      compactedSinceLastCall: null,
      prefixAssumptionValid: null,
      cacheHitObserved: null,
      thinkingBlocksExcludedCount: null,
      excludedThinkingBlocks: Object.freeze([]),
      reconstructedThinkingBlocks: null,
      subtaskContextBoundary: null,
      prefixPurityAllowed: null,
    });
  }

  const excluded = Array.isArray(contextIntegrity.excludedThinkingBlocks)
    ? contextIntegrity.excludedThinkingBlocks.map((b) =>
        Object.freeze({
          blockId: b.blockId ?? null,
          originModel: b.originModel ?? null,
          originProvider: b.originProvider ?? null,
          reason: String(b.reason ?? "excluded"),
        })
      )
    : [];

  return Object.freeze({
    available: true,
    contextGeneration: contextIntegrity.contextGeneration ?? null,
    compactedSinceLastCall:
      contextIntegrity.compactedSinceLastCall !== undefined
        ? Boolean(contextIntegrity.compactedSinceLastCall)
        : null,
    prefixAssumptionValid:
      contextIntegrity.prefixAssumptionValid !== undefined
        ? Boolean(contextIntegrity.prefixAssumptionValid)
        : null,
    cacheHitObserved: false,
    thinkingBlocksExcludedCount:
      contextIntegrity.thinkingBlocksExcludedCount ?? excluded.length,
    excludedThinkingBlocks: Object.freeze(excluded),
    reconstructedThinkingBlocks:
      contextIntegrity.reconstructedThinkingBlocks !== undefined
        ? Boolean(contextIntegrity.reconstructedThinkingBlocks)
        : false,
    subtaskContextBoundary: resolveNullableString(contextIntegrity.subtaskContextBoundary),
    prefixPurityAllowed:
      contextIntegrity.prefixPurityAllowed !== undefined
        ? Boolean(contextIntegrity.prefixPurityAllowed)
        : null,
  });
}

/**
 * Construct and validate a canonical `routing_decision` JSONL record.
 * Strips `untrustedTaskText` into boolean `untrustedTextPresent` and rejects
 * secrets/prohibited fields.
 *
 * @param {Object} params
 */
export function buildDecisionTraceRecord({
  runId,
  decisionId,
  decisionSeq,
  timestampUtc = new Date().toISOString(),
  engineVersion = null,
  engineInput,
  engineKind = "unknown",
  policyContext = {},
  decisionResult,
  activeProvider = null,
  proposedProvider = null,
  economicsEstimate = null,
  contextIntegrity = null,
}) {
  const safeRunId = assertSafeRunId(runId);
  const safeDecisionId = assertNonEmptyString(decisionId, "decisionId");
  if (!Number.isInteger(decisionSeq) || decisionSeq < 1) {
    throw new RangeError("decisionSeq must be a positive integer.");
  }
  const safeTs = assertValidIsoTimestamp(timestampUtc, "timestampUtc");

  if (!engineInput || typeof engineInput !== "object") {
    throw new TypeError("engineInput is required to build a decision trace record.");
  }
  if (!decisionResult || typeof decisionResult !== "object") {
    throw new TypeError("decisionResult is required to build a decision trace record.");
  }

  // Verify no secret strings exist even in sanitized or redacted text
  assertNoSecretsOrProhibitedFields(engineInput.touchedPaths, "engineInput.touchedPaths");
  assertNoSecretsOrProhibitedFields(engineInput.subtaskSpecSummary, "engineInput.subtaskSpecSummary");
  assertNoSecretsOrProhibitedFields(decisionResult, "decisionResult");

  const rec = validateEngineRecommendation(decisionResult.engineRecommendation);

  const untrustedTextPresent = Boolean(
    engineInput.untrustedTaskText !== undefined &&
      engineInput.untrustedTaskText !== null &&
      String(engineInput.untrustedTaskText).length > 0
  ) || Boolean(policyContext.untrustedTextPresent);

  const routingLevel = decisionResult.routingLevel ?? engineInput.routingLevel;
  if (routingLevel !== "between_call" && routingLevel !== "subtask") {
    throw new TypeError("routingLevel must be 'between_call' or 'subtask'.");
  }

  const normalizedRecord = Object.freeze({
    schemaVersion: TRACE_SCHEMA_VERSION,
    eventType: "routing_decision",
    runId: safeRunId,
    decisionId: safeDecisionId,
    decisionSeq,
    timestampUtc: safeTs,
    taskId: assertNonEmptyString(engineInput.taskId, "engineInput.taskId"),
    routingLevel,
    engine: Object.freeze({
      name: assertNonEmptyString(decisionResult.engineName, "decisionResult.engineName"),
      kind:
        engineKind === "deterministic" || engineKind === "model_backed"
          ? engineKind
          : "unknown",
      version: resolveNullableString(engineVersion),
    }),
    engineInput: Object.freeze({
      turnIndex: Number(engineInput.turnIndex),
      touchedPaths: Object.freeze([...engineInput.touchedPaths].map(String)),
      currentModel: String(engineInput.currentModel ?? ""),
      currentEffort: String(engineInput.currentEffort ?? ""),
      prefixTokens: Number(engineInput.prefixTokens ?? 0),
      msSinceLastCall:
        engineInput.msSinceLastCall === null || engineInput.msSinceLastCall === undefined
          ? null
          : Number(engineInput.msSinceLastCall),
      compactedSinceLastCall: Boolean(engineInput.compactedSinceLastCall),
      liveSignals: Object.freeze({
        failedCommands: Number(engineInput.liveSignals?.failedCommands ?? 0),
        failingTests: Number(engineInput.liveSignals?.failingTests ?? 0),
        repeatedRegionEdits: Number(engineInput.liveSignals?.repeatedRegionEdits ?? 0),
        turnsWithoutProgress: Number(engineInput.liveSignals?.turnsWithoutProgress ?? 0),
        cleanTurns: Number(engineInput.liveSignals?.cleanTurns ?? 0),
      }),
      subtaskSpecSummary:
        routingLevel === "subtask" ? resolveNullableString(engineInput.subtaskSpecSummary) : null,
      untrustedTextPresent,
      turnsSinceLastSwitch: Number(policyContext.turnsSinceLastSwitch ?? 0),
      cumulativeCostUsd:
        policyContext.cumulativeCostUsd === null
          ? null
          : Number(policyContext.cumulativeCostUsd ?? 0),
      routingDisabled: Boolean(policyContext.routingDisabled),
      pinnedModelId: resolveNullableString(policyContext.pinnedModelId),
      pinnedEffort: resolveNullableString(policyContext.pinnedEffort),
    }),
    engineRecommendation: rec,
    policyEvaluation: Object.freeze({
      policyVersion: assertNonEmptyString(decisionResult.policyVersion, "policyVersion"),
      primaryRuleFired: assertNonEmptyString(decisionResult.primaryRuleFired, "primaryRuleFired"),
      outcome: decisionResult.outcome,
      allowExecution: Boolean(decisionResult.allowExecution),
      switched: Boolean(decisionResult.switched),
      floorEnforced: Boolean(decisionResult.floorEnforced),
      routingDisabled: Boolean(decisionResult.routingDisabled),
      rulesEvaluated: Object.freeze(
        decisionResult.rulesEvaluated.map((r) =>
          Object.freeze({
            ruleId: assertNonEmptyString(r.ruleId, "ruleId"),
            passed: Boolean(r.passed),
            action: String(r.action),
            detail: String(r.detail),
          })
        )
      ),
    }),
    activeBefore: Object.freeze({
      provider: resolveNullableString(activeProvider),
      model: String(engineInput.currentModel ?? ""),
      effort: String(engineInput.currentEffort ?? ""),
    }),
    proposedSelection: Object.freeze({
      provider: resolveNullableString(proposedProvider),
      model: rec.recommendedModel,
      effort: rec.recommendedEffort,
    }),
    finalDecision: Object.freeze({
      provider: resolveNullableString(decisionResult.finalDecision?.provider),
      model: resolveNullableString(decisionResult.finalDecision?.model),
      effort: resolveNullableString(decisionResult.finalDecision?.effort),
      tierRank:
        decisionResult.finalDecision?.tierRank === undefined
          ? null
          : decisionResult.finalDecision.tierRank,
    }),
    decisionReason: `${decisionResult.outcome}:${decisionResult.primaryRuleFired} — ${rec.reason}`,
    economicsEstimate: normalizeEconomicsSnapshot(economicsEstimate),
    contextIntegrity: normalizeContextSnapshot(contextIntegrity),
  });

  return validateDecisionTraceRecord(normalizedRecord);
}

/**
 * Validate a parsed or newly built `routing_decision` trace record.
 *
 * @param {unknown} raw
 */
export function validateDecisionTraceRecord(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new TypeError("Decision trace record must be a plain object.");
  }
  assertNoSecretsOrProhibitedFields(raw, "decisionRecord");
  const r = /** @type {Record<string, unknown>} */ (raw);

  if (r.schemaVersion !== TRACE_SCHEMA_VERSION) {
    throw new TypeError(`Unsupported or missing trace schemaVersion: ${String(r.schemaVersion)}.`);
  }
  if (r.eventType !== "routing_decision") {
    throw new TypeError("Decision trace record eventType must be 'routing_decision'.");
  }
  assertSafeRunId(r.runId);
  assertNonEmptyString(r.decisionId, "decisionId");
  if (!Number.isInteger(r.decisionSeq) || /** @type {number} */ (r.decisionSeq) < 1) {
    throw new TypeError("decisionSeq must be a positive integer.");
  }
  assertValidIsoTimestamp(r.timestampUtc, "timestampUtc");
  assertNonEmptyString(r.taskId, "taskId");
  if (r.routingLevel !== "between_call" && r.routingLevel !== "subtask") {
    throw new TypeError("routingLevel must be 'between_call' or 'subtask'.");
  }

  const eng = /** @type {Record<string, unknown> | undefined} */ (r.engine);
  if (!eng || typeof eng !== "object") {
    throw new TypeError("Decision trace record missing engine object.");
  }
  assertNonEmptyString(eng.name, "engine.name");

  const inp = /** @type {Record<string, unknown> | undefined} */ (r.engineInput);
  if (!inp || typeof inp !== "object" || !Array.isArray(inp.touchedPaths)) {
    throw new TypeError("Decision trace record missing engineInput.touchedPaths.");
  }
  if (!Number.isInteger(inp.turnIndex) || /** @type {number} */ (inp.turnIndex) < 0) {
    throw new TypeError("engineInput.turnIndex must be a non-negative integer.");
  }

  validateEngineRecommendation(r.engineRecommendation);

  const pol = /** @type {Record<string, unknown> | undefined} */ (r.policyEvaluation);
  if (!pol || typeof pol !== "object") {
    throw new TypeError("Decision trace record missing policyEvaluation.");
  }
  assertNonEmptyString(pol.policyVersion, "policyEvaluation.policyVersion");
  assertNonEmptyString(pol.primaryRuleFired, "policyEvaluation.primaryRuleFired");
  if (!["accepted", "adjusted", "rejected"].includes(String(pol.outcome))) {
    throw new TypeError("policyEvaluation.outcome must be accepted, adjusted, or rejected.");
  }
  if (!Array.isArray(pol.rulesEvaluated)) {
    throw new TypeError("policyEvaluation.rulesEvaluated must be an array.");
  }

  if (!r.finalDecision || typeof r.finalDecision !== "object") {
    throw new TypeError("Decision trace record missing finalDecision.");
  }
  assertNonEmptyString(r.decisionReason, "decisionReason");

  const econ = /** @type {Record<string, unknown> | undefined} */ (r.economicsEstimate);
  if (!econ || typeof econ !== "object" || econ.isActualBilledUsage !== false) {
    throw new TypeError(
      "economicsEstimate must be present with isActualBilledUsage === false."
    );
  }

  if (!r.contextIntegrity || typeof r.contextIntegrity !== "object") {
    throw new TypeError("Decision trace record missing contextIntegrity object.");
  }

  return r;
}

/**
 * Construct and validate a separate post-call `actual_usage` event linked to `decisionId`.
 * Never substitutes estimated cost for actual billing.
 *
 * @param {Object} params
 */
export function buildActualUsageEvent({
  runId,
  usageEventId,
  decisionId,
  timestampUtc = new Date().toISOString(),
  status = "recorded",
  actualProvider = null,
  actualModel = null,
  inputTokens = null,
  cachedInputTokens = null,
  uncachedInputTokens = null,
  cacheWriteTokens = null,
  outputTokens = null,
  reasoningTokens = null,
  tokenAccountingMode = "unspecified",
  providerReportedCostUsd = null,
  usageSource = "provider_reported",
  billingVerified,
  callOutcome = "success",
  latencyMs = null,
  unavailableReason = null,
}) {
  const safeRunId = assertSafeRunId(runId);
  const safeUsageId = assertNonEmptyString(usageEventId, "usageEventId");
  const safeDecisionId = assertNonEmptyString(decisionId, "decisionId");
  const safeTs = assertValidIsoTimestamp(timestampUtc, "timestampUtc");

  if (!["recorded", "unavailable", "failed"].includes(status)) {
    throw new TypeError("actual_usage status must be 'recorded', 'unavailable', or 'failed'.");
  }
  if (!["provider_reported", "provider_partial", "unavailable"].includes(usageSource)) {
    throw new TypeError(
      "actual_usage usageSource must be 'provider_reported', 'provider_partial', or 'unavailable'."
    );
  }
  if (!["success", "error", "timeout", "aborted", "unavailable"].includes(callOutcome)) {
    throw new TypeError("Invalid actual_usage callOutcome.");
  }

  const effectiveSource = status === "unavailable" ? "unavailable" : usageSource;
  const effectiveCost =
    status === "unavailable"
      ? null
      : resolveNullableNumber(providerReportedCostUsd, "providerReportedCostUsd");

  if (effectiveCost !== null && effectiveCost < 0) {
    throw new RangeError("providerReportedCostUsd cannot be negative.");
  }

  const computedVerified =
    billingVerified !== undefined
      ? Boolean(billingVerified)
      : status === "recorded" && effectiveSource === "provider_reported" && effectiveCost !== null;

  if (computedVerified && (status !== "recorded" || effectiveCost === null || effectiveSource === "unavailable")) {
    throw new TypeError(
      "billingVerified cannot be true when usage is unavailable or providerReportedCostUsd is null."
    );
  }

  const normalizedRecord = Object.freeze({
    schemaVersion: TRACE_SCHEMA_VERSION,
    eventType: "actual_usage",
    runId: safeRunId,
    usageEventId: safeUsageId,
    decisionId: safeDecisionId,
    timestampUtc: safeTs,
    status,
    actualProvider: resolveNullableString(actualProvider),
    actualModel: resolveNullableString(actualModel),
    tokenAccountingMode,
    usage: Object.freeze({
      inputTokens: resolveNullableNonNegInt(inputTokens, "inputTokens"),
      cachedInputTokens: resolveNullableNonNegInt(cachedInputTokens, "cachedInputTokens"),
      uncachedInputTokens: resolveNullableNonNegInt(uncachedInputTokens, "uncachedInputTokens"),
      cacheWriteTokens: resolveNullableNonNegInt(cacheWriteTokens, "cacheWriteTokens"),
      outputTokens: resolveNullableNonNegInt(outputTokens, "outputTokens"),
      reasoningTokens: resolveNullableNonNegInt(reasoningTokens, "reasoningTokens"),
    }),
    providerReportedCostUsd: effectiveCost,
    usageSource: effectiveSource,
    billingVerified: computedVerified,
    callOutcome,
    latencyMs: latencyMs === null || latencyMs === undefined ? null : (() => {
      const n = resolveNullableNumber(latencyMs, "latencyMs");
      if (n !== null && n < 0) throw new RangeError("latencyMs cannot be negative.");
      return n;
    })(),
    unavailableReason: resolveNullableString(unavailableReason),
  });

  return validateActualUsageEvent(normalizedRecord);
}

/**
 * Validate an `actual_usage` event including flexible cross-provider token checks.
 *
 * @param {unknown} raw
 */
export function validateActualUsageEvent(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new TypeError("Actual usage event must be a plain object.");
  }
  assertNoSecretsOrProhibitedFields(raw, "actualUsageEvent");
  const e = /** @type {Record<string, unknown>} */ (raw);

  if (e.isEstimate === true || e.usageSource === "estimated") {
    throw new TypeError("Estimated costs cannot be submitted as an actual_usage event.");
  }
  if (e.schemaVersion !== TRACE_SCHEMA_VERSION) {
    throw new TypeError(`Unsupported actual_usage schemaVersion: ${String(e.schemaVersion)}.`);
  }
  if (e.eventType !== "actual_usage") {
    throw new TypeError("Actual usage eventType must be 'actual_usage'.");
  }
  assertSafeRunId(e.runId);
  assertNonEmptyString(e.usageEventId, "usageEventId");
  assertNonEmptyString(e.decisionId, "decisionId");
  assertValidIsoTimestamp(e.timestampUtc, "timestampUtc");

  if (!["recorded", "unavailable", "failed"].includes(String(e.status))) {
    throw new TypeError("Invalid actual_usage status.");
  }
  if (
    e.billingVerified === true &&
    (e.providerReportedCostUsd === null ||
      e.status !== "recorded" ||
      e.usageSource !== "provider_reported")
  ) {
    throw new TypeError(
      "billingVerified requires status === 'recorded', usageSource === 'provider_reported', and non-null providerReportedCostUsd."
    );
  }

  const u = /** @type {Record<string, unknown> | undefined} */ (e.usage);
  if (!u || typeof u !== "object") {
    throw new TypeError("actual_usage event missing usage object.");
  }
  const input = resolveNullableNonNegInt(u.inputTokens, "usage.inputTokens");
  const cached = resolveNullableNonNegInt(u.cachedInputTokens, "usage.cachedInputTokens");
  const uncached = resolveNullableNonNegInt(u.uncachedInputTokens, "usage.uncachedInputTokens");
  const write = resolveNullableNonNegInt(u.cacheWriteTokens, "usage.cacheWriteTokens");
  resolveNullableNonNegInt(u.outputTokens, "usage.outputTokens");
  resolveNullableNonNegInt(u.reasoningTokens, "usage.reasoningTokens");

  const mode = String(e.tokenAccountingMode ?? "unspecified");
  if (mode === "total_includes_cache") {
    if (input !== null && cached !== null && uncached !== null) {
      if (cached + uncached + (write ?? 0) !== input) {
        throw new RangeError(
          `Token mismatch under total_includes_cache: cached (${cached}) + uncached (${uncached}) + write (${write ?? 0}) !== input (${input}).`
        );
      }
    }
  } else if (mode === "uncached_separate") {
    if (input !== null && uncached !== null && uncached !== input) {
      throw new RangeError(
        `Token mismatch under uncached_separate: uncachedInputTokens (${uncached}) !== inputTokens (${input}).`
      );
    }
  } else {
    // Provider-agnostic sanity check: if uncached < input then input represents inclusive total,
    // so cached + uncached cannot exceed total inputTokens.
    if (input !== null && uncached !== null && cached !== null && uncached < input && cached + uncached > input) {
      throw new RangeError(
        `Contradictory token counts: cached (${cached}) + uncached (${uncached}) > inclusive inputTokens (${input}).`
      );
    }
  }

  return e;
}

const VALID_CONTROL_ACTIONS = new Set([
  "routing_disabled",
  "routing_re_enabled",
  "pin_updated",
  "untrusted_pin_attempt_blocked",
]);

/**
 * Build and validate an auditable `routing_control` trace event.
 *
 * @param {Object} params
 */
export function buildControlAuditEvent({
  runId,
  controlEventId,
  timestampUtc = new Date().toISOString(),
  action,
  routingDisabled,
  pinnedSelection = null,
  activeSelection = null,
  source = "user_command",
  reason,
}) {
  const safeRunId = assertSafeRunId(runId);
  const safeControlId = assertNonEmptyString(controlEventId, "controlEventId");
  const safeTs = assertValidIsoTimestamp(timestampUtc, "timestampUtc");
  if (!VALID_CONTROL_ACTIONS.has(String(action))) {
    throw new TypeError(`Unsupported routing_control action '${String(action)}'.`);
  }
  const safeSource = assertNonEmptyString(source, "source");
  const safeReason = assertNonEmptyString(reason, "reason");

  const normalized = Object.freeze({
    schemaVersion: TRACE_SCHEMA_VERSION,
    eventType: "routing_control",
    runId: safeRunId,
    controlEventId: safeControlId,
    timestampUtc: safeTs,
    action,
    routingDisabled: Boolean(routingDisabled),
    pinnedSelection: pinnedSelection
      ? Object.freeze({
          provider: resolveNullableString(pinnedSelection.provider),
          model: resolveNullableString(pinnedSelection.model),
          effort: resolveNullableString(pinnedSelection.effort),
        })
      : null,
    activeSelection: activeSelection
      ? Object.freeze({
          provider: resolveNullableString(activeSelection.provider),
          model: resolveNullableString(activeSelection.model),
          effort: resolveNullableString(activeSelection.effort),
        })
      : null,
    source: safeSource,
    reason: safeReason,
  });

  return validateControlAuditEvent(normalized);
}

/**
 * Validate a `routing_control` trace event.
 *
 * @param {unknown} raw
 */
export function validateControlAuditEvent(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new TypeError("Control audit event must be a plain object.");
  }
  assertNoSecretsOrProhibitedFields(raw, "controlAuditEvent");
  const c = /** @type {Record<string, unknown>} */ (raw);

  if (c.schemaVersion !== TRACE_SCHEMA_VERSION) {
    throw new TypeError(`Unsupported routing_control schemaVersion: ${String(c.schemaVersion)}.`);
  }
  if (c.eventType !== "routing_control") {
    throw new TypeError("Control audit eventType must be 'routing_control'.");
  }
  assertSafeRunId(c.runId);
  assertNonEmptyString(c.controlEventId, "controlEventId");
  assertValidIsoTimestamp(c.timestampUtc, "timestampUtc");
  if (!VALID_CONTROL_ACTIONS.has(String(c.action))) {
    throw new TypeError(`Invalid routing_control action '${String(c.action)}'.`);
  }
  assertNonEmptyString(c.source, "source");
  assertNonEmptyString(c.reason, "reason");

  return c;
}

async function readExistingTraceEvents(filePath) {
  let content;
  try {
    content = await readFile(filePath, "utf8");
  } catch (err) {
    if (/** @type {NodeJS.ErrnoException} */ (err).code === "ENOENT") {
      return [];
    }
    throw err;
  }

  const events = [];
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed === "") continue;
    events.push(JSON.parse(trimmed));
  }
  return events;
}

/**
 * Create an append-only JSONL trace writer bound to `<tracesDir>/<runId>.jsonl`.
 *
 * @param {Object} params
 * @param {string} params.runId
 * @param {string} [params.tracesDir]
 */
export function createJsonlTraceWriter({ runId, tracesDir = "traces" }) {
  const safeRunId = assertSafeRunId(runId);
  const filePath = join(tracesDir, `${safeRunId}.jsonl`);

  return Object.freeze({
    runId: safeRunId,
    filePath,

    /**
     * Append a validated `routing_decision` line without touching prior lines.
     * Rejects duplicate `decisionId` entries or mismatched `runId`.
     *
     * @param {unknown} rawRecord
     */
    async appendDecision(rawRecord) {
      const record = validateDecisionTraceRecord(rawRecord);
      if (record.runId !== safeRunId) {
        throw new TypeError(
          `Trace record runId '${record.runId}' does not match writer runId '${safeRunId}'.`
        );
      }

      await mkdir(tracesDir, { recursive: true });
      const existing = await readExistingTraceEvents(filePath);
      if (existing.some((e) => e.eventType === "routing_decision" && e.decisionId === record.decisionId)) {
        throw new TypeError(`Duplicate decisionId '${record.decisionId}' in run '${safeRunId}'.`);
      }

      const line = `${stableStringify(record)}\n`;
      await appendFile(filePath, line, { encoding: "utf8", flag: "a" });
      return Object.freeze({ filePath, decisionId: record.decisionId, bytesWritten: Buffer.byteLength(line, "utf8") });
    },

    /**
     * Append a separate post-call `actual_usage` event linked to an existing `decisionId`.
     * Never modifies or replaces the original `routing_decision` line.
     *
     * @param {unknown} rawEvent
     */
    async appendActualUsage(rawEvent) {
      const event = validateActualUsageEvent(rawEvent);
      if (event.runId !== safeRunId) {
        throw new TypeError(
          `Usage event runId '${event.runId}' does not match writer runId '${safeRunId}'.`
        );
      }

      await mkdir(tracesDir, { recursive: true });
      const existing = await readExistingTraceEvents(filePath);
      const linked = existing.some(
        (e) => e.eventType === "routing_decision" && e.decisionId === event.decisionId
      );
      if (!linked) {
        throw new TypeError(
          `Cannot append actual_usage for unknown decisionId '${event.decisionId}' in run '${safeRunId}'.`
        );
      }

      const line = `${stableStringify(event)}\n`;
      await appendFile(filePath, line, { encoding: "utf8", flag: "a" });
      return Object.freeze({ filePath, usageEventId: event.usageEventId, decisionId: event.decisionId, bytesWritten: Buffer.byteLength(line, "utf8") });
    },

    /**
     * Append an auditable `routing_control` event to the JSONL run trace.
     *
     * @param {unknown} rawEvent
     */
    async appendControlEvent(rawEvent) {
      const event = validateControlAuditEvent(rawEvent);
      if (event.runId !== safeRunId) {
        throw new TypeError(
          `Control event runId '${event.runId}' does not match writer runId '${safeRunId}'.`
        );
      }

      await mkdir(tracesDir, { recursive: true });
      const line = `${stableStringify(event)}\n`;
      await appendFile(filePath, line, { encoding: "utf8", flag: "a" });
      return Object.freeze({
        filePath,
        controlEventId: event.controlEventId,
        action: event.action,
        bytesWritten: Buffer.byteLength(line, "utf8"),
      });
    },
  });
}
