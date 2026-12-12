/**
 * Deterministic end-of-task receipt builder and Config A comparison helper.
 *
 * Uses recorded `routing_decision`, `actual_usage`, and optional
 * `routing_control` records. Never substitutes pre-call estimates for actual
 * usage, never fabricates cache hit rates or token counters, never double-counts
 * calls/events, and keeps any Config A pinned baseline cost strictly labelled
 * as an estimate (or `"unknown"` when configuration/pricing is incomplete).
 *
 * @module commands/receipt
 */

import {
  estimateSwitchEconomics,
  validatePricingCatalog,
} from "../economics/estimator.mjs";
import {
  validateActualUsageEvent,
  validateControlAuditEvent,
  validateDecisionTraceRecord,
} from "../telemetry/trace-writer.mjs";

function aggregateOptionalCounter(recordedUsageList, fieldName) {
  let reportedCount = 0;
  let missingCount = 0;
  let sum = 0;

  for (const ev of recordedUsageList) {
    const val = ev.usage?.[fieldName];
    if (typeof val === "number" && Number.isInteger(val)) {
      sum += val;
      reportedCount += 1;
    } else {
      missingCount += 1;
    }
  }

  if (recordedUsageList.length === 0 || reportedCount === 0) {
    return Object.freeze({
      status: "unavailable",
      value: null,
      reportedCallsCount: 0,
      missingCallsCount: recordedUsageList.length,
    });
  }

  if (missingCount > 0) {
    return Object.freeze({
      status: "partial",
      value: null,
      knownPartialSum: sum,
      reportedCallsCount: reportedCount,
      missingCallsCount: missingCount,
    });
  }

  return Object.freeze({
    status: "complete",
    value: sum,
    reportedCallsCount: reportedCount,
    missingCallsCount: 0,
  });
}

function resolveUsagePromptDenominator(ev) {
  const u = ev.usage ?? {};
  const cached = u.cachedInputTokens;
  const uncached = u.uncachedInputTokens;
  const write = u.cacheWriteTokens ?? 0;
  const input = u.inputTokens;

  if (typeof cached !== "number") return null;

  if (ev.tokenAccountingMode === "total_includes_cache") {
    return typeof input === "number" ? input : null;
  }
  if (ev.tokenAccountingMode === "uncached_separate") {
    if (typeof uncached === "number") return cached + uncached + write;
    if (typeof input === "number") return cached + input + write;
    return null;
  }
  if (typeof uncached === "number") {
    return typeof input === "number" && input >= cached + uncached ? input : cached + uncached + write;
  }
  if (typeof input === "number" && input >= cached) {
    return input;
  }
  return null;
}

function computeCacheHitRate(recordedUsageList) {
  if (recordedUsageList.length === 0) {
    return Object.freeze({
      status: "unknown",
      rate: null,
      percentage: null,
      cachedInputTokens: null,
      totalInputTokens: null,
      reason: "No recorded provider actual_usage events exist.",
    });
  }

  let totalCached = 0;
  let totalInput = 0;

  for (const ev of recordedUsageList) {
    const denom = resolveUsagePromptDenominator(ev);
    if (denom === null) {
      return Object.freeze({
        status: "unknown",
        rate: null,
        percentage: null,
        cachedInputTokens: null,
        totalInputTokens: null,
        reason: `Insufficient actual provider cache/input counters on usage event '${ev.usageEventId}'.`,
      });
    }
    totalCached += ev.usage.cachedInputTokens;
    totalInput += denom;
  }

  if (totalInput <= 0) {
    return Object.freeze({
      status: "unknown",
      rate: null,
      percentage: null,
      cachedInputTokens: totalCached,
      totalInputTokens: totalInput,
      reason: "Total input token denominator is zero.",
    });
  }

  const rate = totalCached / totalInput;
  return Object.freeze({
    status: "computed_from_actual_usage",
    rate,
    percentage: Number((rate * 100).toFixed(2)),
    cachedInputTokens: totalCached,
    totalInputTokens: totalInput,
    reason: null,
  });
}

function computeConfigAEstimate({
  decisions,
  usageByDecision,
  pricingCatalog,
  configAConfig,
  actualReportedCostUsd,
}) {
  const baseDefinition =
    "Config A: Strongest model in pool pinned at default reasoning effort (Standalone PDF pp. 6, 18–19; POLICY.md §3)";

  if (!configAConfig || typeof configAConfig.modelId !== "string" || configAConfig.modelId.trim() === "") {
    return Object.freeze({
      status: "unknown",
      isEstimate: true,
      isActualBilledUsage: false,
      label: "ESTIMATE UNAVAILABLE — Config A pinned model not configured",
      definition: baseDefinition,
      modelId: null,
      provider: null,
      defaultEffort: null,
      estimatedTotalCostUsd: null,
      deltaVsActualUsd: null,
      missingInformation: Object.freeze(["configAConfig.modelId"]),
      reason: "Config A baseline model is not yet configured.",
    });
  }

  const modelId = configAConfig.modelId.trim();
  const provider = configAConfig.provider?.trim() ?? null;
  const defaultEffort = configAConfig.defaultEffort?.trim() ?? null;

  if (!pricingCatalog) {
    return Object.freeze({
      status: "unknown",
      isEstimate: true,
      isActualBilledUsage: false,
      label: "ESTIMATE UNAVAILABLE — Pricing catalog not supplied",
      definition: baseDefinition,
      modelId,
      provider,
      defaultEffort,
      estimatedTotalCostUsd: null,
      deltaVsActualUsd: null,
      missingInformation: Object.freeze(["pricingCatalog"]),
      reason: "Verified provider pricing catalog is required to estimate Config A cost.",
    });
  }

  const catalog = validatePricingCatalog(pricingCatalog);
  const missingInfo = [];
  if (!catalog.models[modelId]) {
    missingInfo.push(`pricingCatalog.models['${modelId}']`);
  }

  const executableDecisions = decisions.filter((d) => d.policyEvaluation?.allowExecution !== false);
  if (executableDecisions.length === 0) {
    return Object.freeze({
      status: "unknown",
      isEstimate: true,
      isActualBilledUsage: false,
      label: "ESTIMATE UNAVAILABLE — No executable decisions to price",
      definition: baseDefinition,
      modelId,
      provider: catalog.models[modelId]?.provider ?? provider,
      defaultEffort,
      estimatedTotalCostUsd: null,
      deltaVsActualUsd: null,
      missingInformation: Object.freeze([...missingInfo, "executable_decisions"]),
      reason: "No executable routing decisions exist for Config A estimation.",
    });
  }

  let estimatedTotalCostUsd = 0;
  let hasPriorConfigACall = false;

  for (const d of executableDecisions) {
    const u = usageByDecision.get(d.decisionId);
    if (
      !u ||
      u.status !== "recorded" ||
      typeof u.usage?.outputTokens !== "number" ||
      resolveUsagePromptDenominator(u) === null
    ) {
      missingInfo.push(`complete_actual_usage(${d.decisionId})`);
      continue;
    }

    const totalPrompt = resolveUsagePromptDenominator(u);
    const est = estimateSwitchEconomics({
      catalog,
      input: {
        currentModel: modelId,
        candidateModel: modelId,
        currentEffort: defaultEffort ?? undefined,
        candidateEffort: defaultEffort ?? undefined,
        routingLevel: d.routingLevel,
        prefixTokens:
          d.routingLevel === "subtask"
            ? 0
            : Math.min(d.engineInput?.prefixTokens ?? 0, totalPrompt),
        expectedNewInputTokens:
          d.routingLevel === "subtask"
            ? totalPrompt
            : Math.max(0, totalPrompt - Math.min(d.engineInput?.prefixTokens ?? 0, totalPrompt)),
        expectedOutputTokens: u.usage.outputTokens,
        subtaskSpecTokens: d.routingLevel === "subtask" ? totalPrompt : 0,
        msSinceLastCall: d.engineInput?.msSinceLastCall ?? null,
        compactedSinceLastCall: Boolean(d.contextIntegrity?.compactedSinceLastCall),
        hasPriorCallOnCurrentModel: hasPriorConfigACall,
      },
    });

    if (est.status !== "estimated" || est.stayCostUsd === null) {
      missingInfo.push(...est.missingFields);
      continue;
    }

    estimatedTotalCostUsd += est.stayCostUsd;
    hasPriorConfigACall = true;
  }

  if (missingInfo.length > 0) {
    const deduped = [...new Set(missingInfo)];
    return Object.freeze({
      status: "unknown",
      isEstimate: true,
      isActualBilledUsage: false,
      label: "ESTIMATE UNAVAILABLE — Incomplete Config A pricing or actual call token counters",
      definition: baseDefinition,
      modelId,
      provider: catalog.models[modelId]?.provider ?? provider,
      defaultEffort,
      estimatedTotalCostUsd: null,
      deltaVsActualUsd: null,
      missingInformation: Object.freeze(deduped),
      reason: `Cannot estimate Config A pinned cost reliably; missing: ${deduped.join(", ")}.`,
    });
  }

  return Object.freeze({
    status: "estimated",
    isEstimate: true,
    isActualBilledUsage: false,
    label: "ESTIMATE ONLY — Simulated cost of running task pinned on Config A (not actual billing)",
    definition: baseDefinition,
    modelId,
    provider: catalog.models[modelId]?.provider ?? provider,
    defaultEffort,
    estimatedTotalCostUsd,
    deltaVsActualUsd:
      typeof actualReportedCostUsd === "number" ? estimatedTotalCostUsd - actualReportedCostUsd : null,
    missingInformation: Object.freeze([]),
    reason: null,
  });
}

/**
 * Deterministically build an end-of-task receipt from recorded trace events.
 *
 * @param {Object} params
 * @param {string} params.runId
 * @param {string} params.taskId
 * @param {readonly Record<string, unknown>[]} params.decisions
 * @param {readonly Record<string, unknown>[]} [params.usageEvents]
 * @param {readonly Record<string, unknown>[]} [params.controlEvents]
 * @param {unknown} [params.pricingCatalog]
 * @param {{ modelId?: string, provider?: string, defaultEffort?: string } | null} [params.configAConfig]
 */
export function buildTaskReceipt({
  runId,
  taskId,
  decisions,
  usageEvents = [],
  controlEvents = [],
  pricingCatalog = null,
  configAConfig = null,
}) {
  if (typeof runId !== "string" || runId.trim() === "") {
    throw new TypeError("buildTaskReceipt requires a non-empty runId.");
  }
  if (typeof taskId !== "string" || taskId.trim() === "") {
    throw new TypeError("buildTaskReceipt requires a non-empty taskId.");
  }
  if (!Array.isArray(decisions)) {
    throw new TypeError("decisions must be an array.");
  }
  if (!Array.isArray(usageEvents)) {
    throw new TypeError("usageEvents must be an array.");
  }
  if (!Array.isArray(controlEvents)) {
    throw new TypeError("controlEvents must be an array.");
  }

  const targetRun = runId.trim();
  const targetTask = taskId.trim();

  // Deduplicate exact identical decisionIds without double-counting; reject conflicting duplicates
  /** @type {Map<string, Record<string, unknown>>} */
  const decisionMap = new Map();
  let duplicateDecisionsIgnored = 0;

  for (const rawD of decisions) {
    const valid = validateDecisionTraceRecord(rawD);
    if (valid.runId !== targetRun || valid.taskId !== targetTask) continue;
    if (decisionMap.has(valid.decisionId)) {
      duplicateDecisionsIgnored += 1;
      continue;
    }
    decisionMap.set(valid.decisionId, valid);
  }

  const taskDecisions = [...decisionMap.values()].sort((a, b) =>
    a.decisionSeq !== b.decisionSeq
      ? Number(a.decisionSeq) - Number(b.decisionSeq)
      : String(a.decisionId).localeCompare(String(b.decisionId))
  );

  // Deduplicate exact usageEventIds and enforce at most 1 usage event per decisionId
  /** @type {Set<string>} */
  const seenUsageIds = new Set();
  /** @type {Map<string, Record<string, unknown>>} */
  const usageByDecision = new Map();
  let duplicateUsageEventsIgnored = 0;

  for (const rawU of usageEvents) {
    const validU = validateActualUsageEvent(rawU);
    if (validU.runId !== targetRun || !decisionMap.has(validU.decisionId)) continue;
    if (seenUsageIds.has(validU.usageEventId)) {
      duplicateUsageEventsIgnored += 1;
      continue;
    }
    if (usageByDecision.has(validU.decisionId)) {
      throw new TypeError(
        `Conflicting duplicate actual_usage event '${validU.usageEventId}' for decisionId '${validU.decisionId}'.`
      );
    }
    seenUsageIds.add(validU.usageEventId);
    usageByDecision.set(validU.decisionId, validU);
  }

  const validControlEvents = controlEvents
    .map(validateControlAuditEvent)
    .filter((c) => c.runId === targetRun);

  const recordedUsageList = [];
  const unavailableOrFailedUsageRecords = [];
  const decisionsWithoutUsageEvent = [];

  for (const d of taskDecisions) {
    const linked = usageByDecision.get(d.decisionId);
    if (!linked) {
      if (d.policyEvaluation?.allowExecution !== false) {
        decisionsWithoutUsageEvent.push(d.decisionId);
      }
    } else if (linked.status === "recorded") {
      recordedUsageList.push(linked);
    } else {
      unavailableOrFailedUsageRecords.push(
        Object.freeze({
          usageEventId: linked.usageEventId,
          decisionId: linked.decisionId,
          status: linked.status,
          callOutcome: linked.callOutcome,
          reason: linked.unavailableReason ?? "Usage unavailable or call failed.",
        })
      );
    }
  }

  // Model / provider mix and switch tallies
  /** @type {Map<string, { provider: string | null, model: string, decisionCount: number, completedCallCount: number, efforts: Set<string> }>} */
  const mixMap = new Map();
  let modelSwitchesCount = 0;
  let providerSwitchesCount = 0;
  let effortChangesCount = 0;
  const routingDisabledDecisionIds = [];

  for (const d of taskDecisions) {
    const model = d.finalDecision?.model ?? null;
    const provider = d.finalDecision?.provider ?? null;
    const effort = d.finalDecision?.effort ?? null;

    if (d.policyEvaluation?.routingDisabled) {
      routingDisabledDecisionIds.push(d.decisionId);
    }

    if (d.policyEvaluation?.switched && model !== null) {
      const beforeModel = d.activeBefore?.model;
      const beforeProvider = d.activeBefore?.provider;
      const beforeEffort = d.activeBefore?.effort;
      if (model !== beforeModel) modelSwitchesCount += 1;
      if (provider !== beforeProvider) providerSwitchesCount += 1;
      if (model === beforeModel && effort !== beforeEffort) effortChangesCount += 1;
    }

    if (model !== null) {
      const key = `${provider ?? "unknown"}::${model}`;
      if (!mixMap.has(key)) {
        mixMap.set(key, { provider, model, decisionCount: 0, completedCallCount: 0, efforts: new Set() });
      }
      const entry = mixMap.get(key);
      entry.decisionCount += 1;
      if (effort) entry.efforts.add(effort);
      const u = usageByDecision.get(d.decisionId);
      if (u && u.status === "recorded" && u.callOutcome === "success") {
        entry.completedCallCount += 1;
      }
    }
  }

  const modelMix = [...mixMap.values()]
    .sort((a, b) => a.model.localeCompare(b.model))
    .map((m) =>
      Object.freeze({
        provider: m.provider,
        model: m.model,
        decisionCount: m.decisionCount,
        completedCallCount: m.completedCallCount,
        effortsUsed: Object.freeze([...m.efforts].sort()),
      })
    );

  // Aggregate actual costs strictly from provider_reported / actual_usage records
  let costReportedCount = 0;
  let costMissingCount = 0;
  let verifiedCostCount = 0;
  let unverifiedCostCount = 0;
  let actualCostSum = 0;
  const costSourcesSeen = new Set();

  for (const u of recordedUsageList) {
    costSourcesSeen.add(u.usageSource);
    if (typeof u.providerReportedCostUsd === "number") {
      actualCostSum += u.providerReportedCostUsd;
      costReportedCount += 1;
      if (u.billingVerified) verifiedCostCount += 1;
      else unverifiedCostCount += 1;
    } else {
      costMissingCount += 1;
    }
  }

  const costStatus =
    recordedUsageList.length === 0 || costReportedCount === 0
      ? "unavailable"
      : costMissingCount > 0
        ? "partial"
        : "complete";

  const providerReportedCost = Object.freeze({
    status: costStatus,
    totalUsd: costReportedCount > 0 && costMissingCount === 0 ? actualCostSum : null,
    knownPartialTotalUsd: costReportedCount > 0 ? actualCostSum : null,
    reportedCallsCount: costReportedCount,
    missingCallsCount: costMissingCount,
    verifiedCallsCount: verifiedCostCount,
    unverifiedCallsCount: unverifiedCostCount,
    usageSources: Object.freeze([...costSourcesSeen].sort()),
  });

  const completedCallsStatus =
    decisionsWithoutUsageEvent.length === 0 && unavailableOrFailedUsageRecords.length === 0
      ? taskDecisions.length > 0
        ? "complete"
        : "empty"
      : recordedUsageList.length > 0
        ? "partial"
        : "unavailable";

  const configAEstimate = computeConfigAEstimate({
    decisions: taskDecisions,
    usageByDecision,
    pricingCatalog,
    configAConfig,
    actualReportedCostUsd: providerReportedCost.totalUsd,
  });

  return Object.freeze({
    schemaVersion: "1.0.0",
    runId: targetRun,
    taskId: targetTask,
    decisionsCount: taskDecisions.length,
    duplicateDecisionsIgnored,
    duplicateUsageEventsIgnored,
    modelMix: Object.freeze(modelMix),
    completedCalls: Object.freeze({
      status: completedCallsStatus,
      observedCompletedCount: recordedUsageList.filter((u) => u.callOutcome === "success").length,
      recordedUsageEventsCount: recordedUsageList.length,
      decisionsWithoutUsageEvent: Object.freeze(decisionsWithoutUsageEvent),
    }),
    actualTokenUsage: Object.freeze({
      inputTokens: aggregateOptionalCounter(recordedUsageList, "inputTokens"),
      cachedInputTokens: aggregateOptionalCounter(recordedUsageList, "cachedInputTokens"),
      uncachedInputTokens: aggregateOptionalCounter(recordedUsageList, "uncachedInputTokens"),
      cacheWriteTokens: aggregateOptionalCounter(recordedUsageList, "cacheWriteTokens"),
      outputTokens: aggregateOptionalCounter(recordedUsageList, "outputTokens"),
      reasoningTokens: aggregateOptionalCounter(recordedUsageList, "reasoningTokens"),
    }),
    providerReportedCost,
    cacheHitRate: computeCacheHitRate(recordedUsageList),
    unavailableOrFailedUsageRecords: Object.freeze(unavailableOrFailedUsageRecords),
    switches: Object.freeze({
      modelSwitchesCount,
      providerSwitchesCount,
      effortChangesCount,
    }),
    routingDisabledSummary: Object.freeze({
      disabledDecisionCount: routingDisabledDecisionIds.length,
      disabledDecisionIds: Object.freeze(routingDisabledDecisionIds),
      controlEventsCount: validControlEvents.length,
    }),
    configAEstimate,
  });
}

/**
 * Render a deterministic human-readable text receipt cleanly distinguishing
 * actual usage/cost from labelled Config A estimates.
 *
 * @param {ReturnType<typeof buildTaskReceipt>} receipt
 */
export function formatReceiptSummary(receipt) {
  const actualCostStr =
    receipt.providerReportedCost.status === "complete"
      ? `$${receipt.providerReportedCost.totalUsd.toFixed(6)} (provider-reported, verified=${receipt.providerReportedCost.verifiedCallsCount}/${receipt.providerReportedCost.reportedCallsCount})`
      : `${receipt.providerReportedCost.status} (reported=${receipt.providerReportedCost.reportedCallsCount}, missing=${receipt.providerReportedCost.missingCallsCount})`;

  const cacheRateStr =
    receipt.cacheHitRate.status === "computed_from_actual_usage"
      ? `${receipt.cacheHitRate.percentage}% (${receipt.cacheHitRate.cachedInputTokens}/${receipt.cacheHitRate.totalInputTokens} tokens)`
      : `unknown (${receipt.cacheHitRate.reason})`;

  const configAStr =
    receipt.configAEstimate.status === "estimated"
      ? `$${receipt.configAEstimate.estimatedTotalCostUsd.toFixed(6)} [ESTIMATE — pinned ${receipt.configAEstimate.modelId}]`
      : `unknown [ESTIMATE UNAVAILABLE — ${receipt.configAEstimate.reason}]`;

  return [
    `End-of-Task Receipt — Run: ${receipt.runId} | Task: ${receipt.taskId}`,
    `Decisions: ${receipt.decisionsCount} | Switches: ${receipt.switches.modelSwitchesCount} model (${receipt.switches.providerSwitchesCount} cross-provider), ${receipt.switches.effortChangesCount} effort`,
    `Model mix: ${receipt.modelMix.map((m) => `${m.model} (decisions=${m.decisionCount}, completed=${m.completedCallCount})`).join(", ") || "none"}`,
    `Actual spend: ${actualCostStr}`,
    `Actual cache hit rate: ${cacheRateStr}`,
    `Config A baseline comparison: ${configAStr}`,
  ].join("\n");
}
