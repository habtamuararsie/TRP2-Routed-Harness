/**
 * Run the model-backed CLI adapter. Without an injected caller it uses the
 * deterministic offline simulation.
 */

import { runModelBackedTask } from "../engine-adapters/model-backed-adapter.mjs";
import { checkRuntimeReady } from "./readiness.mjs";

/**
 * Execute a model-backed task from the CLI.
 *
 * @param {Object} params
 * @param {string} params.prompt - The task prompt
 * @param {Object} [params.selection] - Policy-approved {provider, model, effort}
 * @param {string} [params.runId] - Run identifier
 * @param {string} [params.taskId] - Task identifier
 * @returns {Promise<Object>} Execution result with exit code
 */
export async function runModelBackedCommand({ prompt, selection, runId, taskId }) {
  // Check runtime readiness first
  const readiness = await checkRuntimeReady();
  if (readiness.status === "NOT_READY") {
    console.error(`Routed Harness NOT READY: ${readiness.reason}`);
    process.exitCode = 1;
    return { status: "not-ready", reason: readiness.reason, details: readiness.details };
  }

  if (readiness.status === "READY_WITH_LIMITATIONS") {
    console.warn(`Routed Harness READY WITH LIMITATIONS: ${readiness.reason}`);
    console.warn("Details:", readiness.details.join(", "));
  }

  try {
    const result = await runModelBackedTask({ prompt, selection, options: { runId, taskId } });

    // Output result
    console.log("=== Model-Backed Task Result ===");
    console.log(`Status: ${result.status}`);
    console.log(`Provider: ${result.provider}`);
    console.log(`Model: ${result.model}`);
    console.log(`Thinking Level: ${result.thinkingLevel}`);
    if (result.text) {
      console.log(`Response: ${result.text.substring(0, Math.min(200, result.text.length))}${result.text.length > 200 ? "..." : ""}`);
    }
    if (result.usage) {
      console.log(`Usage: ${JSON.stringify(result.usage, null, 2)}`);
    }
    if (result.economics) {
      console.log(`Economics: ${JSON.stringify(result.economics, null, 2)}`);
    }
    if (result._simulated !== undefined) {
      console.log(`Runtime: ${result._simulated ? "Deterministic (simulated)" : "Pi SDK (real provider)"}`);
    }

    process.exitCode = 0;
    return { status: "success", result };
  } catch (error) {
    console.error(`Task execution failed: ${error.message}`);
    process.exitCode = 1;
    return { status: "error", error: error.message };
  }
}