/**
 * Replay evaluation command.
 * Replays a trace file with a given policy to produce a new replay result.
 */

import { replayEvaluation } from "./replay.mjs";
import { checkRuntimeReady } from "./readiness.mjs";

/**
 * Replay an existing evaluation from the CLI.
 *
 * @param {Object} params
 * @param {string} params.tracePath - Path to the JSONL trace file
 * @param {string} params.policyPath - Path to policy JSON
 * @param {string} [params.outputPath] - Output path for replay result
 * @returns {Promise<Object>} Replay result with exit code
 */
export async function runReplayCommand({ tracePath, policyPath, outputPath }) {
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
    const result = await replayEvaluation({ tracePath, policyPath, outputPath });

    // Output summary
    console.log("=== Replay Result ===");
    console.log(`Status: ${result.status}`);
    if (result.summary) {
      console.log(`Summary: ${JSON.stringify(result.summary, null, 2)}`);
    }
    if (result.output) {
      console.log(`Output written to: ${result.output}`);
    }

    process.exitCode = 0;
    return { status: "success", result };
  } catch (error) {
    console.error(`Replay failed: ${error.message}`);
    process.exitCode = 1;
    return { status: "error", error: error.message };
  }
}