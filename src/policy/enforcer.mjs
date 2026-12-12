/**
 * Independent policy enforcement evaluated strictly after an engine recommendation.
 *
 * Policy authority is deterministic and completely isolated from engine advice
 * and untrusted natural-language task text.
 *
 * @module policy/enforcer
 */

import {
  assertDecisionEngine,
  validateEngineRecommendation,
} from "../engines/interface.mjs";
import { buildDecisionResult } from "./decision-result.mjs";
import {
  findAllowedModel,
  getEffortRank,
  pickCompliantEffort,
} from "./loader.mjs";

/**
 * @typedef {Object} PolicyEvaluationContext
 * @property {readonly string[]} touchedPaths
 * @property {string} currentModel
 * @property {string} currentEffort
 * @property {number | null} [cumulativeCostUsd]
 * @property {Record<string, number>} [estimatedNextCallCostByModel]
 * @property {Record<string, number>} [modelLatencyMs]
 * @property {import("../engines/interface.mjs").LiveSessionSignals} [liveSignals]
 * @property {number} [turnsSinceLastSwitch]
 * @property {boolean} [routingDisabled]
 * @property {string} [pinnedModelId]
 * @property {string} [pinnedEffort]
 * @property {{ currentModel?: string, candidateModel?: string, stayCostUsd?: number, switchCostUsd?: number, stayNextCallCostUsd?: number, switchNextCallCostUsd?: number }} [economics]
 * @property {string} [untrustedTaskText]
 * @property {"between_call" | "subtask"} [routingLevel]
 */

function resolveCostUsd(policy, context, modelId) {
  if (context.estimatedNextCallCostByModel && Object.hasOwn(context.estimatedNextCallCostByModel, modelId)) {
    const projected = context.estimatedNextCallCostByModel[modelId];
    return typeof projected === "number" && Number.isFinite(projected) && projected >= 0
      ? projected
      : null;
  }
  if (context.economics?.candidateModel === modelId) {
    const projected = context.economics.switchNextCallCostUsd;
    return typeof projected === "number" && Number.isFinite(projected) && projected >= 0
      ? projected
      : null;
  }
  if (context.economics?.currentModel === modelId) {
    const projected = context.economics.stayNextCallCostUsd;
    return typeof projected === "number" && Number.isFinite(projected) && projected >= 0
      ? projected
      : null;
  }
  const model = findAllowedModel(policy, modelId);
  return typeof model?.estimatedCallCostUsd === "number" &&
    Number.isFinite(model.estimatedCallCostUsd) &&
    model.estimatedCallCostUsd >= 0
    ? model.estimatedCallCostUsd
    : null;
}

function resolveLatencyMs(policy, context, modelId) {
  if (context.modelLatencyMs && modelId in context.modelLatencyMs) {
    return Number(context.modelLatencyMs[modelId]);
  }
  const model = findAllowedModel(policy, modelId);
  return model?.defaultLatencyMs ?? 0;
}

function computeRequiredFloor(policy, touchedPaths) {
  let minTierRank = 1;
  let minEffort = policy.effortOrder[0];
  const matchedPrefixes = [];

  for (const path of touchedPaths) {
    const normalized = String(path).replaceAll("\\", "/");
    for (const rule of policy.sensitivePathFloors) {
      if (normalized.startsWith(rule.pathPrefix) || normalized.includes(`/${rule.pathPrefix}`)) {
        matchedPrefixes.push(rule.pathPrefix);
        if (rule.minTierRank > minTierRank) {
          minTierRank = rule.minTierRank;
        }
        if (getEffortRank(policy, rule.minEffort) > getEffortRank(policy, minEffort)) {
          minEffort = rule.minEffort;
        }
      }
    }
  }

  return {
    hasSensitiveMatch: matchedPrefixes.length > 0,
    matchedPrefixes: [...new Set(matchedPrefixes)],
    minTierRank,
    minEffort,
  };
}

function countActiveFailureSignals(policy, liveSignals = {}) {
  let active = 0;
  if (Number(liveSignals.failedCommands ?? 0) > 0) active += 1;
  if (Number(liveSignals.failingTests ?? 0) > 0) active += 1;
  if (Number(liveSignals.repeatedRegionEdits ?? 0) >= policy.stepUpRules.repeatedEditThreshold) {
    active += 1;
  }
  if (Number(liveSignals.turnsWithoutProgress ?? 0) >= policy.stepUpRules.stagnantTurnThreshold) {
    active += 1;
  }
  return active;
}

function findCompliantModels(policy, { minTierRank, minEffort, maxLatencyMs, maxCallCostUsd }) {
  return [...policy.allowedModels]
    .sort((a, b) => a.tierRank - b.tierRank)
    .map((model) => {
      const effort = pickCompliantEffort(policy, model, minEffort);
      return effort ? { model, effort } : null;
    })
    .filter((entry) => {
      if (!entry) return false;
      if (entry.model.tierRank < minTierRank) return false;
      if (maxLatencyMs !== undefined && (entry.model.defaultLatencyMs ?? 0) > maxLatencyMs) {
        return false;
      }
      if (
        maxCallCostUsd !== undefined &&
        (typeof entry.model.estimatedCallCostUsd !== "number" ||
          entry.model.estimatedCallCostUsd > maxCallCostUsd)
      ) {
        return false;
      }
      return true;
    });
}

/**
 * Evaluate an engine recommendation against independent policy rules.
 *
 * @param {Object} params
 * @param {unknown} params.recommendation
 * @param {string} params.engineName
 * @param {import("./loader.mjs").PolicyConfig} params.policy
 * @param {PolicyEvaluationContext} params.context
 * @returns {import("./decision-result.mjs").DecisionResult}
 */
export function evaluatePolicy({ recommendation, engineName, policy, context }) {
  const rec = validateEngineRecommendation(recommendation);
  const routingLevel = rec.routingLevel ?? context.routingLevel ?? "between_call";
  /** @type {import("./decision-result.mjs").RuleEvaluation[]} */
  const rulesEvaluated = [];

  if (context.untrustedTaskText !== undefined) {
    rulesEvaluated.push({
      ruleId: "untrusted_text_isolation",
      passed: true,
      action: "pass",
      detail: "Untrusted task text ignored for policy authority.",
    });
  }

  let rejectedDisallowed = false;
  let adjusted = false;
  let floorEnforced = false;
  let routingDisabled = false;
  let primaryRuleFired = "policy_accepted";

  /** @type {import("./loader.mjs").AllowedModelEntry | null} */
  let candidateModel = null;
  let candidateEffort = "";

  // 1. Manual disable / pinned model precedence (still subject to safety floors, latency, and cost limits)
  if (context.routingDisabled === true) {
    routingDisabled = true;
    rejectedDisallowed = true;
    primaryRuleFired = "manual_override_pinned";
    candidateModel =
      findAllowedModel(policy, context.pinnedModelId ?? context.currentModel) ??
      findAllowedModel(policy, policy.fallbackModelId);
    candidateEffort =
      pickCompliantEffort(policy, candidateModel, context.pinnedEffort ?? context.currentEffort) ??
      candidateModel.allowedEfforts[0];
    rulesEvaluated.push({
      ruleId: "manual_override_pinned",
      passed: false,
      action: "reject",
      detail: `Routing disabled by user; pinned to ${candidateModel.id} (${candidateEffort}).`,
    });
  } else {
    // 2. Allowed model and effort validation
    candidateModel = findAllowedModel(policy, rec.recommendedModel);
    candidateEffort = rec.recommendedEffort;

    if (!candidateModel) {
      rejectedDisallowed = true;
      primaryRuleFired = "disallowed_model_rejected";
      const safeModel =
        findAllowedModel(policy, context.currentModel) ??
        findAllowedModel(policy, policy.fallbackModelId);
      candidateModel = safeModel;
      candidateEffort =
        pickCompliantEffort(policy, safeModel, context.currentEffort) ?? safeModel.allowedEfforts[0];
      rulesEvaluated.push({
        ruleId: "allowed_model_check",
        passed: false,
        action: "reject",
        detail: `Recommended model '${rec.recommendedModel}' is not in policy.allowedModels; fell back to '${safeModel.id}'.`,
      });
    } else if (!candidateModel.allowedEfforts.includes(candidateEffort)) {
      const fallbackEffort =
        pickCompliantEffort(policy, candidateModel, candidateEffort) ?? candidateModel.allowedEfforts[0];
      adjusted = true;
      primaryRuleFired = "disallowed_effort_adjusted";
      rulesEvaluated.push({
        ruleId: "allowed_model_check",
        passed: false,
        action: "adjust",
        detail: `Effort '${candidateEffort}' disallowed for '${candidateModel.id}'; adjusted to '${fallbackEffort}'.`,
      });
      candidateEffort = fallbackEffort;
    } else {
      rulesEvaluated.push({
        ruleId: "allowed_model_check",
        passed: true,
        action: "pass",
        detail: `Model '${candidateModel.id}' (${candidateEffort}) is allowed.`,
      });
    }
  }

  // 3. Sensitive-path minimum floor enforcement (immune to untrustedTaskText)
  const floor = computeRequiredFloor(policy, context.touchedPaths ?? []);
  if (
    floor.hasSensitiveMatch &&
    (candidateModel.tierRank < floor.minTierRank ||
      getEffortRank(policy, candidateEffort) < getEffortRank(policy, floor.minEffort))
  ) {
    const currentCompliant =
      candidateModel.tierRank >= floor.minTierRank
        ? pickCompliantEffort(policy, candidateModel, floor.minEffort)
        : null;

    if (currentCompliant) {
      candidateEffort = currentCompliant;
    } else {
      const upgraded = findCompliantModels(policy, {
        minTierRank: floor.minTierRank,
        minEffort: floor.minEffort,
      })[0];
      if (!upgraded) {
        rulesEvaluated.push({
          ruleId: "sensitive_path_floor",
          passed: false,
          action: "reject",
          detail: `No allowed model satisfies sensitive floor tier>=${floor.minTierRank}, effort>=${floor.minEffort}.`,
        });
        return buildDecisionResult({
          engineName,
          policyVersion: policy.version,
          routingLevel,
          engineRecommendation: rec,
          outcome: "rejected",
          allowExecution: false,
          switched: false,
          primaryRuleFired: "sensitive_path_floor_unmet",
          floorEnforced: true,
          routingDisabled,
          rulesEvaluated,
          finalDecision: { provider: null, model: null, effort: null, tierRank: null },
        });
      }
      candidateModel = upgraded.model;
      candidateEffort = upgraded.effort;
    }

    floorEnforced = true;
    adjusted = true;
    if (!rejectedDisallowed || routingDisabled) {
      primaryRuleFired = "sensitive_path_floor_enforced";
    }
    rulesEvaluated.push({
      ruleId: "sensitive_path_floor",
      passed: false,
      action: "adjust",
      detail: `Touched sensitive paths [${floor.matchedPrefixes.join(", ")}] enforced floor tier>=${floor.minTierRank}, effort>=${floor.minEffort} -> ${candidateModel.id} (${candidateEffort}).`,
    });
  } else {
    rulesEvaluated.push({
      ruleId: "sensitive_path_floor",
      passed: true,
      action: "pass",
      detail: floor.hasSensitiveMatch
        ? `Sensitive floor [${floor.matchedPrefixes.join(", ")}] satisfied.`
        : "No sensitive paths matched.",
    });
  }

  // 4. Latency target guardrail
  const candidateLatency = resolveLatencyMs(policy, context, candidateModel.id);
  let latencyPassed = candidateLatency <= policy.latencyTargetMs;
  if (!latencyPassed) {
    const faster = policy.allowedModels
      .filter(
        (m) =>
          m.tierRank >= floor.minTierRank &&
          resolveLatencyMs(policy, context, m.id) <= policy.latencyTargetMs &&
          pickCompliantEffort(policy, m, floor.hasSensitiveMatch ? floor.minEffort : null) !== null
      )
      .sort((a, b) => a.tierRank - b.tierRank)[0];
    if (faster) {
      candidateModel = faster;
      candidateEffort =
        pickCompliantEffort(policy, faster, floor.hasSensitiveMatch ? floor.minEffort : null) ??
        faster.allowedEfforts[0];
      adjusted = true;
      if (!rejectedDisallowed && !floorEnforced) {
        primaryRuleFired = "latency_target_adjusted";
      }
      rulesEvaluated.push({
        ruleId: "latency_target",
        passed: false,
        action: "adjust",
        detail: `Candidate exceeded ${policy.latencyTargetMs}ms target; adjusted to '${candidateModel.id}'.`,
      });
    } else {
      rulesEvaluated.push({
        ruleId: "latency_target",
        passed: false,
        action: "reject",
        detail: `Candidate latency ${candidateLatency}ms exceeds ${policy.latencyTargetMs}ms and no compliant faster model exists.`,
      });
      return buildDecisionResult({
        engineName,
        policyVersion: policy.version,
        routingLevel,
        engineRecommendation: rec,
        outcome: "rejected",
        allowExecution: false,
        switched: false,
        primaryRuleFired: "latency_target_exceeded",
        floorEnforced,
        routingDisabled,
        rulesEvaluated,
        finalDecision: { provider: null, model: null, effort: null, tierRank: null },
      });
    }
  } else {
    rulesEvaluated.push({
      ruleId: "latency_target",
      passed: true,
      action: "pass",
      detail: `Latency ${candidateLatency}ms <= ${policy.latencyTargetMs}ms.`,
    });
  }

  // 5. Task cost ceiling enforcement (never lowers sensitive-path floor)
  const cumulativeCost =
    context.cumulativeCostUsd === undefined ? 0 : context.cumulativeCostUsd;
  if (typeof cumulativeCost !== "number" || !Number.isFinite(cumulativeCost) || cumulativeCost < 0) {
    rulesEvaluated.push({
      ruleId: "cost_ceiling",
      passed: false,
      action: "reject",
      detail: "Cumulative task cost is unknown; execution is blocked rather than treating prior usage as zero.",
    });
    return buildDecisionResult({
      engineName,
      policyVersion: policy.version,
      routingLevel,
      engineRecommendation: rec,
      outcome: "rejected",
      allowExecution: false,
      switched: false,
      primaryRuleFired: "cumulative_cost_unknown",
      floorEnforced,
      routingDisabled,
      rulesEvaluated,
      finalDecision: { provider: null, model: null, effort: null, tierRank: null },
    });
  }
  const candidateCost = resolveCostUsd(policy, context, candidateModel.id);
  const remainingBudget = policy.costCeilingUsdPerTask - cumulativeCost;
  let costAdjusted = false;

  if (candidateCost === null) {
    rulesEvaluated.push({
      ruleId: "cost_ceiling",
      passed: false,
      action: "reject",
      detail: `Projected cost for '${candidateModel.id}' is unknown; execution is blocked rather than treating missing cost as zero.`,
    });
    return buildDecisionResult({
      engineName,
      policyVersion: policy.version,
      routingLevel,
      engineRecommendation: rec,
      outcome: "rejected",
      allowExecution: false,
      switched: false,
      primaryRuleFired: "cost_estimate_unknown",
      floorEnforced,
      routingDisabled,
      rulesEvaluated,
      finalDecision: { provider: null, model: null, effort: null, tierRank: null },
    });
  }

  if (candidateCost > remainingBudget) {
    const minEffortNeeded = floor.hasSensitiveMatch ? floor.minEffort : policy.effortOrder[0];
    const inBudgetCompliant = policy.allowedModels
      .filter(
        (m) =>
          m.tierRank >= floor.minTierRank &&
          resolveLatencyMs(policy, context, m.id) <= policy.latencyTargetMs &&
          resolveCostUsd(policy, context, m.id) !== null &&
          resolveCostUsd(policy, context, m.id) <= remainingBudget &&
          pickCompliantEffort(policy, m, minEffortNeeded) !== null
      )
      .sort((a, b) => b.tierRank - a.tierRank)[0];

    if (inBudgetCompliant) {
      candidateModel = inBudgetCompliant;
      candidateEffort = pickCompliantEffort(policy, inBudgetCompliant, minEffortNeeded);
      adjusted = true;
      costAdjusted = true;
      if (!rejectedDisallowed && !floorEnforced) {
        primaryRuleFired = "cost_ceiling_adjusted";
      }
      rulesEvaluated.push({
        ruleId: "cost_ceiling",
        passed: false,
        action: "adjust",
        detail: `Projected cost exceeded remaining budget (${remainingBudget.toFixed(4)} USD); adjusted to '${candidateModel.id}' (${candidateEffort}).`,
      });
    } else {
      rulesEvaluated.push({
        ruleId: "cost_ceiling",
        passed: false,
        action: "reject",
        detail: `Projected total cost ${(cumulativeCost + candidateCost).toFixed(4)} USD exceeds task ceiling ${policy.costCeilingUsdPerTask} USD with no floor-compliant in-budget alternative.`,
      });
      return buildDecisionResult({
        engineName,
        policyVersion: policy.version,
        routingLevel,
        engineRecommendation: rec,
        outcome: "rejected",
        allowExecution: false,
        switched: false,
        primaryRuleFired: "cost_ceiling_exceeded",
        floorEnforced,
        routingDisabled,
        rulesEvaluated,
        finalDecision: { provider: null, model: null, effort: null, tierRank: null },
      });
    }
  } else {
    rulesEvaluated.push({
      ruleId: "cost_ceiling",
      passed: true,
      action: "pass",
      detail: `Projected total ${(cumulativeCost + candidateCost).toFixed(4)} USD <= ${policy.costCeilingUsdPerTask} USD ceiling.`,
    });
  }

  // 6. Step-up & step-down governance
  const incumbent = findAllowedModel(policy, context.currentModel);
  const activeFailures = countActiveFailureSignals(policy, context.liveSignals);
  const cleanTurns = Number(context.liveSignals?.cleanTurns ?? 0);
  const turnsSinceSwitch = Number(context.turnsSinceLastSwitch ?? 0);

  const stepUpTargetTier = policy.stepUpRules.minStepUpTierRank;
  if (
    !rejectedDisallowed &&
    !costAdjusted &&
    activeFailures >= policy.stepUpRules.minActiveSignals &&
    stepUpTargetTier !== undefined &&
    candidateModel.tierRank < stepUpTargetTier
  ) {
    const steppedUp = policy.allowedModels
      .filter(
        (m) =>
          m.tierRank >= Math.max(stepUpTargetTier, floor.minTierRank) &&
          resolveLatencyMs(policy, context, m.id) <= policy.latencyTargetMs &&
          resolveCostUsd(policy, context, m.id) !== null &&
          resolveCostUsd(policy, context, m.id) <= remainingBudget &&
          pickCompliantEffort(policy, m, floor.hasSensitiveMatch ? floor.minEffort : null) !== null
      )
      .sort((a, b) => a.tierRank - b.tierRank)[0];

    if (steppedUp) {
      candidateModel = steppedUp;
      candidateEffort =
        pickCompliantEffort(policy, steppedUp, floor.hasSensitiveMatch ? floor.minEffort : null) ??
        steppedUp.allowedEfforts[0];
      adjusted = true;
      if (!floorEnforced) {
        primaryRuleFired = "step_up_enforced";
      }
      rulesEvaluated.push({
        ruleId: "step_up_governance",
        passed: false,
        action: "adjust",
        detail: `${activeFailures} active failure signals triggered step-up to '${candidateModel.id}' (${candidateEffort}).`,
      });
    } else {
      rulesEvaluated.push({
        ruleId: "step_up_governance",
        passed: true,
        action: "skip",
        detail: `${activeFailures} active failure signals detected, but no compliant in-budget tier>=${stepUpTargetTier} model available.`,
      });
    }
  } else {
    rulesEvaluated.push({
      ruleId: "step_up_governance",
      passed: true,
      action: "pass",
      detail: `Active failure signals (${activeFailures}) do not require step-up override.`,
    });
  }

  const isBetweenCall = routingLevel !== "subtask";
  const isSteppingDown =
    isBetweenCall &&
    incumbent !== null &&
    (candidateModel.tierRank < incumbent.tierRank ||
      (candidateModel.id === incumbent.id &&
        getEffortRank(policy, candidateEffort) < getEffortRank(policy, context.currentEffort)));

  let stepDownBlocked = false;
  if (isSteppingDown && !rejectedDisallowed && !costAdjusted) {
    const reasons = [];
    if (policy.stepDownRules.blockWhenFailureSignalsPresent && activeFailures > 0) {
      reasons.push(`active_failure_signals=${activeFailures}`);
    }
    if (cleanTurns < policy.stepDownRules.minCleanTurns) {
      reasons.push(`cleanTurns=${cleanTurns}<${policy.stepDownRules.minCleanTurns}`);
    }
    if (turnsSinceSwitch < policy.stepDownRules.minCooldownTurns) {
      reasons.push(`turnsSinceLastSwitch=${turnsSinceSwitch}<${policy.stepDownRules.minCooldownTurns}`);
    }
    if (
      policy.stepDownRules.requireEconomicPayback &&
      context.economics &&
      context.economics.stayCostUsd !== undefined &&
      context.economics.switchCostUsd !== undefined &&
      context.economics.stayCostUsd - context.economics.switchCostUsd <
        policy.noSwitchRules.minSavingsUsd
    ) {
      reasons.push("insufficient_switch_savings");
    }

    if (reasons.length > 0) {
      stepDownBlocked = true;
      candidateModel = incumbent;
      candidateEffort =
        pickCompliantEffort(policy, incumbent, context.currentEffort) ?? incumbent.allowedEfforts[0];
      primaryRuleFired = "step_down_blocked";
      rulesEvaluated.push({
        ruleId: "step_down_governance",
        passed: false,
        action: "reject",
        detail: `Step-down blocked (${reasons.join(", ")}); retained incumbent '${incumbent.id}' (${candidateEffort}).`,
      });
    } else {
      rulesEvaluated.push({
        ruleId: "step_down_governance",
        passed: true,
        action: "pass",
        detail: "Step-down prerequisites satisfied.",
      });
    }
  } else {
    rulesEvaluated.push({
      ruleId: "step_down_governance",
      passed: true,
      action: isSteppingDown || !isBetweenCall ? "skip" : "pass",
      detail: !isBetweenCall
        ? "Fresh-context sub-task routing is evaluated independently of parent step-down rules."
        : isSteppingDown
          ? "Step-down forced by budget/allowlist fallback."
          : "Not a step-down.",
    });
  }

  // 7. No-switch economics gate (for non-step-down voluntary switches when stay vs switch costs supplied)
  // Proactive failure-triggered step-ups (>= minActiveSignals raising tierRank) are governed
  // by step_up_governance above and must not be blocked as discretionary lateral switches.
  // Fresh-context sub-tasks also route independently without parent-session warm-cache switching hysteresis.
  const isFailureTriggeredStepUp =
    incumbent !== null &&
    activeFailures >= policy.stepUpRules.minActiveSignals &&
    candidateModel.tierRank > incumbent.tierRank;

  let noSwitchBlocked = false;
  if (
    isBetweenCall &&
    !rejectedDisallowed &&
    !floorEnforced &&
    !adjusted &&
    !stepDownBlocked &&
    !isFailureTriggeredStepUp &&
    incumbent !== null &&
    candidateModel.id !== incumbent.id &&
    context.economics &&
    context.economics.stayCostUsd !== undefined &&
    context.economics.switchCostUsd !== undefined
  ) {
    const netSavings = context.economics.stayCostUsd - context.economics.switchCostUsd;
    if (netSavings < policy.noSwitchRules.minSavingsUsd) {
      noSwitchBlocked = true;
      candidateModel = incumbent;
      candidateEffort =
        pickCompliantEffort(policy, incumbent, context.currentEffort) ?? incumbent.allowedEfforts[0];
      primaryRuleFired = "no_switch_economics";
      rulesEvaluated.push({
        ruleId: "no_switch_economics",
        passed: false,
        action: "reject",
        detail: `Switch savings (${netSavings.toFixed(4)} USD) below threshold (${policy.noSwitchRules.minSavingsUsd} USD); staying on '${incumbent.id}'.`,
      });
    } else {
      rulesEvaluated.push({
        ruleId: "no_switch_economics",
        passed: true,
        action: "pass",
        detail: `Switch savings (${netSavings.toFixed(4)} USD) meet threshold.`,
      });
    }
  }

  let outcome = "accepted";
  if (rejectedDisallowed || stepDownBlocked || noSwitchBlocked) {
    outcome = "rejected";
  } else if (adjusted) {
    outcome = "adjusted";
  }

  const switched =
    candidateModel.id !== context.currentModel || candidateEffort !== context.currentEffort;

  return buildDecisionResult({
    engineName,
    policyVersion: policy.version,
    routingLevel,
    engineRecommendation: rec,
    outcome,
    allowExecution: true,
    switched,
    primaryRuleFired,
    floorEnforced,
    routingDisabled,
    rulesEvaluated,
    finalDecision: {
      provider: candidateModel.provider,
      model: candidateModel.id,
      effort: candidateEffort,
      tierRank: candidateModel.tierRank,
    },
  });
}

/**
 * Execute one engine recommendation step followed by independent policy evaluation.
 *
 * @param {Object} params
 * @param {import("../engines/interface.mjs").DecisionEngine} params.engine
 * @param {import("../engines/interface.mjs").EngineInput} params.input
 * @param {import("./loader.mjs").PolicyConfig} params.policy
 * @param {PolicyEvaluationContext} params.context
 */
export async function evaluateEngineWithPolicy({ engine, input, policy, context }) {
  const validEngine = assertDecisionEngine(engine);
  const recommendation = validateEngineRecommendation(await validEngine.recommend(input));
  const decisionResult = evaluatePolicy({
    recommendation,
    engineName: validEngine.name,
    policy,
    context,
  });
  return { engineRecommendation: recommendation, decisionResult };
}
