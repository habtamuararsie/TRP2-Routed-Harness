/**
 * Route explanation command.
 * Formats a plain-language /route explanation from routing decisions.
 */

import { formatRouteExplanation } from "../commands/route-command.mjs";
import { checkRuntimeReady } from "./readiness.mjs";

/**
 * Format a route explanation from the CLI.
 *
 * @param {Object} params
 * @param {Object} [params.decision] - Routing decision record
 * @param {Object} [params.actualUsage] - Actual usage record
 * @returns {Promise<Object>} Formatted route explanation with exit code
 */
export async function runRouteCommand({ decision, actualUsage }) {
  // Check runtime readiness first
  const readiness = checkRuntimeReady();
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
    const result = formatRouteExplanation({ decision, actualUsage });

    // Output explanation
    console.log("=== Route Explanation ===");
    console.log(`Available: ${result.available}`);
    console.log(`Executed: ${result.executed}`);
    console.log(`Action: ${result.action}`);
    console.log(`Routing Level: ${result.routingLevel}`);
    console.log(`Primary Rule: ${result.primaryRuleFired}`);
    console.log(`Economics Status: ${result.economicsStatus}`);
    console.log("");
    console.log("Summary:");
    console.log(result.summaryText);

    if (result.details) {
      console.log("\nDetails:");
      for (const line of result.lines) {
        console.log(`  ${line}`);
      }
    }

    if (result.details) {
      console.log("\nExtra Details:");
      for (const [key, value] of Object.entries(result.details)) {
        console.log(`  ${key}: ${JSON.stringify(value)}`);
      }
    }

    process.exitCode = 0;
    return { status: "success", result };
  } catch (error) {
    console.error(`Route explanation failed: ${error.message}`);
    process.exitCode = 1;
    return { status: "error", error: error.message };
  }
}