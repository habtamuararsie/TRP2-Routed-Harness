/**
 * Model-backed runtime adapter for CLI.
 * Wraps the ModelBackedRuntime for CLI usage.
 */

import { ModelBackedRuntime } from "../runtime/adapter.mjs";

/**
 * Execute a model-backed task from CLI parameters.
 *
 * @param {Object} params
 * @param {string} params.prompt - The task prompt
 * @param {Object} [params.selection] - Policy-approved {provider, model, effort}
 * @param {string} [params.runId] - Run identifier
 * @param {string} [params.taskId] - Task identifier
 * @returns {Promise<Object>} Execution result
 */
export async function runModelBackedTask({
  prompt,
  selection,
  runId,
  taskId,
  options = {},
}) {
  const effectiveRunId = runId || options.runId;
  const effectiveTaskId = taskId || options.taskId;
  const runtime = new ModelBackedRuntime({
    runId: effectiveRunId || `mb-task-${Date.now()}`,
    taskId: effectiveTaskId || "mb-task",
  });

  const result = await runtime.executeTask({
    selection,
    prompt,
    options: { runId: runtime._runId, taskId: runtime._taskId },
  });

  return {
    ...result,
    command: "model-backed-task",
    runtime: runtime._sdkAvailable ? "pi-sdk" : "deterministic-local-fallback",
  };
}