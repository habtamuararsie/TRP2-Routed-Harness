/**
 * Plain-language `/route` explainer for offline routing decisions and trace records.
 *
 * Strictly distinguishes advisory recommendations from policy enforcement,
 * pre-call cost estimates from actual billing, and offline routing decisions
 * (`executed: false`) from live executed Pi/provider calls.
 *
 * @module commands/route-command
 */

function fmtSelection(sel) {
  if (!sel || !sel.model) return "none (execution blocked)";
  const provider = sel.provider ?? "unknown-provider";
  const effort = sel.effort ?? "unknown-effort";
  return `${sel.model} [${provider}, effort=${effort}]`;
}

function describeAction(action) {
  switch (action) {
    case "STAY":
      return "stayed on the current model and effort";
    case "SWITCH_MODEL":
      return "recommended switching model/provider (pending host execution)";
    case "CHANGE_EFFORT":
      return "recommended changing reasoning effort on the current model (pending host execution)";
    case "DENY_SWITCH":
      return "denied the proposed switch under policy rules";
    case "REQUIRE_MORE_INFO":
      return "held the current selection because required economics or context-compatibility data is unknown";
    case "ROUTING_DISABLED_PINNED":
      return "kept routing disabled and retained the pinned model/effort";
    default:
      return `recorded outcome '${String(action)}'`;
  }
}

function inferActionFromTraceRecord(record) {
  const pol = record.policyEvaluation ?? {};
  const before = record.activeBefore ?? {};
  const finalSel = record.finalDecision ?? {};
  const proposed = record.proposedSelection ?? {};

  if (pol.routingDisabled && pol.allowExecution !== false) {
    return "ROUTING_DISABLED_PINNED";
  }
  if (!pol.allowExecution) {
    return "DENY_SWITCH";
  }
  const engineProposedSwitch =
    proposed.model !== before.model || proposed.effort !== before.effort;
  if (pol.outcome === "rejected" && !pol.floorEnforced && engineProposedSwitch) {
    return "DENY_SWITCH";
  }
  const modelChanged = finalSel.model !== null && (finalSel.model !== before.model || finalSel.provider !== before.provider);
  const effortChanged = finalSel.effort !== null && !modelChanged && finalSel.effort !== before.effort;

  if (
    !pol.floorEnforced &&
    (record.contextIntegrity?.prefixPurityAllowed === false ||
      (record.economicsEstimate?.status !== "estimated" &&
        (modelChanged || effortChanged || engineProposedSwitch)))
  ) {
    return "REQUIRE_MORE_INFO";
  }
  if (modelChanged) return "SWITCH_MODEL";
  if (effortChanged) return "CHANGE_EFFORT";
  return "STAY";
}

function formatUsdOrUnknown(val) {
  if (typeof val !== "number" || !Number.isFinite(val)) return "unknown";
  return `$${val.toFixed(6)}`;
}

/**
 * Format a plain-language `/route` explanation from either a `coordinator.decide()`
 * result or a persisted `routing_decision` JSONL record.
 *
 * @param {Object} params
 * @param {Record<string, unknown> | null | undefined} params.decision
 * @param {Record<string, unknown> | null} [params.actualUsage]
 */
export function formatRouteExplanation({ decision, actualUsage = null } = {}) {
  if (!decision) {
    return Object.freeze({
      available: false,
      executed: false,
      action: null,
      summaryText: "No routing decision has been recorded yet for this session.",
      lines: Object.freeze(["No routing decision has been recorded yet for this session."]),
      details: null,
    });
  }

  const isTraceRecord = decision.eventType === "routing_decision";
  const traceRecord = isTraceRecord ? decision : decision.traceRecord ?? null;

  const activeBefore = decision.activeBefore ?? traceRecord?.activeBefore ?? null;
  const proposed = isTraceRecord
    ? decision.proposedSelection
    : {
        provider: traceRecord?.proposedSelection?.provider ?? null,
        model: decision.engineRecommendation?.recommendedModel ?? null,
        effort: decision.engineRecommendation?.recommendedEffort ?? null,
      };
  const finalSelection = isTraceRecord
    ? decision.finalDecision
    : decision.finalSelection ?? traceRecord?.finalDecision ?? null;

  const polEval = isTraceRecord
    ? decision.policyEvaluation
    : decision.decisionResult
      ? {
          policyVersion: decision.decisionResult.policyVersion,
          primaryRuleFired: decision.decisionResult.primaryRuleFired,
          outcome: decision.decisionResult.outcome,
          allowExecution: decision.decisionResult.allowExecution,
          switched: decision.decisionResult.switched,
          floorEnforced: decision.decisionResult.floorEnforced,
          routingDisabled: decision.decisionResult.routingDisabled,
        }
      : traceRecord?.policyEvaluation;

  const action = isTraceRecord
    ? inferActionFromTraceRecord(decision)
    : decision.action ?? inferActionFromTraceRecord(traceRecord);

  const routingLevel = decision.routingLevel ?? traceRecord?.routingLevel ?? "unknown";
  const econ = isTraceRecord
    ? decision.economicsEstimate
    : decision.economicsEstimate ?? traceRecord?.economicsEstimate;
  const ctxInfo = isTraceRecord
    ? decision.contextIntegrity
    : traceRecord?.contextIntegrity;

  const engineReason =
    decision.engineRecommendation?.reason ??
    traceRecord?.engineRecommendation?.reason ??
    "No engine rationale provided.";
  const primaryRule = polEval?.primaryRuleFired ?? "unknown";
  const policyVersion = polEval?.policyVersion ?? "unknown";

  const hasProposedDifference =
    proposed?.model &&
    (proposed.model !== activeBefore?.model || proposed.effort !== activeBefore?.effort);

  const currentLine = `Current selection: ${fmtSelection(activeBefore)}`;
  const proposedLine = hasProposedDifference
    ? `Engine proposal: ${fmtSelection(proposed)} — "${engineReason}"`
    : `Engine proposal: keep ${fmtSelection(proposed)} — "${engineReason}"`;
  const outcomeLine = `Outcome (${routingLevel}): ${describeAction(action)} -> Final selection: ${fmtSelection(finalSelection)}`;
  const policyLine = `Policy rule: ${primaryRule} (policy ${policyVersion}, floor_enforced=${Boolean(polEval?.floorEnforced)}, routing_disabled=${Boolean(polEval?.routingDisabled)})`;

  let economicsLine;
  if (econ?.status === "estimated") {
    economicsLine = `Economics (ESTIMATE, not actual spend): stay=${formatUsdOrUnknown(econ.stayCostUsd)}, proposed_switch=${formatUsdOrUnknown(econ.switchCostUsd)}, write_premium=${econ.writePremiumApplied === true ? "yes" : "no"}`;
  } else {
    const missingList = econ?.missingFields?.length ? ` (missing: ${econ.missingFields.join(", ")})` : "";
    economicsLine = `Economics: unknown / unavailable${missingList} — no cost figure assumed`;
  }

  let contextLine;
  if (!ctxInfo) {
    contextLine = "Context integrity: unavailable";
  } else if (routingLevel === "subtask") {
    contextLine = `Context integrity: isolated fresh-context sub-task (${ctxInfo.subtaskContextBoundary ?? "unknown"}), excluded parent thinking blocks=${ctxInfo.thinkingBlocksExcludedCount ?? "unknown"}`;
  } else {
    const compacted = ctxInfo.compactedSinceLastCall === true ? "yes (cache assumption reset)" : ctxInfo.compactedSinceLastCall === false ? "no" : "unknown";
    const excluded = ctxInfo.thinkingBlocksExcludedCount ?? 0;
    contextLine = `Context integrity: generation=${ctxInfo.contextGeneration ?? "unknown"}, compacted_since_last_call=${compacted}, excluded_incompatible_thinking_blocks=${excluded}`;
  }

  const actuallyExecuted = Boolean(actualUsage && actualUsage.status === "recorded");
  const executionLine = actuallyExecuted
    ? `Execution status: executed (linked actual_usage ${actualUsage.usageEventId}, provider=${actualUsage.actualProvider ?? "unknown"}, model=${actualUsage.actualModel ?? "unknown"})`
    : "Execution status: NOT executed yet (offline routing decision only; no live Pi/provider call has run)";

  const lines = Object.freeze([
    currentLine,
    proposedLine,
    outcomeLine,
    policyLine,
    economicsLine,
    contextLine,
    executionLine,
  ]);

  return Object.freeze({
    available: true,
    executed: actuallyExecuted,
    action,
    routingLevel,
    primaryRuleFired: primaryRule,
    economicsStatus: econ?.status ?? "unavailable",
    summaryText: lines.join("\n"),
    lines,
    details: Object.freeze({
      activeBefore,
      proposed,
      finalSelection,
      policyVersion,
      primaryRuleFired: primaryRule,
      floorEnforced: Boolean(polEval?.floorEnforced),
      routingDisabled: Boolean(polEval?.routingDisabled),
      economicsStatus: econ?.status ?? "unavailable",
      compactedSinceLastCall: ctxInfo?.compactedSinceLastCall ?? null,
      thinkingBlocksExcludedCount: ctxInfo?.thinkingBlocksExcludedCount ?? null,
      executed: actuallyExecuted,
    }),
  });
}
