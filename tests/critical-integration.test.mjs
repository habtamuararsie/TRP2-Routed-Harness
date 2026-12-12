import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

test("1. public runtime adapter imports and exposes concrete classes", async () => {
  const adapter = await import("../src/runtime/adapter.mjs");
  for (const name of [
    "dispatchPiSubtask",
    "RuntimeAdapter",
    "DeterministicRuntime",
    "ModelBackedRuntime",
    "createRuntimeAdapter",
  ]) {
    assert.notEqual(adapter[name], undefined, `${name} must be exported`);
  }
  assert.equal(typeof adapter.DeterministicRuntime, "function");
  assert.equal(typeof adapter.ModelBackedRuntime, "function");
});

test("2. runtime configuration loads and missing configuration fails clearly", async () => {
  const config = await import("../src/runtime/runtime-config.mjs");
  const loaded = await config.loadRuntimeConfig();
  assert.equal(loaded.configured, true);
  assert.ok(loaded.policy);
  assert.ok(loaded.pricingCatalog);

  const missing = await config.loadRuntimeConfig({
    runtimeConfigPath: join(process.cwd(), "missing-runtime-config.json"),
  });
  assert.equal(missing.configured, false);
  assert.match(missing.reason, /file not found/);
});

test("3. readiness and status commands execute asynchronously", async () => {
  const readiness = await import("../src/cli/readiness.mjs");
  const status = await import("../src/cli/status.mjs");
  const ready = await readiness.checkRuntimeReady({
    env: {
      TRP2_RUNTIME_CONFIG_PATH: "routed-harness-config.json",
      TRP2_POLICY_PATH: "policy/policy.json",
      TRP2_PRICING_PATH: "policy/pricing-catalog.json",
    },
  });
  assert.ok(["READY", "READY_WITH_LIMITATIONS", "NOT_READY"].includes(ready.status));

  const result = await status.runStatusCommand({
    runId: `critical-status-check-${process.pid}-${Date.now()}`,
  });
  assert.equal(result.executionStatus, "success");
  assert.equal(result.status._simulated, true);
});

test("4. A/B/Best CLI has no TypeScript syntax and forwards required runner arguments", async () => {
  await import("../src/cli/ab-best.mjs");
  const source = await readFile("src/cli/ab-best.mjs", "utf8");
  assert.doesNotMatch(source, /\bas const\b/);
  assert.match(source, /reservedTaskIds/);
  assert.match(source, /dataset/);
  assert.match(source, /runABBestEvaluation\(\{/);
});

test("4b. model-backed CLI syntax imports and preserves nested run/task options", async () => {
  await import("../src/cli/model-backed-task.mjs");
  const { runModelBackedTask } = await import("../src/engine-adapters/model-backed-adapter.mjs");
  const runId = `critical-model-backed-check-${process.pid}-${Date.now()}`;
  const result = await runModelBackedTask({
    prompt: "offline model-backed integration check",
    selection: {
      provider: "anthropic",
      model: "claude-haiku-5-5",
      effort: "medium",
    },
    options: { runId, taskId: "critical-model-backed-task" },
  });
  assert.equal(result.status, "completed");
  assert.equal(result._simulated, true);
  assert.match(result.traceFile, new RegExp(`${runId}\\.jsonl$`));
  assert.equal(existsSync(result.traceFile), true);
});

test("4c. deterministic adapter preserves nested run/task options", async () => {
  const { runDeterministicTask } = await import("../src/engine-adapters/deterministic-adapter.mjs");
  const runId = `critical-deterministic-nested-${process.pid}-${Date.now()}`;
  const taskId = "critical-deterministic-nested-task";
  const result = await runDeterministicTask({
    prompt: "offline nested identifier check",
    selection: {
      provider: "anthropic",
      model: "claude-haiku-5-5",
      effort: "medium",
    },
    options: { runId, taskId },
  });
  const decision = JSON.parse((await readFile(result.traceFile, "utf8")).split(/\r?\n/)[0]);

  assert.equal(decision.runId, runId);
  assert.equal(decision.taskId, taskId);
});

test("4d. deterministic adapter preserves top-level run/task identifiers", async () => {
  const { runDeterministicTask } = await import("../src/engine-adapters/deterministic-adapter.mjs");
  const runId = `critical-deterministic-top-level-${process.pid}-${Date.now()}`;
  const taskId = "critical-deterministic-top-level-task";
  const result = await runDeterministicTask({
    prompt: "offline top-level identifier check",
    selection: {
      provider: "anthropic",
      model: "claude-haiku-5-5",
      effort: "medium",
    },
    runId,
    taskId,
  });
  const decision = JSON.parse((await readFile(result.traceFile, "utf8")).split(/\r?\n/)[0]);

  assert.equal(decision.runId, runId);
  assert.equal(decision.taskId, taskId);
});

test("4e. deterministic adapter gives top-level identifiers precedence over nested options", async () => {
  const { runDeterministicTask } = await import("../src/engine-adapters/deterministic-adapter.mjs");
  const runId = `critical-deterministic-precedence-${process.pid}-${Date.now()}`;
  const taskId = "critical-deterministic-precedence-task";
  const result = await runDeterministicTask({
    prompt: "offline identifier precedence check",
    selection: {
      provider: "anthropic",
      model: "claude-haiku-5-5",
      effort: "medium",
    },
    runId,
    taskId,
    options: {
      runId: `${runId}-nested`,
      taskId: `${taskId}-nested`,
    },
  });
  const decision = JSON.parse((await readFile(result.traceFile, "utf8")).split(/\r?\n/)[0]);

  assert.equal(decision.runId, runId);
  assert.equal(decision.taskId, taskId);
});

test("5. aggregate resilience imports and permanent/transient classification", async () => {
  const resilience = await import("../src/resilience/provider-resilience.mjs");
  assert.equal(typeof resilience.classifyProviderError, "function");
  assert.equal(typeof resilience.findCompliantModels, "function");
  assert.equal(typeof resilience.selectAlternateModel, "function");

  const permanent = resilience.classifyProviderError({
    status: 401,
    message: "unauthorized",
  });
  assert.equal(permanent.retryable, false);

  const transient = resilience.classifyProviderError({
    status: 503,
    message: "service unavailable",
  });
  assert.equal(transient.retryable, true);
});

test("5b. bounded retries and provider cooldowns execute correctly", async () => {
  const backoff = await import("../src/resilience/backoff.mjs");
  const routingResilience = await import("../src/routing/provider-resilience.mjs");

  let attempts = 0;
  const retried = await backoff.boundedRetryExecutor({
    maxRetries: 3,
    baseMs: 1,
    maxMs: 5,
    jitterFactor: 0,
    fn: async () => {
      attempts += 1;
      if (attempts < 3) throw new Error("temporary");
      return "ok";
    },
  });
  assert.equal(retried.success, true);
  assert.equal(retried.attempts, 3);

  const resilience = routingResilience.createProviderResilience({
    now: () => 1000,
    baseBackoffMs: 100,
    maxBackoffMs: 1000,
  });
  const permanent = resilience.recordFailure("anthropic", {
    status: 401,
    message: "unauthorized",
  });
  assert.equal(permanent.retryable, false);
  assert.equal(permanent.cooldownUntil, null);

  const temporary = resilience.recordFailure("anthropic", {
    status: 503,
    message: "service unavailable",
  });
  assert.equal(temporary.retryable, true);
  assert.equal(resilience.isCoolingDown("anthropic"), true);
  assert.equal(resilience.retryAllowed(1, temporary, 0), true);
});

test("6. deterministic runtime executes and writes a trace", async () => {
  const { DeterministicRuntime } = await import("../src/runtime/adapter.mjs");
  const runId = `critical-deterministic-check-${process.pid}-${Date.now()}`;
  const runtime = new DeterministicRuntime({
    runId,
    taskId: runId,
  });
  const result = await runtime.executeTask({
    prompt: "offline integration check",
    selection: {
      provider: "anthropic",
      model: "claude-haiku-5-5",
      effort: "medium",
    },
  });
  assert.equal(result._simulated, true);
  assert.equal(result.status, "completed");
  assert.ok(result.traceFile);
  assert.equal(existsSync(result.traceFile), true);
  const trace = await readFile(result.traceFile, "utf8");
  assert.match(trace, /routing_decision/);
  assert.match(trace, /actual_usage/);
});
