import { checkRuntimeReady } from "./readiness.mjs";

export async function runStatusCommand({ runId } = {}) {
  const readiness = await checkRuntimeReady();
  if (readiness.status === "NOT_READY") {
    process.exitCode = 1;
    return Object.freeze({
      executionStatus: "not-ready",
      reason: readiness.reason,
      details: readiness.details,
    });
  }

  try {
    let status;
    if (process.env.TRP2_ENGINE_KIND === "model_backed") {
      const adapter = await import("../engine-adapters/model-backed-adapter.mjs");
      status = await adapter.runModelBackedTask({
        prompt: "",
        selection: undefined,
        runId,
        taskId: runId,
      });
    } else {
      const adapter = await import("../engine-adapters/deterministic-adapter.mjs");
      status = await adapter.runDeterministicTask({
        prompt: "",
        selection: undefined,
        runId,
        taskId: runId,
      });
    }

    process.exitCode = 0;
    return Object.freeze({
      executionStatus: "success",
      status: Object.freeze(status),
    });
  } catch (error) {
    process.exitCode = 1;
    return Object.freeze({
      executionStatus: "error",
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
