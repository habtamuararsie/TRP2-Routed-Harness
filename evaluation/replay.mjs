/**
 * Deterministic offline policy replay over recorded JSONL decision traces.
 *
 * Reads existing trace files read-only, validates record schemas and
 * `actual_usage` -> `routing_decision` links, re-evaluates an alternative
 * policy over recorded advisory engine recommendations and context/economics
 * inputs, and diffs outcomes without calling any LLM, provider, or engine.
 *
 * @module evaluation/replay
 */

import { readFile } from "node:fs/promises";
import { findAllowedModel, validatePolicyConfig } from "../src/policy/loader.mjs";
import { evaluatePolicy } from "../src/policy/enforcer.mjs";
import {
  validateActualUsageEvent,
  validateControlAuditEvent,
  validateDecisionTraceRecord,
} from "../src/telemetry/trace-writer.mjs";

/**
 * Parse and validate every record in a JSONL trace file without mutating it.
 *
 * @param {string} tracePath
 */
export async function readAndValidateTraceFile(tracePath) {
  if (typeof tracePath !== "string" || tracePath.trim() === "") {
    throw new TypeError("tracePath must be a non-empty string.");
  }

  const rawText = await readFile(tracePath, "utf8");
  const lines = rawText.split(/\r?\n/);

  const decisions = [];
  const usageEvents = [];
  const controlEvents = [];
  const seenRunIds = new Set();
  const seenDecisionIds = new Set();

  for (let idx = 0; idx < lines.length; idx++) {
    const trimmed = lines[idx].trim();
    if (trimmed === "") continue;

    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      throw new SyntaxError(
        `Malformed JSON on line ${idx + 1} of '${tracePath}': ${err instanceof Error ? err.message : String(err)}`
      );
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new TypeError(`Line ${idx + 1} of '${tracePath}' must be a JSON object.`);
    }

    if (parsed.eventType === "routing_decision") {
      const validDecision = validateDecisionTraceRecord(parsed);
      if (seenDecisionIds.has(validDecision.decisionId)) {
        throw new TypeError(
          `Duplicate decisionId '${validDecision.decisionId}' on line ${idx + 1} of '${tracePath}'.`
        );
      }
      seenDecisionIds.add(validDecision.decisionId);
      seenRunIds.add(validDecision.runId);
      decisions.push(validDecision);
    } else if (parsed.eventType === "actual_usage") {
      const validUsage = validateActualUsageEvent(parsed);
      if (!seenDecisionIds.has(validUsage.decisionId)) {
        throw new TypeError(
          `Broken reference on line ${idx + 1} of '${tracePath}': actual_usage '${validUsage.usageEventId}' references missing or later decisionId '${validUsage.decisionId}'.`
        );
      }
      seenRunIds.add(validUsage.runId);
      usageEvents.push(validUsage);
    } else if (parsed.eventType === "routing_control") {
      const validControl = validateControlAuditEvent(parsed);
      seenRunIds.add(validControl.runId);
      controlEvents.push(validControl);
    } else {
      throw new TypeError(
        `Unknown eventType '${String(parsed.eventType)}' on line ${idx + 1} of '${tracePath}'.`
      );
    }
  }

  if (seenRunIds.size > 1) {
    throw new TypeError(
      `Trace file '${tracePath}' mixes multiple runIds: ${[...seenRunIds].join(", ")}.`
    );
  }

  return Object.freeze({
    tracePath,
    runId: seenRunIds.size === 1 ? [...seenRunIds][0] : null,
    decisions: Object.freeze(decisions),
    usageEvents: Object.freeze(usageEvents),
    controlEvents: Object.freeze(controlEvents),
  });
}

function resolveRecordedEconomicsContext(record) {
  const econ = record.economicsEstimate;
  if (!econ || econ.status !== "estimated") {
    return undefined;
  }
  const stay = econ.horizonStayTotalUsd ?? econ.stayCostUsd;
  const sw = econ.horizonSwitchTotalUsd ?? econ.switchCostUsd;
  if (typeof stay === "number" && Number.isFinite(stay) && typeof sw === "number" && Number.isFinite(sw)) {
    return { stayCostUsd: stay, switchCostUsd: sw };
  }
  return undefined;
}

function estimateModelCallCost(modelId, policy, record) {
  if (!modelId) return null;
  if (
    record.economicsEstimate?.status === "estimated" &&
    modelId === record.activeBefore?.model &&
    typeof record.economicsEstimate.stayCostUsd === "number"
  ) {
    return record.economicsEstimate.stayCostUsd;
  }
  if (
    record.economicsEstimate?.status === "estimated" &&
    modelId === record.proposedSelection?.model &&
    typeof record.economicsEstimate.switchCostUsd === "number"
  ) {
    return record.economicsEstimate.switchCostUsd;
  }
  const allowedEntry = findAllowedModel(policy, modelId);
  if (allowedEntry && typeof allowedEntry.estimatedCallCostUsd === "number") {
    return allowedEntry.estimatedCallCostUsd;
  }
  return null;
}

/**
 * Re-evaluate an alternative policy deterministically over validated trace records.
 *
 * Deliberately replays policy enforcement over recorded `engineRecommendation`
 * and context/economics inputs; never re-runs the decision engine or calls any LLM.
 *
 * @param {Object} params
 * @param {readonly Record<string, unknown>[]} params.decisions
 * @param {readonly Record<string, unknown>[]} [params.usageEvents]
 * @param {unknown} params.alternativePolicy
 */
export function replayTraceRecords({ decisions, usageEvents = [], alternativePolicy }) {
  if (!Array.isArray(decisions)) {
    throw new TypeError("decisions must be an array.");
  }
  const validPolicy = validatePolicyConfig(alternativePolicy);

  const usageByDecision = new Map();
  for (const rawUsage of usageEvents) {
    const validUsage = validateActualUsageEvent(rawUsage);
    if (!decisions.some((d) => d.decisionId === validUsage.decisionId)) {
      throw new TypeError(
        `Broken reference: actual_usage '${validUsage.usageEventId}' targets unknown decisionId '${validUsage.decisionId}'.`
      );
    }
    const list = usageByDecision.get(validUsage.decisionId) ?? [];
    list.push(validUsage);
    usageByDecision.set(validUsage.decisionId, list);
  }

  const baselinePolicyVersions = new Set();
  const comparisons = [];

  let changedDecisions = 0;
  let modelChanges = 0;
  let effortChanges = 0;
  let originalSwitches = 0;
  let replayedSwitches = 0;
  let newlyAllowedSwitches = 0;
  let newlyBlockedSwitches = 0;
  let originalBlocks = 0;
  let replayedBlocks = 0;
  let knownCostDeltas = 0;
  let unknownCostDeltas = 0;
  let totalEstimatedCostDeltaUsd = 0;

  for (const rawDecision of decisions) {
    const record = validateDecisionTraceRecord(rawDecision);
    baselinePolicyVersions.add(record.policyEvaluation.policyVersion);

    const context = {
      touchedPaths: record.engineInput.touchedPaths,
      currentModel: record.engineInput.currentModel,
      currentEffort: record.engineInput.currentEffort,
      cumulativeCostUsd: record.engineInput.cumulativeCostUsd,
      liveSignals: record.engineInput.liveSignals,
      turnsSinceLastSwitch: record.engineInput.turnsSinceLastSwitch,
      routingDisabled: record.engineInput.routingDisabled,
      pinnedModelId: record.engineInput.pinnedModelId ?? undefined,
      pinnedEffort: record.engineInput.pinnedEffort ?? undefined,
      economics: resolveRecordedEconomicsContext(record),
      routingLevel: record.routingLevel,
      untrustedTaskText: record.engineInput.untrustedTextPresent
        ? "[REDACTED_UNTRUSTED_TEXT_MARKER]"
        : undefined,
    };

    const replayed = evaluatePolicy({
      recommendation: record.engineRecommendation,
      engineName: record.engine.name,
      policy: validPolicy,
      context,
    });

    const origModel = record.finalDecision.model;
    const newModel = replayed.finalDecision.model;
    const origEffort = record.finalDecision.effort;
    const newEffort = replayed.finalDecision.effort;
    const origSwitched = Boolean(record.policyEvaluation.switched);
    const newSwitched = Boolean(replayed.switched);
    const origAllowExec = Boolean(record.policyEvaluation.allowExecution);
    const newAllowExec = Boolean(replayed.allowExecution);

    const modelChanged = origModel !== newModel;
    const effortChanged = origEffort !== newEffort;
    const outcomeChanged = record.policyEvaluation.outcome !== replayed.outcome;
    const ruleChanged = record.policyEvaluation.primaryRuleFired !== replayed.primaryRuleFired;
    const switchChanged = origSwitched !== newSwitched;
    const executionChanged = origAllowExec !== newAllowExec;
    const changed = modelChanged || effortChanged || outcomeChanged || switchChanged || executionChanged;

    if (changed) changedDecisions += 1;
    if (modelChanged) modelChanges += 1;
    if (effortChanged) effortChanges += 1;
    if (origSwitched) originalSwitches += 1;
    if (newSwitched) replayedSwitches += 1;
    if (!origSwitched && newSwitched) newlyAllowedSwitches += 1;
    if (origSwitched && !newSwitched) newlyBlockedSwitches += 1;
    if (!origAllowExec) originalBlocks += 1;
    if (!newAllowExec) replayedBlocks += 1;

    let estimatedCostDeltaUsd = null;
    if (!modelChanged && !effortChanged && origAllowExec === newAllowExec) {
      estimatedCostDeltaUsd = 0;
      knownCostDeltas += 1;
    } else if (origAllowExec && newAllowExec && modelChanged) {
      const origEst = estimateModelCallCost(origModel, validPolicy, record);
      const newEst = estimateModelCallCost(newModel, validPolicy, record);
      if (origEst !== null && newEst !== null) {
        estimatedCostDeltaUsd = newEst - origEst;
        totalEstimatedCostDeltaUsd += estimatedCostDeltaUsd;
        knownCostDeltas += 1;
      } else {
        unknownCostDeltas += 1;
      }
    } else {
      unknownCostDeltas += 1;
    }

    const linkedUsage = usageByDecision.get(record.decisionId) ?? [];

    comparisons.push(
      Object.freeze({
        decisionId: record.decisionId,
        decisionSeq: record.decisionSeq,
        taskId: record.taskId,
        routingLevel: record.routingLevel,
        engineName: record.engine.name,
        changed,
        modelChanged,
        effortChanged,
        switchChanged,
        executionChanged,
        original: Object.freeze({
          policyVersion: record.policyEvaluation.policyVersion,
          outcome: record.policyEvaluation.outcome,
          primaryRuleFired: record.policyEvaluation.primaryRuleFired,
          allowExecution: origAllowExec,
          switched: origSwitched,
          model: origModel,
          effort: origEffort,
        }),
        replayed: Object.freeze({
          policyVersion: validPolicy.version,
          outcome: replayed.outcome,
          primaryRuleFired: replayed.primaryRuleFired,
          allowExecution: newAllowExec,
          switched: newSwitched,
          model: newModel,
          effort: newEffort,
        }),
        estimatedCostDeltaUsd,
        historicalUsageEvents: Object.freeze([...linkedUsage]),
      })
    );
  }

  let costImpactStatus = "unavailable";
  if (decisions.length > 0 && unknownCostDeltas === 0) {
    costImpactStatus = "estimated";
  } else if (knownCostDeltas > 0 && unknownCostDeltas > 0) {
    costImpactStatus = "partial";
  }

  return Object.freeze({
    replayMode: "policy_only_over_recorded_recommendations",
    reranDecisionEngine: false,
    calledExternalProvider: false,
    sourceTraceModified: false,
    baselinePolicyVersions: Object.freeze([...baselinePolicyVersions]),
    replayedPolicyVersion: validPolicy.version,
    summary: Object.freeze({
      totalDecisions: decisions.length,
      unchangedDecisions: decisions.length - changedDecisions,
      changedDecisions,
      modelChanges,
      effortChanges,
      originalSwitches,
      replayedSwitches,
      newlyAllowedSwitches,
      newlyBlockedSwitches,
      originalBlocks,
      replayedBlocks,
      estimatedCostImpact: Object.freeze({
        status: costImpactStatus,
        knownDecisionsCount: knownCostDeltas,
        unknownDecisionsCount: unknownCostDeltas,
        totalUsdDelta: knownCostDeltas > 0 ? totalEstimatedCostDeltaUsd : null,
      }),
    }),
    decisions: Object.freeze(comparisons),
  });
}

/**
 * Load, validate, and replay an existing JSONL trace file under an alternative policy.
 * Never mutates `tracePath`.
 *
 * @param {Object} params
 * @param {string} params.tracePath
 * @param {unknown} params.alternativePolicy
 */
export async function replayTraceFile({ tracePath, alternativePolicy }) {
  const loaded = await readAndValidateTraceFile(tracePath);
  const report = replayTraceRecords({
    decisions: loaded.decisions,
    usageEvents: loaded.usageEvents,
    alternativePolicy,
  });

  return Object.freeze({
    tracePath: loaded.tracePath,
    runId: loaded.runId,
    ...report,
  });
}
