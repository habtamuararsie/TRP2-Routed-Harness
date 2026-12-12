/**
 * Inspect run command.
 * Inspects traces and results from a run directory.
 */

import { inspectRun } from "./inspect.mjs";
import { checkRuntimeReady } from "./readiness.mjs";

/**
 * Inspect a run directory from the CLI.
 *
 * @param {Object} params
 * @param {string} params.runDir - Run directory path
 * @returns {Promise<Object>} Inspection result with exit code
 */
export async function runInspectCommand({ runDir }) {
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
    const result = inspectRun({ runDir });

    // Output inspection
    console.log("=== Run Inspection ===");
    console.log(`Run Directory: ${result.runDir}`);
    console.log(`Trace Events: ${result.eventCount}`);
    console.log(`Trace File: ${result.traceFile}`);

    if (result.traceEvents && result.traceEvents.length > 0) {
      console.log("\nFirst few trace events:");
      const eventsToShow = result.traceEvents.slice(0, 3);
      for (const event of eventsToShow) {
        console.log(`  - ${event.eventType}: ${event.decisionId || event.usageEventId || "N/A"}`);
      }
      if (result.traceEvents.length > 3) {
        console.log(`  ... and ${result.traceEvents.length - 3} more events`);
      }
    }

    process.exitCode = 0;
    return { status: "success", result };
  } catch (error) {
    console.error(`Inspection failed: ${error.message}`);
    process.exitCode = 1;
    return { status: "error", error: error.message };
  }
}