/**
 * Pi 1.8.0 Extension Entrypoint (`routed-harness`) integrating the offline-tested
 * Routed Harness components without duplicating engine, policy, economics,
 * context-integrity, command, receipt, or telemetry logic:
 * - Decision engines (`src/engines/deterministic-engine.mjs`, `model-backed-engine.mjs`)
 * - Independent policy enforcement (`src/policy/enforcer.mjs`, `loader.mjs`)
 * - Pre-switch routing economics (`src/economics/estimator.mjs`)
 * - Context integrity & compaction tracking (`src/context/tracker.mjs`)
 * - Structured live-session signal tracking (`src/routing/signals.mjs`)
 * - Two-level routing coordinator (`src/routing/router.mjs`)
 * - Append-only JSONL telemetry & usage capture (`src/telemetry/trace-writer.mjs`)
 * - Plain-language `/route` explanation, `/route off` pinning, and receipt (`src/commands/`)
 *
 * Primary per-LLM-call hook: `pi.registerVirtualModel()` (`route(request, ctx)`),
 * returning BOTH `{ model, thinkingLevel, state? }` per Pi 1.8.0's `ModelRoute`
 * contract (`dist/core/virtual-models.d.ts`).
 *
 * Limitations documented from Pi 1.8.0 source verification:
 * - Changing models does not automatically preserve or select reasoning effort;
 *   `route()` explicitly returns `thinkingLevel` approved by policy. Pi clamps
 *   `thinkingLevel` to physical model capabilities (or `"off"` if `reasoning: false`).
 *   If a sensitive-path floor requires reasoning and a target physical model
 *   reports `reasoning === false`, selection fails safely instead of downgrading.
 * - Multi-provider prompt cache retention across effort-only changes remains
 *   empirically unverified offline (`REQ-12`).
 * - Switching away via `pi.setModel()` requires calling `pi.setThinkingLevel()`
 *   afterward because `setModel()` resets thinking level; in virtual-model mode,
 *   keeping the virtual router active under `/route off` preserves sensitive-path
 *   policy safety checks on subsequent calls.
 *
 * @module plugin/index
 */

import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { createDeterministicEngine } from "../engines/deterministic-engine.mjs";
import { createModelBackedEngine } from "../engines/model-backed-engine.mjs";
import { dispatchPiSubtask } from "../engines/pi-subtask-dispatcher.mjs";
import { evaluatePolicy } from "../policy/enforcer.mjs";
import { findAllowedModel, validatePolicyConfig } from "../policy/loader.mjs";
import { validatePricingCatalog } from "../economics/estimator.mjs";
import {
  buildActualUsageEvent,
  createJsonlTraceWriter,
} from "../telemetry/trace-writer.mjs";
import { createRoutingCoordinator, ROUTING_ACTIONS } from "../routing/router.mjs";
import { formatRouteExplanation } from "../commands/route-command.mjs";
import { createRoutingControl } from "../commands/control.mjs";
import { buildTaskReceipt, formatReceiptSummary } from "../commands/receipt.mjs";

export const DEFAULT_VIRTUAL_PROVIDER = "routed";
export const DEFAULT_VIRTUAL_ID = "auto";
export const DEFAULT_VIRTUAL_NAME = "Routed Harness (Auto)";

const DEFAULT_THINKING_LEVELS = Object.freeze([
  "off",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
]);

const FILE_PATH_TOOLS = new Set(["read", "edit", "write", "grep", "find", "ls"]);
const TEST_CMD_PATTERN = /\b(pytest|vitest|jest|mocha|node\s+--test|cargo\s+test|go\s+test|npm\s+test|pnpm\s+test)\b/i;

function readJsonFileIfExists(filePath, label) {
  if (!filePath) return null;
  if (!existsSync(filePath)) {
    throw new Error(`${label} file not found: ${filePath}`);
  }
  const text = readFileSync(filePath, "utf8");
  return JSON.parse(text);
}

function deriveEngineFromPolicy({
  engineKind,
  policy,
  decisionCaller,
  engineName,
  fallbackModel,
  fallbackEffort,
}) {
  if (engineKind === "model_backed") {
    if (typeof decisionCaller !== "function") {
      throw new TypeError(
        "engineKind='model_backed' requires an injected decisionCaller function; no built-in network/provider calls are allowed in the plugin adapter."
      );
    }
    return createModelBackedEngine({
      name: engineName ?? "routed-harness-model-backed",
      decisionCaller,
      fallbackModel: fallbackModel ?? policy.fallbackModelId,
      fallbackEffort: fallbackEffort ?? policy.effortOrder[0],
    });
  }

  const sorted = [...policy.allowedModels].sort((a, b) => a.tierRank - b.tierRank);
  const fastEntry = sorted[0];
  const strongEntry = sorted[sorted.length - 1];
  const balancedEntry = sorted.length >= 3 ? sorted[Math.floor(sorted.length / 2)] : strongEntry;

  const efforts = policy.effortOrder;
  const lowEffort = efforts[0];
  const highEffort = efforts[efforts.length - 1];
  const mediumEffort = efforts.length >= 3 ? efforts[Math.floor(efforts.length / 2)] : lowEffort;

  return createDeterministicEngine({
    name: engineName ?? "routed-harness-deterministic",
    fastModel: fastEntry.id,
    balancedModel: balancedEntry.id,
    strongModel: strongEntry.id,
    lowEffort,
    mediumEffort,
    highEffort,
    repeatedEditThreshold: policy.stepUpRules.repeatedEditThreshold,
    stagnantTurnThreshold: policy.stepUpRules.stagnantTurnThreshold,
    escalationSignalThreshold: policy.stepUpRules.minActiveSignals,
    stepDownCleanTurnsThreshold: policy.stepDownRules.minCleanTurns,
  });
}

function resolveSelectionFromPolicy(policy, rawSel, fallbackModelId) {
  const modelId = rawSel?.model ?? fallbackModelId;
  const allowed = findAllowedModel(policy, modelId);
  if (!allowed) {
    throw new TypeError(`Selection model '${String(modelId)}' is not in policy.allowedModels.`);
  }
  const effort = rawSel?.effort ?? allowed.allowedEfforts[0];
  if (!allowed.allowedEfforts.includes(effort)) {
    throw new TypeError(`Effort '${effort}' is not permitted for model '${allowed.id}'.`);
  }
  return Object.freeze({
    provider: rawSel?.provider ?? allowed.provider,
    model: allowed.id,
    effort,
  });
}

function loadRuntimeConfig(options = {}, env = process.env) {
  const moduleDir = dirname(fileURLToPath(import.meta.url));
  const defaultBundledConfigPath = join(moduleDir, "..", "..", "routed-harness-config.json");
  const containerConfigPath = "/tmp/harbor-pi-agent/routed-harness/config.json";

  const runtimeConfigPath =
    options.runtimeConfigPath ??
    env.TRP2_RUNTIME_CONFIG_PATH ??
    (options.skipDefaultConfigLookup
      ? null
      : existsSync(containerConfigPath)
      ? containerConfigPath
      : existsSync(defaultBundledConfigPath)
        ? defaultBundledConfigPath
        : null);

  const fileCfg = runtimeConfigPath
    ? readJsonFileIfExists(runtimeConfigPath, "TRP2_RUNTIME_CONFIG_PATH")
    : {};

  const merged = {
    ...(fileCfg && typeof fileCfg === "object" ? fileCfg : {}),
    ...options,
  };

  const rawPolicy =
    merged.policy ??
    readJsonFileIfExists(merged.policyPath ?? env.TRP2_POLICY_PATH, "policyPath");
  const rawPricing =
    merged.pricingCatalog ??
    readJsonFileIfExists(merged.pricingPath ?? env.TRP2_PRICING_PATH, "pricingPath");
  const configA =
    merged.configA ??
    readJsonFileIfExists(merged.configAPath ?? env.TRP2_CONFIG_A_PATH, "configAPath") ??
    null;

  const virtualProvider =
    merged.virtualProvider ?? env.TRP2_VIRTUAL_PROVIDER ?? DEFAULT_VIRTUAL_PROVIDER;
  const virtualId = merged.virtualId ?? env.TRP2_VIRTUAL_ID ?? DEFAULT_VIRTUAL_ID;
  const virtualName = merged.virtualName ?? DEFAULT_VIRTUAL_NAME;
  const tracesDir =
    merged.tracesDir ??
    env.TRP2_TRACE_DIR ??
    (existsSync("/logs/agent") ? "/logs/agent/traces" : "traces");
  const receiptsDir =
    merged.receiptsDir ??
    env.TRP2_RECEIPT_DIR ??
    (existsSync("/logs/agent") ? "/logs/agent/receipts" : "receipts");
  const runId = merged.runId ?? env.TRP2_RUN_ID ?? `pi-run-${Date.now()}`;
  const taskId = merged.taskId ?? env.TRP2_TASK_ID ?? "pi-session-task";
  const engineKind = merged.engineKind ?? env.TRP2_ENGINE_KIND ?? "deterministic";

  if (!rawPolicy || !rawPricing) {
    return Object.freeze({
      configured: false,
      reason:
        "Policy and pricingCatalog are not configured; provide inline options or TRP2_POLICY_PATH / TRP2_PRICING_PATH.",
      virtualProvider,
      virtualId,
      virtualName,
      tracesDir,
      receiptsDir,
      runId,
      taskId,
      engineKind,
      thinkingLevels: DEFAULT_THINKING_LEVELS,
      autoSelectVirtualModel: Boolean(merged.autoSelectVirtualModel ?? false),
      routingDisabled: Boolean(merged.routingDisabled ?? false),
    });
  }

  const policy = validatePolicyConfig(rawPolicy);
  const pricingCatalog = validatePricingCatalog(rawPricing);
  const engine =
    merged.engine ??
    deriveEngineFromPolicy({
      engineKind,
      policy,
      decisionCaller: merged.decisionCaller,
      engineName: merged.engineName,
      fallbackModel: merged.initialSelection?.model ?? policy.fallbackModelId,
      fallbackEffort: merged.initialSelection?.effort ?? policy.effortOrder[0],
    });

  const initialSelection = resolveSelectionFromPolicy(
    policy,
    merged.initialSelection,
    policy.fallbackModelId
  );
  const pinnedSelection = resolveSelectionFromPolicy(
    policy,
    merged.pinnedSelection ?? initialSelection,
    policy.fallbackModelId
  );

  return Object.freeze({
    configured: true,
    reason: null,
    policy,
    pricingCatalog,
    configA,
    engine,
    engineKind,
    engineVersion: merged.engineVersion ?? "0.8.0-plugin",
    initialSelection,
    pinnedSelection,
    virtualProvider,
    virtualId,
    virtualName,
    thinkingLevels: policy.effortOrder,
    tracesDir,
    receiptsDir,
    runId,
    taskId,
    autoSelectVirtualModel: Boolean(merged.autoSelectVirtualModel ?? false),
    routingDisabled: Boolean(merged.routingDisabled ?? false),
  });
}

function estimateTextTokensConservative(text) {
  if (typeof text !== "string" || text.length === 0) return 0;
  return Math.ceil(text.length / 4);
}

/**
 * Extract only structural signals/metadata from Pi messages without letting
 * untrusted prompt text manufacture file paths or stress signals.
 */
export function extractStructuralContext(messages = [], extraTouchedPaths = []) {
  const touched = new Set(Array.isArray(extraTouchedPaths) ? extraTouchedPaths.map(String) : []);
  const blocks = [];
  let untrustedTaskText = undefined;
  let prefixChars = 0;

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    if (!msg || typeof msg !== "object") continue;

    if (msg.role === "user") {
      if (typeof msg.content === "string") {
        untrustedTaskText = msg.content;
        prefixChars += msg.content.length;
      } else if (Array.isArray(msg.content)) {
        const text = msg.content
          .filter((b) => b && b.type === "text" && typeof b.text === "string")
          .map((b) => b.text)
          .join("\n");
        if (text.length > 0) untrustedTaskText = text;
        prefixChars += text.length;
      }
      blocks.push({ kind: "text", originModel: null, originProvider: null, blockId: `user-${i}` });
      continue;
    }

    if (msg.role === "assistant") {
      const originModel = msg.model ?? null;
      const originProvider = msg.provider ?? null;
      const parts = Array.isArray(msg.content) ? msg.content : [];
      for (let j = 0; j < parts.length; j++) {
        const part = parts[j];
        if (!part || typeof part !== "object") continue;
        if (part.type === "thinking") {
          prefixChars += typeof part.thinking === "string" ? part.thinking.length : 0;
          blocks.push({
            kind: "thinking",
            originModel,
            originProvider,
            signature: part.thinkingSignature ?? null,
            blockId: `asst-${i}-think-${j}`,
          });
        } else if (part.type === "toolCall") {
          if (FILE_PATH_TOOLS.has(String(part.name ?? ""))) {
            const candidatePath =
              part.arguments?.path ?? part.arguments?.file_path ?? part.arguments?.target_file;
            if (typeof candidatePath === "string" && candidatePath.trim() !== "") {
              touched.add(candidatePath.trim());
            }
          }
          blocks.push({
            kind: "tool_call",
            originModel,
            originProvider,
            blockId: `asst-${i}-tc-${j}`,
          });
        } else if (part.type === "text") {
          prefixChars += typeof part.text === "string" ? part.text.length : 0;
          blocks.push({
            kind: "text",
            originModel,
            originProvider,
            blockId: `asst-${i}-txt-${j}`,
          });
        }
      }
      continue;
    }

    if (msg.role === "toolResult") {
      if (FILE_PATH_TOOLS.has(String(msg.toolName ?? "")) && typeof msg.details?.path === "string") {
        touched.add(msg.details.path.trim());
      }
      const resultTextLen = Array.isArray(msg.content)
        ? msg.content.reduce((acc, b) => acc + (typeof b?.text === "string" ? b.text.length : 0), 0)
        : 0;
      prefixChars += resultTextLen;
      blocks.push({
        kind: "tool_result",
        originModel: null,
        originProvider: null,
        blockId: `toolres-${i}`,
      });
    }
  }

  return Object.freeze({
    touchedPaths: Object.freeze([...touched]),
    blocks: Object.freeze(blocks),
    untrustedTaskText,
    estimatedPrefixTokens: estimateTextTokensConservative("x".repeat(prefixChars)),
  });
}

function isVirtualModelObject(model) {
  return Boolean(model && model.api === "virtual");
}

function modelHasAuth(modelRegistry, model) {
  if (!modelRegistry || !model) return false;
  if (typeof modelRegistry.hasConfiguredAuth === "function") {
    return Boolean(modelRegistry.hasConfiguredAuth(model));
  }
  if (typeof modelRegistry.getAvailable === "function") {
    const avail = modelRegistry.getAvailable();
    return Array.isArray(avail)
      ? avail.some((m) => m.provider === model.provider && m.id === model.id)
      : false;
  }
  return false;
}

/**
 * Resolve a policy-approved `(provider, model)` in Pi's `ModelRegistry`, verify it
 * is physical and has configured auth, and verify reasoning-effort compatibility.
 */
export function resolveAndVerifyPhysicalModel(
  modelRegistry,
  selection,
  { floorEnforced = false } = {}
) {
  if (!modelRegistry || typeof modelRegistry.find !== "function") {
    return Object.freeze({
      ok: false,
      model: null,
      thinkingLevel: null,
      effortNote: null,
      reason: "ModelRegistry is unavailable; cannot resolve or verify physical model auth.",
    });
  }

  if (!selection?.provider || !selection?.model) {
    return Object.freeze({
      ok: false,
      model: null,
      thinkingLevel: null,
      effortNote: null,
      reason: "Policy did not yield a valid target provider/model.",
    });
  }

  const physical = modelRegistry.find(selection.provider, selection.model);
  if (!physical) {
    return Object.freeze({
      ok: false,
      model: null,
      thinkingLevel: null,
      effortNote: null,
      reason: `Physical model '${selection.provider}/${selection.model}' is not registered in Pi ModelRegistry.`,
    });
  }

  if (isVirtualModelObject(physical)) {
    return Object.freeze({
      ok: false,
      model: null,
      thinkingLevel: null,
      effortNote: null,
      reason: `Target '${selection.provider}/${selection.model}' resolved to a virtual model instead of a physical model.`,
    });
  }

  if (!modelHasAuth(modelRegistry, physical)) {
    return Object.freeze({
      ok: false,
      model: null,
      thinkingLevel: null,
      effortNote: null,
      reason: `Missing configured authentication for physical model '${physical.provider}/${physical.id}'.`,
    });
  }

  const requestedEffort = selection.effort ?? "off";
  if (requestedEffort !== "off" && physical.reasoning === false) {
    if (floorEnforced) {
      return Object.freeze({
        ok: false,
        model: null,
        thinkingLevel: null,
        effortNote: null,
        reason: `Sensitive-path policy floor requires reasoning effort '${requestedEffort}', but '${physical.provider}/${physical.id}' has reasoning=false.`,
      });
    }
    return Object.freeze({
      ok: true,
      model: physical,
      thinkingLevel: "off",
      effortNote: `Model '${physical.id}' reports reasoning=false; Pi clamps thinkingLevel from '${requestedEffort}' to 'off'.`,
      reason: null,
    });
  }

  return Object.freeze({
    ok: true,
    model: physical,
    thinkingLevel: requestedEffort,
    effortNote: null,
    reason: null,
  });
}

function mapPiUsageToRecordFields(usage) {
  if (!usage || typeof usage !== "object") return null;
  const toNonNegIntOrNull = (val) =>
    typeof val === "number" && Number.isFinite(val) && val >= 0 ? Math.trunc(val) : null;

  const totalCost =
    usage.cost && typeof usage.cost === "object" && typeof usage.cost.total === "number"
      ? usage.cost.total
      : null;

  return {
    inputTokens: toNonNegIntOrNull(usage.input),
    cachedInputTokens: toNonNegIntOrNull(usage.cacheRead),
    uncachedInputTokens: null,
    cacheWriteTokens: toNonNegIntOrNull(usage.cacheWrite),
    outputTokens: toNonNegIntOrNull(usage.output),
    reasoningTokens: toNonNegIntOrNull(usage.reasoning),
    providerReportedCostUsd:
      totalCost !== null && Number.isFinite(totalCost) && totalCost >= 0 ? totalCost : null,
  };
}

/**
 * Factory returning a Pi 1.8.0 `ExtensionFactory` bound to explicit config/options
 * (or environment variables when invoked by Pi directly).
 *
 * @param {Object} [options]
 */
export function createRoutedHarnessExtension(options = {}) {
  const cfg = loadRuntimeConfig(options);

  let runtime = null;
  if (cfg.configured) {
    const traceWriter = createJsonlTraceWriter({
      runId: cfg.runId,
      tracesDir: cfg.tracesDir,
    });
    const coordinator = createRoutingCoordinator({
      runId: cfg.runId,
      taskId: cfg.taskId,
      engine: cfg.engine,
      engineVersion: cfg.engineVersion,
      policy: cfg.policy,
      pricingCatalog: cfg.pricingCatalog,
      initialSelection: cfg.initialSelection,
      pinnedSelection: cfg.pinnedSelection,
      routingDisabled: cfg.routingDisabled,
      traceWriter,
    });
    const routingControl = createRoutingControl({ coordinator, traceWriter });

    runtime = {
      cfg,
      traceWriter,
      coordinator,
      routingControl,
      decisions: [],
      usageEvents: [],
      controlEvents: [],
      usageByDecisionId: new Map(),
      executionByDecisionId: new Map(),
      latestDecision: null,
      latestActualUsage: null,
      pendingDispatch: null,
      lastCallStartMs: null,
      turnSeq: 0,
      usageSeq: 0,
      touchedPaths: new Set(),
      latestReceipt: null,
    };
  }

  async function appendUnavailableUsage(dispatchLike, callOutcome, reasonText) {
    if (!runtime || !dispatchLike?.decisionId) return null;
    if (runtime.usageByDecisionId.has(dispatchLike.decisionId)) {
      return runtime.usageByDecisionId.get(dispatchLike.decisionId);
    }
    runtime.usageSeq += 1;
    const usageEvent = buildActualUsageEvent({
      runId: runtime.cfg.runId,
      usageEventId: `${runtime.cfg.runId}-use-${String(runtime.usageSeq).padStart(4, "0")}`,
      decisionId: dispatchLike.decisionId,
      status: callOutcome === "error" || callOutcome === "aborted" ? "failed" : "unavailable",
      actualProvider: dispatchLike.actualProvider ?? null,
      actualModel: dispatchLike.actualModel ?? null,
      usageSource: "unavailable",
      billingVerified: false,
      callOutcome,
      latencyMs:
        typeof dispatchLike.startedAtMs === "number"
          ? Math.max(0, Date.now() - dispatchLike.startedAtMs)
          : null,
      unavailableReason: reasonText,
    });
    await runtime.traceWriter.appendActualUsage(usageEvent);
    runtime.usageEvents.push(usageEvent);
    runtime.usageByDecisionId.set(dispatchLike.decisionId, usageEvent);
    runtime.latestActualUsage = usageEvent;
    return usageEvent;
  }

  function formatLiveRouteOutput() {
    if (!runtime) {
      return {
        available: false,
        executed: false,
        switchExecuted: false,
        text: `Routed Harness is not configured: ${cfg.reason}`,
        explanation: null,
        executionState: null,
      };
    }

    const decision = runtime.latestDecision;
    const actualUsage = decision ? runtime.usageByDecisionId.get(decision.decisionId) ?? null : null;
    const execState = decision ? runtime.executionByDecisionId.get(decision.decisionId) ?? null : null;
    const explanation = formatRouteExplanation({ decision, actualUsage });

    let extraExecutionLine = null;
    if (decision && execState) {
      if (execState.status === "dispatched_pending") {
        extraExecutionLine = `Live dispatch status: dispatched_pending (awaiting response confirmation for ${execState.intendedSelection.provider}/${execState.intendedSelection.model}:${execState.intendedThinkingLevel}; switchExecuted=false)`;
      } else if (execState.status === "completed") {
        extraExecutionLine = `Live dispatch status: completed (actual=${execState.actualProvider}/${execState.actualModel}:${execState.actualThinkingLevel ?? "unknown"}, switchExecuted=${execState.switchExecuted})`;
      } else {
        extraExecutionLine = `Live dispatch status: ${execState.status} (switchExecuted=false; reason=${execState.reason ?? "unavailable"})`;
      }
    }

    const controlState = runtime.routingControl.getControlState();
    const controlLine = `Control state: routingDisabled=${controlState.routingDisabled}, pinned=${controlState.pinnedSelection.provider}/${controlState.pinnedSelection.model}:${controlState.pinnedSelection.effort}`;
    const text = [
      explanation.summaryText,
      ...(extraExecutionLine ? [extraExecutionLine] : []),
      controlLine,
    ].join("\n");

    return {
      available: explanation.available,
      executed: Boolean(execState?.executed),
      switchExecuted: Boolean(execState?.switchExecuted),
      text,
      explanation,
      executionState: execState,
      controlState,
    };
  }

  async function finalizePendingOnRetry(failedInfo) {
    if (!runtime?.pendingDispatch) return;
    const pending = runtime.pendingDispatch;
    runtime.pendingDispatch = null;

    const errMsg =
      failedInfo?.message?.errorMessage ?? "Provider request failed before completion.";
    runtime.lastCallStartMs = pending.startedAtMs;
    await appendUnavailableUsage(
      {
        decisionId: pending.decisionId,
        actualProvider: failedInfo?.model?.provider ?? null,
        actualModel: failedInfo?.model?.id ?? null,
        startedAtMs: pending.startedAtMs,
      },
      "error",
      errMsg
    );
    // A failed attempt may have incurred partial provider usage. No complete
    // billing record is available here, so a later decision cannot spend as
    // though this attempt cost nothing.
    runtime.coordinator.markCumulativeCostUnknown();

    runtime.executionByDecisionId.set(pending.decisionId, {
      decisionId: pending.decisionId,
      status: "failed",
      executed: false,
      switchExecuted: false,
      intendedSelection: pending.intendedSelection,
      intendedThinkingLevel: pending.intendedThinkingLevel,
      actualProvider: failedInfo?.model?.provider ?? null,
      actualModel: failedInfo?.model?.id ?? null,
      actualThinkingLevel: failedInfo?.thinkingLevel ?? null,
      reason: errMsg,
    });
  }

  async function persistReceipt() {
    if (!runtime) return null;
    const receipt = buildTaskReceipt({
      runId: runtime.cfg.runId,
      taskId: runtime.cfg.taskId,
      decisions: runtime.decisions,
      usageEvents: runtime.usageEvents,
      controlEvents: runtime.controlEvents,
      pricingCatalog: runtime.cfg.pricingCatalog,
      configAConfig: runtime.cfg.configA,
    });
    const summaryText = formatReceiptSummary(receipt);
    await mkdir(runtime.cfg.receiptsDir, { recursive: true });
    await writeFile(
      join(runtime.cfg.receiptsDir, `${runtime.cfg.runId}-receipt.json`),
      `${JSON.stringify(receipt, null, 2)}\n`,
      "utf8"
    );
    await writeFile(
      join(runtime.cfg.receiptsDir, `${runtime.cfg.runId}-receipt.txt`),
      `${summaryText}\n`,
      "utf8"
    );
    runtime.latestReceipt = { receipt, summaryText };
    return runtime.latestReceipt;
  }

  function routeDirectRequest(request, ctx) {
    const coordState = runtime.coordinator.getCoordinatorState();
    const preferred =
      request.previous?.model &&
      findAllowedModel(runtime.cfg.policy, request.previous.model.id)?.provider ===
        request.previous.model.provider
        ? {
            model: request.previous.model.id,
            provider: request.previous.model.provider,
            effort: request.previous.thinkingLevel ?? coordState.activeSelection.effort,
          }
        : coordState.pinnedSelection;

    const evalRes = evaluatePolicy({
      recommendation: {
        recommendedModel: preferred.model,
        recommendedEffort: preferred.effort,
        confidence: 1,
        reason: "Direct/compaction request routed through independent policy check.",
        routingLevel: "between_call",
        signalsUsed: ["direct_request"],
      },
      engineName: "direct-request-policy-guard",
      policy: runtime.cfg.policy,
      context: {
        touchedPaths: [...runtime.touchedPaths],
        currentModel: coordState.activeSelection.model,
        currentEffort: coordState.activeSelection.effort,
        cumulativeCostUsd: coordState.cumulativeCostUsd,
        routingDisabled: coordState.routingDisabled,
        pinnedModelId: coordState.pinnedSelection.model,
        pinnedEffort: coordState.pinnedSelection.effort,
        routingLevel: "between_call",
      },
    });

    if (!evalRes.allowExecution || !evalRes.finalDecision.model) {
      throw new Error(
        `Direct request denied by policy rule '${evalRes.primaryRuleFired}'.`
      );
    }
    const resolved = resolveAndVerifyPhysicalModel(ctx.modelRegistry, evalRes.finalDecision, {
      floorEnforced: evalRes.floorEnforced,
    });
    if (!resolved.ok) {
      throw new Error(resolved.reason);
    }
    return { model: resolved.model, thinkingLevel: resolved.thinkingLevel };
  }

  return function routedHarnessExtension(pi) {
    pi.registerVirtualModel({
      provider: cfg.virtualProvider,
      id: cfg.virtualId,
      name: cfg.virtualName,
      thinkingLevels: cfg.thinkingLevels,
      async route(request, ctx) {
        if (!runtime) {
          throw new Error(
            `Routed Harness extension cannot route '${cfg.virtualProvider}/${cfg.virtualId}': ${cfg.reason}`
          );
        }

        if (request.reason === "direct") {
          return routeDirectRequest(request, ctx);
        }

        if (request.reason === "retry" && request.failed) {
          await finalizePendingOnRetry(request.failed);
        }

        const extracted = extractStructuralContext(request.messages ?? [], [
          ...runtime.touchedPaths,
        ]);
        for (const p of extracted.touchedPaths) runtime.touchedPaths.add(p);

        const nowMs = Date.now();
        const msSinceLastCall =
          runtime.lastCallStartMs !== null ? Math.max(0, nowMs - runtime.lastCallStartMs) : null;
        const coordBefore = runtime.coordinator.getCoordinatorState();
        const currentTurn = runtime.turnSeq;
        runtime.turnSeq += 1;

        const decision = await runtime.coordinator.decide({
          routingLevel: "between_call",
          turnIndex: currentTurn,
          touchedPaths: [...runtime.touchedPaths],
          prefixTokens: extracted.estimatedPrefixTokens,
          msSinceLastCall,
          blocks: extracted.blocks,
          untrustedTaskText: extracted.untrustedTaskText,
        });

        runtime.decisions.push(decision.traceRecord);
        runtime.latestDecision = decision;

        if (!decision.decisionResult.allowExecution || !decision.finalSelection?.model) {
          await appendUnavailableUsage(
            { decisionId: decision.decisionId, startedAtMs: nowMs },
            "unavailable",
            decision.reason
          );
          runtime.executionByDecisionId.set(decision.decisionId, {
            decisionId: decision.decisionId,
            status: "policy_rejected",
            executed: false,
            switchExecuted: false,
            intendedSelection: decision.finalSelection,
            intendedThinkingLevel: null,
            actualProvider: null,
            actualModel: null,
            actualThinkingLevel: null,
            reason: decision.reason,
          });
          throw new Error(`Routing decision rejected execution: ${decision.reason}`);
        }

        const resolved = resolveAndVerifyPhysicalModel(
          ctx.modelRegistry,
          decision.finalSelection,
          { floorEnforced: decision.decisionResult.floorEnforced }
        );

        if (!resolved.ok) {
          // Revert optimistic contextTracker update so coordinator state stays truthful
          if (
            decision.action === ROUTING_ACTIONS.SWITCH_MODEL ||
            decision.finalSelection.model !== coordBefore.activeSelection.model
          ) {
            runtime.coordinator.contextTracker.recordModelSwitch({
              toModel: coordBefore.activeSelection.model,
              toProvider: coordBefore.activeSelection.provider,
              excludedThinkingBlocksCount: 0,
              reason: "revert_unexecuted_switch_unavailable_or_missing_auth",
            });
          }

          await appendUnavailableUsage(
            { decisionId: decision.decisionId, startedAtMs: nowMs },
            "unavailable",
            resolved.reason
          );
          runtime.executionByDecisionId.set(decision.decisionId, {
            decisionId: decision.decisionId,
            status: "unavailable",
            executed: false,
            switchExecuted: false,
            intendedSelection: decision.finalSelection,
            intendedThinkingLevel: decision.finalSelection.effort,
            actualProvider: null,
            actualModel: null,
            actualThinkingLevel: null,
            reason: resolved.reason,
          });
          throw new Error(resolved.reason);
        }

        const switchIntended =
          decision.action === ROUTING_ACTIONS.SWITCH_MODEL ||
          (decision.action === ROUTING_ACTIONS.ROUTING_DISABLED_PINNED &&
            (resolved.model.id !== decision.activeBefore.model ||
              resolved.model.provider !== decision.activeBefore.provider));

        const dispatch = {
          decisionId: decision.decisionId,
          activeBefore: decision.activeBefore,
          intendedSelection: decision.finalSelection,
          intendedProvider: resolved.model.provider,
          intendedModel: resolved.model.id,
          intendedThinkingLevel: resolved.thinkingLevel,
          switchIntended,
          effortNote: resolved.effortNote,
          startedAtMs: nowMs,
        };
        runtime.pendingDispatch = dispatch;
        runtime.executionByDecisionId.set(decision.decisionId, {
          decisionId: decision.decisionId,
          status: "dispatched_pending",
          executed: false,
          switchExecuted: false,
          intendedSelection: decision.finalSelection,
          intendedThinkingLevel: resolved.thinkingLevel,
          actualProvider: null,
          actualModel: null,
          actualThinkingLevel: null,
          effortNote: resolved.effortNote,
          reason: decision.reason,
        });

        const nextState = Object.freeze({
          decisionId: decision.decisionId,
          provider: resolved.model.provider,
          model: resolved.model.id,
          thinkingLevel: resolved.thinkingLevel,
          routingDisabled: decision.decisionResult.routingDisabled,
        });

        return {
          model: resolved.model,
          thinkingLevel: resolved.thinkingLevel,
          state: nextState,
        };
      },
    });

    pi.on("before_agent_start", async (event, ctx) => {
      if (!runtime || !cfg.autoSelectVirtualModel) return undefined;
      if (
        ctx.model?.provider === cfg.virtualProvider &&
        ctx.model?.id === cfg.virtualId
      ) {
        return undefined;
      }
      const vm = ctx.modelRegistry?.find?.(cfg.virtualProvider, cfg.virtualId);
      if (vm) {
        const switched = await pi.setModel(vm);
        if (switched && typeof pi.setThinkingLevel === "function") {
          pi.setThinkingLevel(cfg.initialSelection.effort);
        }
      }
      return undefined;
    });

    pi.on("tool_execution_end", async (event) => {
      if (!runtime || !event) return;
      const toolName = String(event.toolName ?? "");
      if (toolName === "bash" || toolName === "powershell") {
        const isTest = TEST_CMD_PATTERN.test(String(event.args?.command ?? ""));
        runtime.coordinator.signalTracker.recordEvent({
          type: event.isError
            ? isTest
              ? "tests_failed"
              : "command_failed"
            : isTest
              ? "tests_passed"
              : "command_succeeded",
          source: "pi_tool_execution_end",
          turnIndex: runtime.turnSeq,
        });
      } else if ((toolName === "edit" || toolName === "write") && !event.isError) {
        const regionPath = String(
          event.args?.path ?? event.args?.file_path ?? event.args?.target_file ?? "unknown_file"
        ).trim();
        if (regionPath !== "unknown_file") {
          runtime.touchedPaths.add(regionPath);
        }
        runtime.coordinator.signalTracker.recordEvent({
          type: "file_region_edited",
          source: "pi_tool_execution_end",
          regionKey: regionPath,
          turnIndex: runtime.turnSeq,
        });
      }
    });

    pi.on("turn_end", async (event) => {
      if (!runtime || !event) return;
      const noProgress =
        event.noProgress === true ||
        event.turnWithoutProgress === true ||
        event.stagnant === true;
      runtime.coordinator.signalTracker.recordEvent({
        type: noProgress ? "no_progress_turn" : "clean_turn",
        source: "pi_turn_end",
        turnIndex: runtime.turnSeq,
      });
    });

    pi.on("session_compact", async (event) => {
      if (!runtime) return;
      runtime.coordinator.contextTracker.recordCompaction({
        reason: event?.reason ?? "pi_session_compact",
      });
    });

    pi.on("message_end", async (event) => {
      if (!runtime || event?.message?.role !== "assistant") return undefined;
      const pending = runtime.pendingDispatch;
      if (!pending) return undefined;
      runtime.pendingDispatch = null;
      // Provider cache TTL starts when the prior request starts; include its
      // generation time when calculating elapsed lifetime for the next call.
      runtime.lastCallStartMs = pending.startedAtMs;

      const msg = event.message;
      const actualProvider = typeof msg.provider === "string" ? msg.provider : null;
      const actualModel = typeof msg.model === "string" ? msg.model : null;
      const actualThinkingLevel =
        typeof msg.thinkingLevel === "string" ? msg.thinkingLevel : null;
      const stopReason = msg.stopReason ?? "stop";
      const responseOk = stopReason !== "error" && stopReason !== "aborted";
      const virtualFallbackMsg =
        actualProvider === cfg.virtualProvider && actualModel === cfg.virtualId;
      const mappedUsage = mapPiUsageToRecordFields(msg.usage);
      const latencyMs = Math.max(0, Date.now() - pending.startedAtMs);

      if (!responseOk || virtualFallbackMsg || !mappedUsage) {
        const callOutcome =
          stopReason === "aborted"
            ? "aborted"
            : stopReason === "error" || virtualFallbackMsg
              ? "error"
              : "unavailable";
        const failReason =
          msg.errorMessage ??
          (virtualFallbackMsg
            ? "Response remained bound to virtual model rather than dispatched physical model."
            : !mappedUsage
              ? "Assistant message omitted usage metadata."
              : `Request terminated with stopReason='${stopReason}'.`);

        await appendUnavailableUsage(
          {
            decisionId: pending.decisionId,
            actualProvider,
            actualModel,
            startedAtMs: pending.startedAtMs,
          },
          callOutcome,
          failReason
        );
        // A dispatched call without a complete provider cost record may have
        // incurred billable usage. Do not let a later task decision treat the
        // session total as zero.
        runtime.coordinator.markCumulativeCostUnknown();
        runtime.executionByDecisionId.set(pending.decisionId, {
          decisionId: pending.decisionId,
          status: callOutcome === "unavailable" ? "unavailable" : "failed",
          executed: false,
          switchExecuted: false,
          intendedSelection: pending.intendedSelection,
          intendedThinkingLevel: pending.intendedThinkingLevel,
          actualProvider,
          actualModel,
          actualThinkingLevel,
          reason: failReason,
        });
        return undefined;
      }

      runtime.coordinator.contextTracker.recordCallCompleted({
        prefixTokens:
          typeof mappedUsage.inputTokens === "number"
            ? mappedUsage.inputTokens +
              (typeof mappedUsage.cachedInputTokens === "number"
                ? mappedUsage.cachedInputTokens
                : 0)
            : 0,
      });

      runtime.usageSeq += 1;
      const usageEvent = buildActualUsageEvent({
        runId: runtime.cfg.runId,
        usageEventId: `${runtime.cfg.runId}-use-${String(runtime.usageSeq).padStart(4, "0")}`,
        decisionId: pending.decisionId,
        status: "recorded",
        actualProvider,
        actualModel,
        ...mappedUsage,
        tokenAccountingMode: "unspecified",
        usageSource:
          mappedUsage.providerReportedCostUsd !== null ? "provider_reported" : "provider_partial",
        billingVerified: false,
        callOutcome: "success",
        latencyMs,
      });

      await runtime.traceWriter.appendActualUsage(usageEvent);
      runtime.usageEvents.push(usageEvent);
      runtime.usageByDecisionId.set(pending.decisionId, usageEvent);
      runtime.latestActualUsage = usageEvent;

      if (mappedUsage.providerReportedCostUsd !== null) {
        runtime.coordinator.addCumulativeCostUsd(mappedUsage.providerReportedCostUsd);
      } else {
        runtime.coordinator.markCumulativeCostUnknown();
      }

      const matchesIntendedModel =
        actualProvider === pending.intendedProvider && actualModel === pending.intendedModel;
      const switchExecuted = Boolean(pending.switchIntended && matchesIntendedModel);

      runtime.executionByDecisionId.set(pending.decisionId, {
        decisionId: pending.decisionId,
        status: "completed",
        executed: true,
        switchExecuted,
        intendedSelection: pending.intendedSelection,
        intendedThinkingLevel: pending.intendedThinkingLevel,
        actualProvider,
        actualModel,
        actualThinkingLevel,
        effortNote: pending.effortNote,
        reason: matchesIntendedModel
          ? "Completed on policy-approved physical model."
          : `Completed on '${actualProvider}/${actualModel}' which differs from intended '${pending.intendedProvider}/${pending.intendedModel}'; switchExecuted=false.`,
      });
      return undefined;
    });

    pi.on("agent_end", async () => {
      await persistReceipt();
    });

    pi.on("session_shutdown", async () => {
      await persistReceipt();
    });

    pi.registerCommand("route", {
      description:
        "Explain latest routing decision, '/route off' to disable auto-routing safely, '/route on' to re-enable, '/route subtask <spec>' for a fresh-context routing preview, '/route receipt' for task receipt.",
      async handler(args, ctx) {
        const rawSub = String(args ?? "").trim();
        const sub = rawSub.toLowerCase();

        if (!runtime) {
          const msg = `Routed Harness is not configured: ${cfg.reason}`;
          ctx?.ui?.notify?.(msg, "warning");
          return msg;
        }

      if (sub === "subtask" || sub.startsWith("subtask ")) {
          const spec = sub === "subtask" ? "" : rawSub.replace(/^subtask\s+/i, "").trim();
          if (!spec) {
            const msg = "Usage: /route subtask <written task specification>";
            ctx?.ui?.notify?.(msg, "warning");
            return msg;
          }

          const subtaskId = `subtask-${runtime.turnSeq + 1}`;
          const decision = await runtime.coordinator.decide({
            routingLevel: "subtask",
            subtaskId,
            subtaskSpec: spec,
            subtaskSpecTokens: Math.ceil(spec.length / 4),
            approvedInputs: [],
            turnIndex: runtime.turnSeq,
            touchedPaths: [...runtime.touchedPaths],
            untrustedTaskText: spec,
          });
          runtime.turnSeq += 1;
          runtime.decisions.push(decision.traceRecord);
          runtime.latestDecision = decision;

          if (!decision.decisionResult.allowExecution || !decision.finalSelection?.model) {
            const reason = `Sub-task routing decision rejected: ${decision.reason}`;
            await appendUnavailableUsage(
              { decisionId: decision.decisionId, startedAtMs: Date.now() },
              "unavailable",
              reason
            );
            runtime.executionByDecisionId.set(decision.decisionId, {
              decisionId: decision.decisionId,
              status: "unavailable",
              executed: false,
              switchExecuted: false,
              intendedSelection: decision.finalSelection,
              intendedThinkingLevel: null,
              actualProvider: null,
              actualModel: null,
              actualThinkingLevel: null,
              reason,
            });
            return reason;
          }

          const resolved = resolveAndVerifyPhysicalModel(
            ctx?.modelRegistry,
            decision.finalSelection,
            { floorEnforced: decision.decisionResult.floorEnforced }
          );
          if (!resolved.ok) {
            await appendUnavailableUsage(
              { decisionId: decision.decisionId, startedAtMs: Date.now() },
              "unavailable",
              resolved.reason
            );
            runtime.executionByDecisionId.set(decision.decisionId, {
              decisionId: decision.decisionId,
              status: "unavailable",
              executed: false,
              switchExecuted: false,
              intendedSelection: decision.finalSelection,
              intendedThinkingLevel: decision.finalSelection.effort,
              actualProvider: null,
              actualModel: null,
              actualThinkingLevel: null,
              reason: resolved.reason,
            });
            return `Sub-task execution unavailable: ${resolved.reason}`;
          }

          const startedAtMs = Date.now();
          const subtaskDispatcher = options.subtaskDispatcher ?? dispatchPiSubtask;
          runtime.executionByDecisionId.set(decision.decisionId, {
            decisionId: decision.decisionId,
            status: "dispatched_pending",
            executed: false,
            switchExecuted: false,
            intendedSelection: decision.finalSelection,
            intendedThinkingLevel: resolved.thinkingLevel,
            actualProvider: null,
            actualModel: null,
            actualThinkingLevel: null,
            reason: "Fresh-context Pi SDK subtask dispatch started.",
          });
          try {
            const result = await subtaskDispatcher({
              selection: {
                provider: resolved.model.provider,
                model: resolved.model.id,
                effort: resolved.thinkingLevel,
              },
              prompt: spec,
              cwd: process.cwd(),
              taskId: runtime.cfg.taskId,
              subtaskId,
            });
            const latencyMs = Math.max(0, Date.now() - startedAtMs);
            const actualProvider = result?.provider ?? resolved.model.provider;
            const actualModel = result?.model ?? resolved.model.id;
            const actualThinkingLevel = result?.thinkingLevel ?? resolved.thinkingLevel;
            const mappedUsage = mapPiUsageToRecordFields(result?.message?.usage);
            runtime.coordinator.contextTracker.recordCallCompleted({
              prefixTokens: (mappedUsage?.inputTokens ?? 0) + (mappedUsage?.cachedInputTokens ?? 0),
            });
            if (!mappedUsage) {
              const reason = "Subtask completed but provider usage metadata was absent.";
              await appendUnavailableUsage({ decisionId: decision.decisionId, actualProvider, actualModel, startedAtMs }, "unavailable", reason);
              runtime.coordinator.markCumulativeCostUnknown();
              runtime.executionByDecisionId.set(decision.decisionId, {
                decisionId: decision.decisionId,
                status: "completed_usage_unavailable",
                executed: true,
                switchExecuted: false,
                intendedSelection: decision.finalSelection,
                intendedThinkingLevel: resolved.thinkingLevel,
                actualProvider,
                actualModel,
                actualThinkingLevel,
                reason,
              });
              return `Subtask ran on ${actualProvider}/${actualModel}, but usage was unavailable; cumulative cost is unknown.`;
            }
            runtime.usageSeq += 1;
            const usageEvent = buildActualUsageEvent({
              runId: runtime.cfg.runId,
              usageEventId: `${runtime.cfg.runId}-use-${String(runtime.usageSeq).padStart(4, "0")}`,
              decisionId: decision.decisionId,
              status: "recorded",
              actualProvider,
              actualModel,
              ...mappedUsage,
              tokenAccountingMode: "unspecified",
              usageSource: mappedUsage.providerReportedCostUsd !== null ? "provider_reported" : "provider_partial",
              billingVerified: false,
              callOutcome: "success",
              latencyMs,
            });
            await runtime.traceWriter.appendActualUsage(usageEvent);
            runtime.usageEvents.push(usageEvent);
            runtime.usageByDecisionId.set(decision.decisionId, usageEvent);
            runtime.latestActualUsage = usageEvent;
            if (mappedUsage.providerReportedCostUsd !== null) runtime.coordinator.addCumulativeCostUsd(mappedUsage.providerReportedCostUsd);
            else runtime.coordinator.markCumulativeCostUnknown();
            runtime.executionByDecisionId.set(decision.decisionId, {
              decisionId: decision.decisionId,
              status: "completed",
              executed: true,
              switchExecuted: false,
              intendedSelection: decision.finalSelection,
              intendedThinkingLevel: resolved.thinkingLevel,
              actualProvider,
              actualModel,
              actualThinkingLevel,
              reason: "Fresh-context Pi SDK subtask completed; actual usage recorded.",
            });
            const msg = `Subtask completed on ${actualProvider}/${actualModel}:${actualThinkingLevel}; usage and cost outcome recorded.`;
            ctx?.ui?.notify?.(msg, "info");
            return msg;
          } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            await appendUnavailableUsage({ decisionId: decision.decisionId, startedAtMs }, "error", reason);
            runtime.coordinator.markCumulativeCostUnknown();
            runtime.executionByDecisionId.set(decision.decisionId, {
              decisionId: decision.decisionId,
              status: "failed",
              executed: false,
              switchExecuted: false,
              intendedSelection: decision.finalSelection,
              intendedThinkingLevel: resolved.thinkingLevel,
              actualProvider: null,
              actualModel: null,
              actualThinkingLevel: null,
              reason,
            });
            const msg = `Subtask dispatch failed: ${reason}; cumulative cost is unknown because provider billing may be pending.`;
            ctx?.ui?.notify?.(msg, "warning");
            return msg;
          }
        }

        if (sub === "off") {
          const res = await runtime.routingControl.disableRouting({
            pinCurrent: false,
            provider: runtime.cfg.pinnedSelection.provider,
            model: runtime.cfg.pinnedSelection.model,
            effort: runtime.cfg.pinnedSelection.effort,
            source: "user_command",
            reason: "User disabled automatic routing via /route off.",
          });
          runtime.controlEvents.push(res.auditEvent);

          // Preview effective policy-governed pinned target so sensitive-path floors hold
          const coordState = runtime.coordinator.getCoordinatorState();
          const safetyEval = evaluatePolicy({
            recommendation: {
              recommendedModel: res.controlState.pinnedSelection.model,
              recommendedEffort: res.controlState.pinnedSelection.effort,
              confidence: 1,
              reason: "Verify configured pinned selection under active policy safety constraints.",
              routingLevel: "between_call",
              signalsUsed: ["manual_override_pinned"],
            },
            engineName: "route-off-policy-check",
            policy: runtime.cfg.policy,
            context: {
              touchedPaths: [...runtime.touchedPaths],
              currentModel: coordState.activeSelection.model,
              currentEffort: coordState.activeSelection.effort,
              cumulativeCostUsd: coordState.cumulativeCostUsd,
              routingDisabled: true,
              pinnedModelId: res.controlState.pinnedSelection.model,
              pinnedEffort: res.controlState.pinnedSelection.effort,
              routingLevel: "between_call",
            },
          });

          const effectiveTarget = safetyEval.finalDecision;
          const authCheck = ctx?.modelRegistry
            ? resolveAndVerifyPhysicalModel(ctx.modelRegistry, effectiveTarget, {
                floorEnforced: safetyEval.floorEnforced,
              })
            : { ok: true, model: null, thinkingLevel: effectiveTarget.effort, reason: null };

          const pinNotice = !safetyEval.allowExecution
            ? `Routing disabled (pin blocked by policy rule '${safetyEval.primaryRuleFired}').`
            : !authCheck.ok
              ? `Routing disabled (pinned target '${effectiveTarget.provider}/${effectiveTarget.model}' unavailable: ${authCheck.reason}).`
              : safetyEval.floorEnforced
                ? `Routing disabled; policy safety floor requires ${effectiveTarget.provider}/${effectiveTarget.model}:${authCheck.thinkingLevel} instead of configured pin ${res.controlState.pinnedSelection.model}.`
                : `Routing disabled; pinned to ${effectiveTarget.provider}/${effectiveTarget.model}:${authCheck.thinkingLevel} (policy safety checks remain active).`;

          ctx?.ui?.notify?.(pinNotice, authCheck.ok && safetyEval.allowExecution ? "info" : "warning");
          return pinNotice;
        }

        if (sub === "on") {
          const res = await runtime.routingControl.enableRouting({
            source: "user_command",
            reason: "User re-enabled automatic routing via /route on.",
          });
          runtime.controlEvents.push(res.auditEvent);
          const msg = `Routing re-enabled; pinned baseline remains ${res.controlState.pinnedSelection.provider}/${res.controlState.pinnedSelection.model}:${res.controlState.pinnedSelection.effort}.`;
          ctx?.ui?.notify?.(msg, "info");
          return msg;
        }

        if (sub === "receipt") {
          const out = await persistReceipt();
          ctx?.ui?.notify?.(out.summaryText, "info");
          return out.summaryText;
        }

        const out = formatLiveRouteOutput();
        ctx?.ui?.notify?.(out.text, "info");
        return out.text;
      },
    });
  };
}

export function getExtensionInspectors() {
  return { createRoutedHarnessExtension };
}

export default createRoutedHarnessExtension();
