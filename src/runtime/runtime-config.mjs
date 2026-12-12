import { readFile, stat } from "node:fs/promises";
import { existsSync as fsExistsSync } from "node:fs";
import { isAbsolute, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { validatePricingCatalog } from "../economics/estimator.mjs";
import { validatePolicyConfig } from "../policy/loader.mjs";

const moduleDir = dirname(fileURLToPath(import.meta.url));
export const REPOSITORY_ROOT = resolve(moduleDir, "..", "..");

export async function readJsonFileIfExists(filePath, label) {
  if (!filePath) return null;
  const absolutePath = isAbsolute(filePath) ? filePath : resolve(REPOSITORY_ROOT, filePath);
  try {
    const text = await readFile(absolutePath, "utf8");
    try {
      return JSON.parse(text);
    } catch (error) {
      throw new Error(`${label} contains invalid JSON: ${absolutePath}: ${error.message}`);
    }
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(`${label} file not found: ${absolutePath}`);
    }
    throw error;
  }
}

export function existsSyncPath(filePath) {
  return fsExistsSync(filePath);
}

export const existsSync = existsSyncPath;

export function deriveEngineFromPolicy({
  engineKind,
  policy,
  decisionCaller,
  engineName,
  fallbackModel,
  fallbackEffort,
}) {
  if (engineKind === "model_backed") {
    if (typeof decisionCaller !== "function") {
      throw new TypeError("engineKind='model_backed' requires an injected decisionCaller function.");
    }
  }
  const sorted = [...policy.allowedModels].sort((a, b) => a.tierRank - b.tierRank);
  return Object.freeze({
    kind: engineKind === "model_backed" ? "model_backed" : "deterministic",
    name: engineName ?? `routed-harness-${engineKind === "model_backed" ? "model-backed" : "deterministic"}`,
    decisionCaller: engineKind === "model_backed" ? decisionCaller : undefined,
    fastModel: sorted[0]?.id ?? fallbackModel,
    balancedModel: sorted.length >= 3 ? sorted[Math.floor(sorted.length / 2)].id : sorted.at(-1)?.id ?? fallbackModel,
    strongModel: sorted.at(-1)?.id ?? fallbackModel,
    lowEffort: policy.effortOrder[0],
    mediumEffort: policy.effortOrder[Math.floor(policy.effortOrder.length / 2)] ?? fallbackEffort ?? policy.effortOrder[0],
    highEffort: policy.effortOrder.at(-1),
    repeatedEditThreshold: policy.stepUpRules.repeatedEditThreshold,
    stagnantTurnThreshold: policy.stepUpRules.stagnantTurnThreshold,
    escalationSignalThreshold: policy.stepUpRules.minActiveSignals,
    stepDownCleanTurnsThreshold: policy.stepDownRules.minCleanTurns,
  });
}

export function resolveSelectionFromPolicy(policy, rawSel, fallbackModelId) {
  const modelId = rawSel?.model ?? fallbackModelId;
  const allowed = policy.allowedModels.find((model) => model.id === modelId);
  if (!allowed) throw new TypeError(`Selection model '${String(modelId)}' is not in policy.allowedModels.`);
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

export async function loadRuntimeConfig(options = {}, env = process.env) {
  const runtimeConfigPath =
    options.runtimeConfigPath ??
    env.TRP2_RUNTIME_CONFIG_PATH ??
    resolve(REPOSITORY_ROOT, "routed-harness-config.json");

  let fileCfg = {};
  if (fsExistsSync(runtimeConfigPath) || fsExistsSync(resolve(REPOSITORY_ROOT, runtimeConfigPath))) {
    fileCfg = await readJsonFileIfExists(
      runtimeConfigPath,
      "TRP2_RUNTIME_CONFIG_PATH"
    ) ?? {};
  } else if (options.requireConfig !== false) {
    return Object.freeze({
      configured: false,
      reason: `Runtime configuration file not found: ${isAbsolute(runtimeConfigPath) ? runtimeConfigPath : resolve(REPOSITORY_ROOT, runtimeConfigPath)}`,
      policy: null,
      pricingCatalog: null,
    });
  }

  const merged = { ...fileCfg, ...options };
  const policyPath =
    merged.policyPath ??
    env.TRP2_POLICY_PATH ??
    merged.policy_path ??
    null;
  const pricingPath =
    merged.pricingPath ??
    env.TRP2_PRICING_PATH ??
    merged.pricing_path ??
    null;

  let policyRaw = merged.policy ?? null;
  let pricingRaw = merged.pricingCatalog ?? merged.pricing ?? null;

  if (!policyRaw && policyPath) {
    policyRaw = await readJsonFileIfExists(policyPath, "TRP2_POLICY_PATH");
  } else if (!policyRaw && fileCfg.policyPath) {
    policyRaw = await readJsonFileIfExists(fileCfg.policyPath, "TRP2_POLICY_PATH");
  }
  if (!pricingRaw && pricingPath) {
    pricingRaw = await readJsonFileIfExists(pricingPath, "TRP2_PRICING_PATH");
  } else if (!pricingRaw && fileCfg.pricingPath) {
    pricingRaw = await readJsonFileIfExists(fileCfg.pricingPath, "TRP2_PRICING_PATH");
  }

  if (!policyRaw || !pricingRaw) {
    return Object.freeze({
      configured: false,
      reason: "Policy and pricingCatalog are not configured; provide inline options or TRP2_POLICY_PATH / TRP2_PRICING_PATH.",
      policy: null,
      pricingCatalog: null,
    });
  }

  const policy = validatePolicyConfig(policyRaw);
  const pricingCatalog = validatePricingCatalog(pricingRaw);
  return Object.freeze({
    configured: true,
    policy,
    pricingCatalog,
    engineKind: merged.engineKind ?? env.TRP2_ENGINE_KIND ?? "deterministic",
    runtimeConfigPath,
    tracesDir: merged.tracesDir ?? env.TRP2_TRACE_DIR ?? "traces",
    receiptsDir: merged.receiptsDir ?? env.TRP2_RECEIPT_DIR ?? "receipts",
  });
}
