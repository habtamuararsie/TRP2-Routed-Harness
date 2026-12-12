/**
 * Two-level offline routing coordinator integrating:
 * - Decision engines (`src/engines/`)
 * - Independent policy enforcement (`src/policy/`)
 * - Pre-switch stay-vs-switch economics (`src/economics/`)
 * - Context integrity & compaction tracking (`src/context/`)
 * - Live-session signals (`src/routing/signals.mjs`)
 * - Append-only JSONL decision tracing (`src/telemetry/`)
 *
 * NOTE: Offline routing produces validated decision records and intended
 * routing actions (`executed: false`). Actual Pi/provider call execution
 * remains outside this coordinator until runtime integration.
 *
 * @module routing/router
 */

import {
  assertDecisionEngine,
  createEngineInput,
  validateEngineRecommendation,
} from "../engines/interface.mjs";
import { findAllowedModel, validatePolicyConfig } from "../policy/loader.mjs";
import { evaluatePolicy } from "../policy/enforcer.mjs";
import {
  estimateSwitchEconomics,
  toPolicyEconomicsContext,
  validatePricingCatalog,
} from "../economics/estimator.mjs";
import {
  createContextTracker,
  createSubtaskContext,
  getEconomicsContextSignals,
  guardOutgoingPrefix,
  prepareBetweenCallContext,
} from "../context/tracker.mjs";
import { buildDecisionTraceRecord } from "../telemetry/trace-writer.mjs";
import { createSignalTracker } from "./signals.mjs";

export const ROUTING_ACTIONS = Object.freeze({
  STAY: "STAY",
  SWITCH_MODEL: "SWITCH_MODEL",
  CHANGE_EFFORT: "CHANGE_EFFORT",
  DENY_SWITCH: "DENY_SWITCH",
  REQUIRE_MORE_INFO: "REQUIRE_MORE_INFO",
  ROUTING_DISABLED_PINNED: "ROUTING_DISABLED_PINNED",
});

function generateDecisionId(runId, seq) {
  return `${runId}-dec-${String(seq).padStart(4, "0")}`;
}

function resolveProviderForModel(policy, catalog, modelId) {
  if (!modelId) return null;
  const fromPolicy = findAllowedModel(policy, modelId);
  if (fromPolicy) return fromPolicy.provider;
  const fromCatalog = catalog?.models?.[modelId];
  return fromCatalog?.provider ?? null;
}

/**
 * Create an offline two-level routing coordinator for a single run/task session.
 *
 * @param {Object} config
 * @param {string} config.runId
 * @param {string} config.taskId
 * @param {import("../engines/interface.mjs").DecisionEngine} config.engine
 * @param {string | null} [config.engineVersion]
 * @param {import("../policy/loader.mjs").PolicyConfig} config.policy
 * @param {import("../economics/estimator.mjs").PricingCatalog} config.pricingCatalog
 * @param {{ provider: string, model: string, effort: string }} config.initialSelection
 * @param {{ appendDecision: (record: unknown) => Promise<unknown>, filePath?: string }} config.traceWriter
 * @param {ReturnType<typeof createContextTracker>} [config.contextTracker]
 * @param {ReturnType<typeof createSignalTracker>} [config.signalTracker]
 * @param {boolean} [config.routingDisabled]
 * @param {{ provider?: string, model: string, effort: string }} [config.pinnedSelection]
 */
export function createRoutingCoordinator(config) {
  if (!config || typeof config !== "object") {
    throw new TypeError("RoutingCoordinator config must be a non-null object.");
  }
  if (typeof config.runId !== "string" || config.runId.trim() === "") {
    throw new TypeError("RoutingCoordinator requires a non-empty runId.");
  }
  if (typeof config.taskId !== "string" || config.taskId.trim() === "") {
    throw new TypeError("RoutingCoordinator requires a non-empty taskId.");
  }
  if (!config.traceWriter || typeof config.traceWriter.appendDecision !== "function") {
    throw new TypeError("RoutingCoordinator requires a traceWriter with appendDecision().");
  }

  const runId = config.runId.trim();
  const taskId = config.taskId.trim();
  const engine = assertDecisionEngine(config.engine);
  const engineVersion = config.engineVersion ?? null;
  const policy = validatePolicyConfig(config.policy);
  const pricingCatalog = validatePricingCatalog(config.pricingCatalog);
  const traceWriter = config.traceWriter;

  if (
    !config.initialSelection ||
    typeof config.initialSelection.model !== "string" ||
    typeof config.initialSelection.provider !== "string" ||
    typeof config.initialSelection.effort !== "string"
  ) {
    throw new TypeError("initialSelection requires { provider, model, effort }.");
  }

  const contextTracker =
    config.contextTracker ??
    createContextTracker({
      model: config.initialSelection.model,
      provider: config.initialSelection.provider,
    });
  const signalTracker = config.signalTracker ?? createSignalTracker();

  let activeEffort = config.initialSelection.effort.trim();
  let routingDisabled = Boolean(config.routingDisabled ?? false);
  let pinnedSelection = config.pinnedSelection
    ? Object.freeze({
        provider:
          config.pinnedSelection.provider ??
          resolveProviderForModel(policy, pricingCatalog, config.pinnedSelection.model) ??
          config.initialSelection.provider,
        model: config.pinnedSelection.model,
        effort: config.pinnedSelection.effort,
      })
    : Object.freeze({ ...config.initialSelection });

  let decisionSeq = 0;
  let cumulativeCostUsd = 0;
  let lastAction = null;

  function getActiveSelection() {
    const ctxState = contextTracker.getState();
    return Object.freeze({
      provider: ctxState.currentProvider,
      model: ctxState.currentModel,
      effort: activeEffort,
      contextGeneration: ctxState.contextGeneration,
    });
  }

  function getCoordinatorState() {
    return Object.freeze({
      runId,
      taskId,
      decisionSeq,
      cumulativeCostUsd,
      routingDisabled,
      pinnedSelection,
      activeSelection: getActiveSelection(),
      contextState: contextTracker.getState(),
      signalSummary: signalTracker.getSummary({
        repeatedEditThreshold: policy.stepUpRules.repeatedEditThreshold,
        stagnantTurnThreshold: policy.stepUpRules.stagnantTurnThreshold,
      }),
      lastAction,
    });
  }

  async function invokeEngineSafely(engineInput) {
    try {
      const raw = await engine.recommend(engineInput);
      return {
        recommendation: validateEngineRecommendation(raw),
        engineErrored: false,
        engineErrorDetail: null,
      };
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      const safeModel =
        engineInput.currentModel && engineInput.currentModel.trim() !== ""
          ? engineInput.currentModel.trim()
          : policy.fallbackModelId;
      const safeEffort =
        engineInput.currentEffort && engineInput.currentEffort.trim() !== ""
          ? engineInput.currentEffort.trim()
          : policy.effortOrder[0];

      return {
        recommendation: validateEngineRecommendation({
          recommendedModel: safeModel,
          recommendedEffort: safeEffort,
          confidence: 0,
          reason: `fallback_coordinator_engine_error: ${detail}`,
          routingLevel: engineInput.routingLevel,
          signalsUsed: ["coordinator_engine_error_fallback"],
        }),
        engineErrored: true,
        engineErrorDetail: detail,
      };
    }
  }

  return Object.freeze({
    getCoordinatorState,
    contextTracker,
    signalTracker,

    setRoutingDisabled(disabled, newPinned = null) {
      routingDisabled = Boolean(disabled);
      if (newPinned) {
        pinnedSelection = Object.freeze({
          provider:
            newPinned.provider ??
            resolveProviderForModel(policy, pricingCatalog, newPinned.model) ??
            getActiveSelection().provider,
          model: newPinned.model,
          effort: newPinned.effort,
        });
      }
      return getCoordinatorState();
    },

    addCumulativeCostUsd(costUsd) {
      if (typeof costUsd !== "number" || !Number.isFinite(costUsd) || costUsd < 0) {
        throw new RangeError("costUsd must be a non-negative finite number.");
      }
      if (cumulativeCostUsd === null) return null;
      cumulativeCostUsd += costUsd;
      return cumulativeCostUsd;
    },

    markCumulativeCostUnknown() {
      cumulativeCostUsd = null;
      return null;
    },

    /**
     * Execute one between-call or fresh-context sub-task routing decision,
     * integrating engine advice, economics, context integrity, policy
     * enforcement, signal state, and append-only JSONL tracing.
     */
    async decide(request) {
      if (!request || typeof request !== "object") {
        throw new TypeError("decide() requires a request object.");
      }

      const routingLevel = request.routingLevel ?? "between_call";
      if (routingLevel !== "between_call" && routingLevel !== "subtask") {
        throw new TypeError("routingLevel must be 'between_call' or 'subtask'.");
      }

      const turnIndex = Number.isInteger(request.turnIndex) ? request.turnIndex : 0;
      const touchedPaths = Array.isArray(request.touchedPaths) ? request.touchedPaths : [];
      const activeBefore = getActiveSelection();
      const parentContextState = contextTracker.getState();
      const signalSummary = signalTracker.getSummary({
        repeatedEditThreshold: policy.stepUpRules.repeatedEditThreshold,
        stagnantTurnThreshold: policy.stepUpRules.stagnantTurnThreshold,
      });

      function buildValidatedSubtask(targetModel, targetProvider) {
        const approvedInputs = request.approvedInputs ?? [];
        const approvedIds = approvedInputs.map((i) => i?.id).filter(Boolean);
        const ctx = createSubtaskContext({
          taskId,
          subtaskId: request.subtaskId ?? `subtask-${decisionSeq + 1}`,
          targetModel,
          targetProvider,
          spec: request.subtaskSpec,
          approvedInputs,
          parentContextGeneration: parentContextState.contextGeneration,
          parentMessages: request.parentMessages ?? [],
          parentThinkingBlocks: request.parentThinkingBlocks ?? [],
        });
        const guard = guardOutgoingPrefix({
          routingLevel: "subtask",
          subtaskContext: ctx,
          approvedInputIds: approvedIds,
          expectedSpec: request.subtaskSpec,
        });
        if (!guard.allowed) {
          throw new TypeError(guard.reason);
        }
        return { ctx, guard };
      }

      // Sub-task isolation MUST succeed up front; never fall back to parent context.
      let subtaskContext = null;
      let prefixGuard = null;
      if (routingLevel === "subtask") {
        const initialSub = buildValidatedSubtask(
          request.subtaskInitialModel ?? activeBefore.model,
          request.subtaskInitialProvider ?? activeBefore.provider
        );
        subtaskContext = initialSub.ctx;
        prefixGuard = initialSub.guard;
      }

      const contextSignals = getEconomicsContextSignals(parentContextState);
      const liveSignals = signalSummary.activeSignals;

      const engineInput = createEngineInput({
        taskId,
        turnIndex,
        routingLevel,
        touchedPaths,
        currentModel: activeBefore.model,
        currentEffort: activeBefore.effort,
        prefixTokens:
          routingLevel === "subtask"
            ? Number(request.subtaskSpecTokens ?? 0)
            : Number(request.prefixTokens ?? 0),
        msSinceLastCall:
          request.msSinceLastCall === null || request.msSinceLastCall === undefined
            ? 0
            : Number(request.msSinceLastCall),
        compactedSinceLastCall:
          routingLevel === "subtask" ? false : contextSignals.compactedSinceLastCall,
        liveSignals,
        subtaskSpecSummary: routingLevel === "subtask" ? subtaskContext.spec : undefined,
        untrustedTaskText: request.untrustedTaskText,
      });

      const {
        recommendation: engineRecommendation,
        engineErrored,
        engineErrorDetail,
      } = await invokeEngineSafely(engineInput);

      const proposedProvider =
        resolveProviderForModel(
          policy,
          pricingCatalog,
          engineRecommendation.recommendedModel
        ) ?? activeBefore.provider;

      // Pre-decision stay vs switch economics
      const economicsEstimate = estimateSwitchEconomics({
        catalog: pricingCatalog,
        input: {
          currentModel: activeBefore.model,
          candidateModel: engineRecommendation.recommendedModel,
          currentEffort: activeBefore.effort,
          candidateEffort: engineRecommendation.recommendedEffort,
          routingLevel,
          prefixTokens: Number(request.prefixTokens ?? 0),
          expectedNewInputTokens: Number(request.expectedNewInputTokens ?? 0),
          expectedOutputTokens: Number(request.expectedOutputTokens ?? 0),
          subtaskSpecTokens: Number(request.subtaskSpecTokens ?? 0),
          msSinceLastCall:
            request.msSinceLastCall === undefined ? null : request.msSinceLastCall,
          compactedSinceLastCall:
            routingLevel === "subtask" ? false : contextSignals.compactedSinceLastCall,
          hasPriorCallOnCurrentModel:
            routingLevel === "subtask" ? false : contextSignals.hasPriorCallOnCurrentModel,
          expectedRemainingCalls: Number(request.expectedRemainingCalls ?? 1),
        },
      });

      const candidateCostLeg =
        engineRecommendation.recommendedModel === activeBefore.model
          ? economicsEstimate.stayEstimate
          : economicsEstimate.switchEstimate;
      const candidateNextCallUsd =
        candidateCostLeg &&
        typeof candidateCostLeg.totalEstimatedUsd === "number" &&
        Number.isFinite(candidateCostLeg.totalEstimatedUsd) &&
        candidateCostLeg.totalEstimatedUsd >= 0
          ? candidateCostLeg.totalEstimatedUsd
          : null;
      const estimatedNextCallCostByModel = {
        ...(request.estimatedNextCallCostByModel ?? {}),
        // A completed estimate overrides policy pricing. If the estimator
        // lacks inputs, retain a configured policy scalar when one exists;
        // absent both sources, the policy enforcer treats cost as unknown.
        ...(candidateNextCallUsd === null
          ? {}
          : { [engineRecommendation.recommendedModel]: candidateNextCallUsd }),
      };

      const policyContext = {
        touchedPaths,
        currentModel: activeBefore.model,
        currentEffort: activeBefore.effort,
        cumulativeCostUsd,
        estimatedNextCallCostByModel,
        modelLatencyMs: request.modelLatencyMs,
        liveSignals,
        turnsSinceLastSwitch: signalSummary.turnsSinceLastSwitch,
        routingDisabled,
        pinnedModelId: pinnedSelection.model,
        pinnedEffort: pinnedSelection.effort,
        // Do not let a partial estimator result shadow a valid configured
        // policy cost with null. The unknown economics status still surfaces
        // as REQUIRE_MORE_INFO below; policy scalars can enforce the ceiling.
        economics:
          candidateNextCallUsd === null
            ? undefined
            : toPolicyEconomicsContext(economicsEstimate),
        untrustedTaskText: request.untrustedTaskText,
        routingLevel,
      };

      const decisionResult = evaluatePolicy({
        recommendation: engineRecommendation,
        engineName: engine.name,
        policy,
        context: policyContext,
      });

      // Bind sub-task metadata to authoritative policy-approved target
      if (routingLevel === "subtask") {
        const finalSub = buildValidatedSubtask(
          decisionResult.finalDecision.model ?? activeBefore.model,
          decisionResult.finalDecision.provider ?? activeBefore.provider
        );
        subtaskContext = finalSub.ctx;
        prefixGuard = finalSub.guard;
      }

      let betweenCallContext = null;
      if (routingLevel === "between_call") {
        const effectiveTargetModel = decisionResult.finalDecision.model ?? activeBefore.model;
        const effectiveTargetProvider =
          decisionResult.finalDecision.provider ?? activeBefore.provider;
        const effectiveTargetEffort = decisionResult.finalDecision.effort ?? activeBefore.effort;
        const targetProviderCfg = pricingCatalog.providers?.[effectiveTargetProvider];
        const blocks = Array.isArray(request.blocks) ? request.blocks : [];

        betweenCallContext = prepareBetweenCallContext({
          blocks,
          currentModel: activeBefore.model,
          currentProvider: activeBefore.provider,
          targetModel: effectiveTargetModel,
          targetProvider: effectiveTargetProvider,
          targetEffort: effectiveTargetEffort,
          sameModelEffortThinkingCompatible:
            request.sameModelEffortThinkingCompatible ??
            targetProviderCfg?.effortChangePreservesCache ??
            null,
          contextGeneration: parentContextState.contextGeneration,
        });

        const ordinaryOnly = blocks.filter(
          (b) => b && typeof b === "object" && b.kind !== "thinking" && ["text", "tool_call", "tool_result"].includes(b.kind)
        );
        if (betweenCallContext.ambiguousBlocks.length === 0) {
          prefixGuard = guardOutgoingPrefix({
            routingLevel: "between_call",
            originalOrdinaryBlocks: ordinaryOnly,
            outgoingOrdinaryBlocks: betweenCallContext.retainedOrdinaryBlocks,
            prefixRewritten: false,
            historyReconstructed: false,
          });
        } else {
          prefixGuard = Object.freeze({
            allowed: false,
            routingLevel: "between_call",
            prefixRewritten: false,
            violations: Object.freeze(["ambiguous_content_block_detected"]),
            reason: "Ambiguous content blocks rejected safely before switch.",
          });
        }
      }

      // Classify final offline routing action without ever weakening policy floors/vetoes
      let action = ROUTING_ACTIONS.STAY;
      let finalSelection = Object.freeze({
        provider: decisionResult.finalDecision.provider,
        model: decisionResult.finalDecision.model,
        effort: decisionResult.finalDecision.effort,
      });
      const missingInfoReasons = [];
      if (economicsEstimate.status !== "estimated") {
        missingInfoReasons.push(...economicsEstimate.missingFields);
      }
      if (betweenCallContext && !betweenCallContext.ok) {
        missingInfoReasons.push(betweenCallContext.reason);
      }
      if (prefixGuard && !prefixGuard.allowed) {
        missingInfoReasons.push(...prefixGuard.violations);
      }

      const policyRequestedModelChange =
        finalSelection.model !== null &&
        (finalSelection.model !== activeBefore.model ||
          finalSelection.provider !== activeBefore.provider);
      const policyRequestedEffortChange =
        finalSelection.effort !== null &&
        !policyRequestedModelChange &&
        finalSelection.effort !== activeBefore.effort;
      const engineProposedSwitch =
        engineRecommendation.recommendedModel !== activeBefore.model ||
        engineRecommendation.recommendedEffort !== activeBefore.effort;

      if (
        decisionResult.primaryRuleFired === "cost_estimate_unknown" &&
        economicsEstimate.status !== "estimated" &&
        !decisionResult.floorEnforced
      ) {
        action = ROUTING_ACTIONS.REQUIRE_MORE_INFO;
        finalSelection = Object.freeze({
          provider: activeBefore.provider,
          model: activeBefore.model,
          effort: activeBefore.effort,
        });
      } else if (
        decisionResult.primaryRuleFired === "cumulative_cost_unknown" &&
        !decisionResult.floorEnforced
      ) {
        action = ROUTING_ACTIONS.REQUIRE_MORE_INFO;
        finalSelection = Object.freeze({
          provider: activeBefore.provider,
          model: activeBefore.model,
          effort: activeBefore.effort,
        });
      } else if (!decisionResult.allowExecution) {
        action = ROUTING_ACTIONS.DENY_SWITCH;
      } else if (decisionResult.routingDisabled) {
        action = ROUTING_ACTIONS.ROUTING_DISABLED_PINNED;
      } else if (
        decisionResult.outcome === "rejected" &&
        !decisionResult.floorEnforced &&
        engineProposedSwitch
      ) {
        action = ROUTING_ACTIONS.DENY_SWITCH;
      } else if (
        !decisionResult.floorEnforced &&
        (betweenCallContext?.ok === false ||
          prefixGuard?.allowed === false ||
          (economicsEstimate.status !== "estimated" &&
            (policyRequestedModelChange ||
              policyRequestedEffortChange ||
              engineProposedSwitch)))
      ) {
        action = ROUTING_ACTIONS.REQUIRE_MORE_INFO;
        finalSelection = Object.freeze({
          provider: activeBefore.provider,
          model: activeBefore.model,
          effort: activeBefore.effort,
        });
      } else if (policyRequestedModelChange) {
        action = ROUTING_ACTIONS.SWITCH_MODEL;
      } else if (policyRequestedEffortChange) {
        action = ROUTING_ACTIONS.CHANGE_EFFORT;
      } else {
        action = ROUTING_ACTIONS.STAY;
      }

      // Update parent tracker ONLY for between-call non-held selections; never leak sub-task state into parent!
      if (routingLevel === "between_call") {
        if (action === ROUTING_ACTIONS.SWITCH_MODEL && finalSelection.model && finalSelection.provider) {
          contextTracker.recordModelSwitch({
            toModel: finalSelection.model,
            toProvider: finalSelection.provider,
            excludedThinkingBlocksCount: betweenCallContext?.excludedThinkingBlocks.length ?? 0,
            reason: decisionResult.primaryRuleFired,
          });
          activeEffort = finalSelection.effort ?? activeEffort;
          signalTracker.recordSwitchOccurred();
        } else if (action === ROUTING_ACTIONS.CHANGE_EFFORT && finalSelection.effort) {
          activeEffort = finalSelection.effort;
          signalTracker.advanceTurn();
        } else if (action === ROUTING_ACTIONS.ROUTING_DISABLED_PINNED && finalSelection.model) {
          if (finalSelection.model !== activeBefore.model && finalSelection.provider) {
            contextTracker.recordModelSwitch({
              toModel: finalSelection.model,
              toProvider: finalSelection.provider,
              excludedThinkingBlocksCount: betweenCallContext?.excludedThinkingBlocks.length ?? 0,
              reason: "manual_override_pinned",
            });
          }
          activeEffort = finalSelection.effort ?? activeEffort;
        } else {
          signalTracker.advanceTurn();
        }
      }

      decisionSeq += 1;
      const decisionId = generateDecisionId(runId, decisionSeq);

      const traceContextIntegrity =
        routingLevel === "subtask"
          ? {
              contextGeneration: parentContextState.contextGeneration,
              compactedSinceLastCall: false,
              prefixAssumptionValid: parentContextState.prefixAssumptionValid,
              thinkingBlocksExcludedCount: subtaskContext.parentThinkingExcludedCount,
              excludedThinkingBlocks: [],
              reconstructedThinkingBlocks: false,
              subtaskContextBoundary: subtaskContext.contextBoundary,
              prefixPurityAllowed: prefixGuard ? prefixGuard.allowed : true,
            }
          : {
              contextGeneration: parentContextState.contextGeneration,
              compactedSinceLastCall: contextSignals.compactedSinceLastCall,
              prefixAssumptionValid: parentContextState.prefixAssumptionValid,
              thinkingBlocksExcludedCount: betweenCallContext?.excludedThinkingBlocks.length ?? 0,
              excludedThinkingBlocks: betweenCallContext?.excludedThinkingBlocks ?? [],
              reconstructedThinkingBlocks: betweenCallContext?.reconstructedThinkingBlocks ?? false,
              subtaskContextBoundary: null,
              prefixPurityAllowed: prefixGuard ? prefixGuard.allowed : true,
            };

      // Sanitize engineInput for trace record (never embed raw untrustedTaskText, keep real nullable msSinceLastCall)
      const sanitizedTraceEngineInput = {
        ...engineInput,
        msSinceLastCall: request.msSinceLastCall === undefined ? null : request.msSinceLastCall,
      };

      const traceRecord = buildDecisionTraceRecord({
        runId,
        decisionId,
        decisionSeq,
        timestampUtc: request.timestampUtc ?? new Date().toISOString(),
        engineVersion,
        engineKind: engine.kind,
        engineInput: sanitizedTraceEngineInput,
        policyContext,
        decisionResult,
        activeProvider: activeBefore.provider,
        proposedProvider,
        economicsEstimate,
        contextIntegrity: traceContextIntegrity,
      });

      await traceWriter.appendDecision(traceRecord);

      lastAction = action;
      const actionReason = engineErrored
        ? `${action}: engine_error_fallback (${engineErrorDetail}); policy=${decisionResult.primaryRuleFired}`
        : action === ROUTING_ACTIONS.REQUIRE_MORE_INFO
          ? `${action}: missing or ambiguous metadata (${[...new Set(missingInfoReasons)].join(", ")})`
          : `${action}: ${decisionResult.primaryRuleFired}`;

      return Object.freeze({
        decisionId,
        decisionSeq,
        routingLevel,
        action,
        executed: false, // Offline routing decision only; never claims live model execution
        reason: actionReason,
        missingInfoReasons: Object.freeze([...new Set(missingInfoReasons)]),
        activeBefore,
        finalSelection,
        engineErrored,
        engineRecommendation,
        decisionResult,
        economicsEstimate,
        betweenCallContext,
        subtaskContext,
        prefixGuard,
        signalSummary,
        traceRecord,
      });
    },
  });
}
