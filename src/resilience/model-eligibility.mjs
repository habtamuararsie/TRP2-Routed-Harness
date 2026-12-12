import { findAllowedModel, getEffortRank, pickCompliantEffort } from "../policy/loader.mjs";

export function checkModelEligibility({
  policy,
  catalog,
  modelId,
  minTierRank = 1,
  minEffort,
  maxCallCostUsd,
  remainingBudget,
  cumulativeCostUsd,
}) {
  const allowed = findAllowedModel(policy, modelId);
  if (!allowed) {
    return { eligible: false, model: null, reason: `Model '${modelId}' is not in policy.allowedModels.`, effort: null };
  }
  if (allowed.tierRank < minTierRank) {
    return { eligible: false, model: allowed, reason: `Model '${modelId}' tierRank ${allowed.tierRank} < required minimum ${minTierRank}.`, effort: null };
  }
  let effort = minEffort
    ? pickCompliantEffort(policy, allowed, minEffort) ?? allowed.allowedEfforts[0]
    : allowed.allowedEfforts[0];
  if (catalog?.models?.[modelId]) {
    const pricing = catalog.models[modelId];
    if (pricing.inputPerMillionUsd == null) return { eligible: false, model: allowed, reason: `Model '${modelId}' input pricing is unknown.`, effort };
    if (pricing.outputPerMillionUsd == null) return { eligible: false, model: allowed, reason: `Model '${modelId}' output pricing is unknown.`, effort };
  }
  if (remainingBudget != null) {
    const projected = (cumulativeCostUsd ?? 0) + (catalog?.models?.[modelId]?.estimatedCallCostUsd ?? 0);
    if (projected > remainingBudget) return { eligible: false, model: allowed, reason: `Model '${modelId}' projected cost exceeds remaining budget.`, effort };
  }
  if (maxCallCostUsd != null) {
    const callCost = catalog?.models?.[modelId]?.estimatedCallCostUsd;
    if (typeof callCost === "number" && callCost > maxCallCostUsd) return { eligible: false, model: allowed, reason: `Model '${modelId}' call cost exceeds limit.`, effort };
  }
  return { eligible: true, model: allowed, reason: null, effort };
}

export function findCompliantModels(policy, { minTierRank = 1, minEffort, maxCallCostUsd, catalog = null } = {}) {
  if (!policy?.allowedModels) throw new TypeError("A validated policy is required.");
  const ordered = [...policy.allowedModels].sort((a, b) => b.tierRank - a.tierRank);
  return ordered.filter((model) => {
    if (model.tierRank < minTierRank) return false;
    if (minEffort && !pickCompliantEffort(policy, model, minEffort)) return false;
    if (catalog?.models?.[model.id]?.estimatedCallCostUsd != null && maxCallCostUsd != null) {
      return catalog.models[model.id].estimatedCallCostUsd <= maxCallCostUsd;
    }
    return true;
  }).map((model) => ({
    model,
    effort: minEffort ? pickCompliantEffort(policy, model, minEffort) ?? model.allowedEfforts[0] : model.allowedEfforts[0],
  }));
}

export function enforceBudgetBeforeDispatch({ cumulativeCostUsd, nextCallCostUsd, ceilingUsd }) {
  if (![cumulativeCostUsd, nextCallCostUsd, ceilingUsd].every((v) => typeof v === "number" && Number.isFinite(v) && v >= 0)) {
    return { allowed: false, reason: "Budget or projected cost is unknown." };
  }
  return cumulativeCostUsd + nextCallCostUsd <= ceilingUsd
    ? { allowed: true, reason: null }
    : { allowed: false, reason: "Projected task cost exceeds the policy ceiling." };
}

export function enforceLatencyLimit({ latencyMs, targetMs }) {
  if (![latencyMs, targetMs].every((v) => typeof v === "number" && Number.isFinite(v) && v >= 0)) {
    return { allowed: false, reason: "Latency or target is unknown." };
  }
  return latencyMs <= targetMs
    ? { allowed: true, reason: null }
    : { allowed: false, reason: "Projected latency exceeds the policy target." };
}

export function isModelEligible(params) {
  return checkModelEligibility(params).eligible;
}
