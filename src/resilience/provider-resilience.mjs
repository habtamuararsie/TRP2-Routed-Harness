import { exponentialBackoffJitter, ProviderCooldownManager } from "./backoff.mjs";
import { checkModelEligibility, findCompliantModels } from "./model-eligibility.mjs";
import { classifyProviderError } from "./error-classification.mjs";

export { exponentialBackoffJitter, ProviderCooldownManager, checkModelEligibility, findCompliantModels, classifyProviderError };

export function selectAlternateModel({
  policy,
  catalog,
  excludedProvider,
  excludedModel,
  minTierRank = 1,
  minEffort,
  maxCallCostUsd,
} = {}) {
  if (!policy) throw new TypeError("A validated policy is required.");
  const candidates = findCompliantModels(policy, {
    minTierRank,
    minEffort,
    maxCallCostUsd,
    catalog,
  }).filter(({ model }) =>
    model.id !== excludedModel &&
    model.provider !== excludedProvider
  );
  return candidates.length ? candidates[0] : null;
}
