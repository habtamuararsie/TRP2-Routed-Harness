import { createDeterministicEngine } from "../engines/deterministic-engine.mjs";
import { createModelBackedEngine } from "../engines/model-backed-engine.mjs";
import { createRoutingCoordinator } from "../routing/router.mjs";
import { createJsonlTraceWriter, buildActualUsageEvent } from "../telemetry/trace-writer.mjs";
import { loadRuntimeConfig, resolveSelectionFromPolicy } from "./runtime-config.mjs";
import { dispatchPiSubtask } from "../engines/pi-subtask-dispatcher.mjs";
import { classifyProviderError, selectAlternateModel } from "../resilience/provider-resilience.mjs";
import { checkModelEligibility } from "../resilience/model-eligibility.mjs";
import { exponentialBackoffJitter, ProviderCooldownManager } from "../resilience/backoff.mjs";
import { enforceBudgetBeforeDispatch, enforceLatencyLimit } from "../resilience/model-eligibility.mjs";

export {
  classifyProviderError,
  exponentialBackoffJitter,
  ProviderCooldownManager,
  enforceBudgetBeforeDispatch,
  enforceLatencyLimit,
  selectAlternateModel,
  dispatchPiSubtask,
};

export function isModelEligible(params) {
  return checkModelEligibility(params).eligible;
}

export async function executeSubtask({
  selection,
  prompt,
  cwd = process.cwd(),
  timeoutMs = 300_000,
  subtaskDispatcher = dispatchPiSubtask,
} = {}) {
  if (!selection?.provider || !selection?.model || !selection?.effort) {
    throw new TypeError("A policy-approved provider, model, and effort are required.");
  }
  if (typeof prompt !== "string" || prompt.trim() === "") {
    throw new TypeError("A non-empty subtask prompt is required.");
  }
  return subtaskDispatcher({ selection, prompt, cwd, timeoutMs });
}

export class RuntimeAdapter {
  constructor({ runId, taskId, tracesDir = "traces", simulated = false } = {}) {
    this._runId = runId || `runtime-${Date.now()}`;
    this._taskId = taskId || "runtime-task";
    this._tracesDir = tracesDir;
    this._simulated = Boolean(simulated);
    this._sdkAvailable = false;
  }

  async _load() {
    const cfg = await loadRuntimeConfig();
    if (!cfg.configured) {
      throw new Error(cfg.reason);
    }
    return cfg;
  }

  async _appendUnavailableUsage(decisionId) {
    const writer = createJsonlTraceWriter({ runId: this._runId, tracesDir: this._tracesDir });
    const event = buildActualUsageEvent({
      runId: this._runId,
      usageEventId: `${this._runId}-use-0001`,
      decisionId,
      status: "unavailable",
      usageSource: "unavailable",
      billingVerified: false,
      callOutcome: "unavailable",
      unavailableReason: "No provider call is made by the deterministic runtime.",
    });
    await writer.appendActualUsage(event);
  }
}

export class DeterministicRuntime extends RuntimeAdapter {
  constructor(options = {}) {
    super({ ...options, simulated: true });
  }

  async executeTask({ selection, prompt, options = {} } = {}) {
    const cfg = await this._load();
    const policy = cfg.policy;
    const catalog = cfg.pricingCatalog;
    const initial = selection
      ? resolveSelectionFromPolicy(policy, selection, policy.fallbackModelId)
      : resolveSelectionFromPolicy(policy, null, policy.fallbackModelId);

    const traceWriter = createJsonlTraceWriter({
      runId: options.runId ?? this._runId,
      tracesDir: cfg.tracesDir ?? this._tracesDir,
    });
    const sorted = [...policy.allowedModels].sort((a, b) => a.tierRank - b.tierRank);
    const engine = createDeterministicEngine({
      name: "routed-harness-deterministic",
      fastModel: sorted[0].id,
      balancedModel: sorted.length >= 3 ? sorted[Math.floor(sorted.length / 2)].id : sorted.at(-1).id,
      strongModel: sorted.at(-1).id,
      lowEffort: policy.effortOrder[0],
      mediumEffort: policy.effortOrder[Math.floor(policy.effortOrder.length / 2)] ?? policy.effortOrder[0],
      highEffort: policy.effortOrder.at(-1),
      repeatedEditThreshold: policy.stepUpRules.repeatedEditThreshold,
      stagnantTurnThreshold: policy.stepUpRules.stagnantTurnThreshold,
      escalationSignalThreshold: policy.stepUpRules.minActiveSignals,
      stepDownCleanTurnsThreshold: policy.stepDownRules.minCleanTurns,
    });
    const coordinator = createRoutingCoordinator({
      runId: options.runId ?? this._runId,
      taskId: options.taskId ?? this._taskId,
      engine,
      engineVersion: "0.1.0-deterministic",
      policy,
      pricingCatalog: catalog,
      initialSelection: initial,
      pinnedSelection: initial,
      traceWriter,
    });
    const decision = await coordinator.decide({
      routingLevel: "between_call",
      turnIndex: 0,
      touchedPaths: [],
      prefixTokens: 0,
      msSinceLastCall: null,
      untrustedTaskText: typeof prompt === "string" ? prompt : undefined,
    });

    await this._appendUnavailableUsage(decision.decisionId);
    const finalSelection = decision.finalSelection;
    return Object.freeze({
      status: "completed",
      provider: finalSelection.provider,
      model: finalSelection.model,
      thinkingLevel: finalSelection.effort,
      text: "Deterministic offline simulation; no provider request was made.",
      usage: null,
      economics: decision.economicsEstimate,
      traceFile: traceWriter.filePath,
      decisionId: decision.decisionId,
      _simulated: true,
      runtime: "deterministic-local",
    });
  }
}

export class ModelBackedRuntime extends RuntimeAdapter {
  constructor({ decisionCaller = null, ...options } = {}) {
    super({ ...options, simulated: !decisionCaller });
    this._decisionCaller = decisionCaller;
  }

  async executeTask({ selection, prompt, options = {} } = {}) {
    if (!this._decisionCaller) {
      return new DeterministicRuntime({
        runId: options.runId ?? this._runId,
        taskId: options.taskId ?? this._taskId,
        tracesDir: this._tracesDir,
      }).executeTask({ selection, prompt, options });
    }
    const cfg = await this._load();
    const engine = createModelBackedEngine({
      name: "routed-harness-model-backed",
      decisionCaller: this._decisionCaller,
      fallbackModel: cfg.policy.fallbackModelId,
      fallbackEffort: cfg.policy.effortOrder[0],
    });
    const initial = selection
      ? resolveSelectionFromPolicy(cfg.policy, selection, cfg.policy.fallbackModelId)
      : resolveSelectionFromPolicy(cfg.policy, null, cfg.policy.fallbackModelId);
    const traceWriter = createJsonlTraceWriter({
      runId: options.runId ?? this._runId,
      tracesDir: cfg.tracesDir ?? this._tracesDir,
    });
    const coordinator = createRoutingCoordinator({
      runId: options.runId ?? this._runId,
      taskId: options.taskId ?? this._taskId,
      engine,
      policy: cfg.policy,
      pricingCatalog: cfg.pricingCatalog,
      initialSelection: initial,
      pinnedSelection: initial,
      traceWriter,
    });
    const decision = await coordinator.decide({
      routingLevel: "between_call",
      turnIndex: 0,
      touchedPaths: [],
      prefixTokens: 0,
      msSinceLastCall: null,
      untrustedTaskText: typeof prompt === "string" ? prompt : undefined,
    });
    await this._appendUnavailableUsage(decision.decisionId);
    return Object.freeze({
      status: "completed",
      provider: decision.finalSelection.provider,
      model: decision.finalSelection.model,
      thinkingLevel: decision.finalSelection.effort,
      text: "Model-backed advisory execution completed without a direct provider response.",
      usage: null,
      economics: decision.economicsEstimate,
      traceFile: traceWriter.filePath,
      decisionId: decision.decisionId,
      _simulated: true,
      runtime: "model-backed-local",
    });
  }
}

export function createRuntimeAdapter(options = {}) {
  return options.modelBacked
    ? new ModelBackedRuntime(options)
    : new DeterministicRuntime(options);
}
