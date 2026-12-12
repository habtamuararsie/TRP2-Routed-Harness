/**
 * Run A/B/Best evaluation command.
 * Executes the identical frozen task IDs under A, B, and Best configurations.
 */

import { runABBestEvaluation } from "../../evaluation/runner.mjs";
import { checkRuntimeReady } from "./readiness.mjs";

/**
 * Execute A/B/Best evaluation from the CLI.
 *
 * @param {Object} params
 * @param {Object} params.manifest - Evaluation manifest with task IDs
 * @param {Object} params.configs - Configuration objects for A, B, Best
 * @param {string} [params.outputDir] - Output directory
 * @param {string} [params.dataset] - Dataset version
 * @returns {Promise<Object>} Evaluation results with exit code
 */
export async function runABBestCommand({
  manifest,
  reservedTaskIds,
  configs,
  outputDir,
  dataset,
}) {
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
    const result = await runABBestEvaluation({
      manifest,
      reservedTaskIds,
      dataset,
      configs,
      outputDir,
      repositoryRoot: process.cwd(),
    });

    // Output summary
    console.log("=== A/B/Best Evaluation Complete ===");
    console.log(`Status: ${result.status}`);
    console.log(`Run ID: ${result.report.runId}`);
    console.log(`Tasks: ${result.report.taskIds.length}`);

    const aggregate = result.report.aggregate;
    for (const configName of ["A", "B", "Best"]) {
      const row = aggregate[configName];
      if (row) {
        console.log(`\n${configName}: ${row.successCount}/${row.tasks} (${row.successRate ? (row.successRate * 100).toFixed(1) + "%" : "N/A"} successes)`);
        if (row.meanReward !== null) {
          console.log(`  Mean reward: $${row.meanReward.toFixed(4)}`);
        }
        if (row.totalProviderReportedCostUsd !== null) {
          console.log(`  Provider-reported cost: $${row.totalProviderReportedCostUsd.toFixed(4)}`);
        }
      }
    }

    // Check if all runs completed successfully
    const allSuccess = result.report.runs.every((row) => row.exitCode === 0 && row.metrics.taskSuccess !== null);
    if (allSuccess) {
      console.log("\nStatus: RESULTS_COLLECTED");
    } else {
      console.log("\nStatus: INCOMPLETE_RESULTS");
    }

    process.exitCode = 0;
    return { status: "success", result };
  } catch (error) {
    console.error(`Evaluation failed: ${error.message}`);
    process.exitCode = 1;
    return { status: "error", error: error.message };
  }
}