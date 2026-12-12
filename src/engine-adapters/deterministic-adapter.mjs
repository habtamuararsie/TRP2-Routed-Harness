/**
 * Deterministic runtime adapter for CLI.
 * Wraps the DeterministicRuntime for CLI usage.
 */

import { DeterministicRuntime } from "../runtime/adapter.mjs";

/**
 * Execute a deterministic task from CLI parameters.
 *
 * @param {Object} params
 * @param {string} params.prompt - The task prompt
 * @param {Object} [params.selection] - Policy-approved {provider, model, effort}
 * @param {Object} [params.options] - Optional nested runtime options
 * @param {string} [params.options.runId] - Nested run identifier
 * @param {string} [params.options.taskId] - Nested task identifier
 * @param {string} [params.runId] - Run identifier
 * @param {string} [params.taskId] - Task identifier
 * @returns {Promise<Object>} Execution result
 */
export async function runDeterministicTask({ prompt, selection, runId, taskId, options = {} }) {
  const resolvedRunId = runId ?? options?.runId;
  const resolvedTaskId = taskId ?? options?.taskId;
  const runtime = new DeterministicRuntime({
    runId: resolvedRunId || `det-task-${Date.now()}`,
    taskId: resolvedTaskId || "det-task",
  });

  const result = await runtime.executeTask({
    selection,
    prompt,
    options: { runId: runtime._runId, taskId: runtime._taskId },
  });

  return {
    ...result,
    command: "deterministic-task",
    runtime: "deterministic-local",
  };
}