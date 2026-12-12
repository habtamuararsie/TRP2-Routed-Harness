import { mkdir, stat } from "node:fs/promises";
import { loadRuntimeConfig } from "../runtime/runtime-config.mjs";

export async function checkRuntimeReady(options = {}) {
  const env = options.env ?? process.env;
  const missing = [];
  const limitations = [];

  const nodeMajor = Number(process.versions.node.split(".")[0]);
  if (!Number.isInteger(nodeMajor) || nodeMajor < 18) {
    missing.push(`Node.js v18+ required (found v${process.version})`);
  }

  try {
    await import("@earendil-works/pi-coding-agent");
  } catch {
    limitations.push("Pi SDK not available for model-backed execution.");
  }

  if (!env.HARBOR_CLI && !env.HARBOR_PATH) {
    limitations.push("Harbor CLI environment path not configured.");
  }

  let cfg;
  try {
    cfg = await loadRuntimeConfig({
      runtimeConfigPath: options.runtimeConfigPath ?? env.TRP2_RUNTIME_CONFIG_PATH,
      policyPath: options.policyPath ?? env.TRP2_POLICY_PATH,
      pricingPath: options.pricingPath ?? env.TRP2_PRICING_PATH,
    }, env);
  } catch (error) {
    return Object.freeze({
      status: "NOT_READY",
      reason: error.message,
      details: Object.freeze([error.message]),
    });
  }
  if (!cfg.configured) {
    return Object.freeze({
      status: "NOT_READY",
      reason: cfg.reason,
      details: Object.freeze([cfg.reason]),
    });
  }

  for (const dir of [cfg.tracesDir, cfg.receiptsDir]) {
    try {
      await mkdir(dir, { recursive: true });
      await stat(dir);
    } catch (error) {
      limitations.push(`Cannot create output directory '${dir}': ${error.message}`);
    }
  }

  if (missing.length) {
    return Object.freeze({
      status: "NOT_READY",
      reason: "Critical runtime prerequisites are missing.",
      details: Object.freeze([...missing, ...limitations]),
    });
  }
  if (limitations.length) {
    return Object.freeze({
      status: "READY_WITH_LIMITATIONS",
      reason: "Configuration is valid; external runtime limitations remain.",
      details: Object.freeze(limitations),
    });
  }
  return Object.freeze({
    status: "READY",
    reason: "Runtime configuration and critical Node prerequisites are valid.",
    details: Object.freeze([]),
  });
}
