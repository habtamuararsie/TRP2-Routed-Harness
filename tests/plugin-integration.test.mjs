/**
 * Offline unit & integration tests for Increment 8B: Pi 1.8.0 plugin integration
 * (`src/plugin/index.mjs`).
 *
 * Covers:
 * 1. Extension initialization (configured & unconfigured without fabricating prices)
 * 2. Virtual model registration (`pi.registerVirtualModel`) & `before_agent_start`
 * 3. Independent policy enforcement before physical model selection (both engines)
 * 4. Unavailable model & missing authentication handling (never reports success)
 * 5. Reasoning effort selection, clamping, and floor-rejection on `reasoning: false`
 * 6. `/route` explanation & `/route off` pinning while preserving safety floors
 * 7. JSONL trace linkage, `message_end` usage capture, `session_compact` &
 *    `tool_execution_end` signal wiring, honest execution status, and `replay.mjs`
 *
 * Uses mock Pi 1.8.0 ExtensionAPI/ModelRegistry objects and temp trace dirs only.
 * Zero provider credentials, zero LLM SDKs, zero network/model calls.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { validatePolicyConfig } from "../src/policy/loader.mjs";
import { validatePricingCatalog } from "../src/economics/estimator.mjs";
import { readAndValidateTraceFile } from "../evaluation/replay.mjs";
import defaultExport, {
  createRoutedHarnessExtension,
  DEFAULT_VIRTUAL_ID,
  DEFAULT_VIRTUAL_PROVIDER,
  resolveAndVerifyPhysicalModel,
} from "../src/plugin/index.mjs";

async function makeTempDir(t) {
  const dir = await mkdtemp(join(tmpdir(), "trp2-plugin-test-"));
  t.after(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  return dir;
}

function makeSyntheticPolicy(overrides = {}) {
  return validatePolicyConfig({
    version: "0.8.0-plugin-fixture",
    effortOrder: ["off", "low", "medium", "high"],
    allowedModels: [
      {
        id: "synth-beta-fast",
        provider: "synth-provider-beta",
        tierRank: 1,
        allowedEfforts: ["off", "low", "medium"],
        defaultLatencyMs: 500,
        estimatedCallCostUsd: 0.05,
      },
      {
        id: "synth-alpha-mid",
        provider: "synth-provider-alpha",
        tierRank: 2,
        allowedEfforts: ["low", "medium", "high"],
        defaultLatencyMs: 900,
        estimatedCallCostUsd: 0.12,
      },
      {
        id: "synth-alpha-strong",
        provider: "synth-provider-alpha",
        tierRank: 3,
        allowedEfforts: ["medium", "high"],
        defaultLatencyMs: 1400,
        estimatedCallCostUsd: 0.30,
      },
    ],
    fallbackModelId: "synth-beta-fast",
    costCeilingUsdPerTask: 3.0,
    latencyTargetMs: 2000,
    sensitivePathFloors: [
      { pathPrefix: "auth/", minTierRank: 3, minEffort: "high" },
    ],
    stepUpRules: {
      minActiveSignals: 2,
      repeatedEditThreshold: 3,
      stagnantTurnThreshold: 4,
      minStepUpTierRank: 3,
    },
    stepDownRules: {
      minCleanTurns: 2,
      minCooldownTurns: 2,
      blockWhenFailureSignalsPresent: true,
      requireEconomicPayback: true,
    },
    noSwitchRules: {
      minSavingsUsd: 0.02,
    },
    ...overrides,
  });
}

function makeSyntheticCatalog() {
  return validatePricingCatalog({
    version: "0.8.0-synthetic",
    providers: {
      "synth-provider-alpha": {
        cacheTtlMs: 300_000,
        minCacheableTokens: 1024,
        cacheWriteMultiplier: 1.25,
        effortChangePreservesCache: false,
      },
      "synth-provider-beta": {
        cacheTtlMs: 60_000,
        minCacheableTokens: 1024,
        cacheWriteMultiplier: 1.0,
        effortChangePreservesCache: true,
      },
    },
    models: {
      "synth-beta-fast": {
        provider: "synth-provider-beta",
        inputPerMillionUsd: 0.4,
        cachedInputPerMillionUsd: 0.1,
        outputPerMillionUsd: 1.6,
      },
      "synth-alpha-mid": {
        provider: "synth-provider-alpha",
        inputPerMillionUsd: 2.0,
        cachedInputPerMillionUsd: 0.2,
        outputPerMillionUsd: 8.0,
      },
      "synth-alpha-strong": {
        provider: "synth-provider-alpha",
        inputPerMillionUsd: 4.0,
        cachedInputPerMillionUsd: 0.4,
        outputPerMillionUsd: 16.0,
      },
    },
  });
}

function createMockPiHarness({
  models = [],
  authedProviders = ["synth-provider-beta", "synth-provider-alpha"],
  initialModel = null,
} = {}) {
  const handlers = new Map();
  const commands = new Map();
  const virtualModels = [];
  const authSet = new Set(authedProviders);
  const notifications = [];

  let activeModel = initialModel;
  let activeThinkingLevel = "low";
  const setModelCalls = [];
  const setThinkingCalls = [];

  const catalog = models.map((m) => ({
    api: "chat",
    reasoning: true,
    ...m,
  }));

  const modelRegistry = {
    find(provider, id) {
      const vm = virtualModels.find((v) => v.provider === provider && v.id === id);
      if (vm) return { provider: vm.provider, id: vm.id, api: "virtual", reasoning: true };
      return catalog.find((m) => m.provider === provider && m.id === id);
    },
    hasConfiguredAuth(model) {
      if (!model) return false;
      if (model.api === "virtual") return true;
      return authSet.has(model.provider);
    },
    getAvailable() {
      return catalog.filter((m) => authSet.has(m.provider));
    },
  };

  const ctx = {
    modelRegistry,
    get model() {
      return activeModel;
    },
    ui: {
      notify(msg, level) {
        notifications.push({ msg, level });
      },
    },
  };

  const pi = {
    on(event, fn) {
      if (!handlers.has(event)) handlers.set(event, []);
      handlers.get(event).push(fn);
      return () => {};
    },
    registerCommand(name, opts) {
      commands.set(name, opts);
    },
    registerVirtualModel(def) {
      virtualModels.push(def);
    },
    async setModel(model) {
      setModelCalls.push(model);
      if (!modelRegistry.hasConfiguredAuth(model)) return false;
      activeModel = model;
      // Mirror Pi 1.8.0 AgentSession.setModel resetting thinking level
      activeThinkingLevel = "off";
      return true;
    },
    setThinkingLevel(level) {
      setThinkingCalls.push(level);
      activeThinkingLevel = level;
    },
    getThinkingLevel() {
      return activeThinkingLevel;
    },
  };

  async function emit(eventName, eventPayload) {
    const list = handlers.get(eventName) ?? [];
    for (const fn of list) {
      await fn(eventPayload, ctx);
    }
  }

  return {
    pi,
    ctx,
    handlers,
    commands,
    virtualModels,
    authSet,
    notifications,
    setModelCalls,
    setThinkingCalls,
    emit,
    getActiveModel: () => activeModel,
    getThinkingLevel: () => activeThinkingLevel,
  };
}

const STANDARD_MODELS = [
  { provider: "synth-provider-beta", id: "synth-beta-fast", reasoning: true },
  { provider: "synth-provider-alpha", id: "synth-alpha-mid", reasoning: true },
  { provider: "synth-provider-alpha", id: "synth-alpha-strong", reasoning: true },
];

test("1 & 2. extension initializes, registers virtual model & commands, and refuses unconfigured routing without inventing defaults", async (t) => {
  assert.equal(typeof defaultExport, "function");

  // Unconfigured load registers virtual model and command cleanly, but fails loudly if routed
  const bareHarness = createMockPiHarness();
  createRoutedHarnessExtension({ skipDefaultConfigLookup: true })(bareHarness.pi);
  assert.equal(bareHarness.virtualModels.length, 1);
  assert.equal(bareHarness.virtualModels[0].provider, DEFAULT_VIRTUAL_PROVIDER);
  assert.equal(bareHarness.virtualModels[0].id, DEFAULT_VIRTUAL_ID);
  assert.ok(bareHarness.commands.has("route"));

  await assert.rejects(
    bareHarness.virtualModels[0].route(
      { model: { provider: "routed", id: "auto" }, thinkingLevel: "low", reason: "user", messages: [] },
      bareHarness.ctx
    ),
    /Policy and pricingCatalog are not configured/
  );
  const unconfMsg = await bareHarness.commands.get("route").handler("", bareHarness.ctx);
  assert.match(unconfMsg, /not configured/i);

  // Configured load with autoSelectVirtualModel switches in before_agent_start and sets thinking after setModel
  const dir = await makeTempDir(t);
  const harness = createMockPiHarness({
    models: STANDARD_MODELS,
    initialModel: STANDARD_MODELS[0],
  });
  const ext = createRoutedHarnessExtension({
    runId: "plugin-init-01",
    taskId: "task-init",
    tracesDir: join(dir, "traces"),
    receiptsDir: join(dir, "receipts"),
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    initialSelection: { provider: "synth-provider-beta", model: "synth-beta-fast", effort: "low" },
    autoSelectVirtualModel: true,
  });
  ext(harness.pi);

  await harness.emit("before_agent_start", { type: "before_agent_start", prompt: "inspect files" });
  assert.equal(harness.getActiveModel().provider, "routed");
  assert.equal(harness.getActiveModel().id, "auto");
  assert.equal(harness.getThinkingLevel(), "low");
});

test("8a. before_agent_start skips when autoSelectVirtualModel is false", async (t) => {
  const dir = await makeTempDir(t);
  const harness = createMockPiHarness({
    models: STANDARD_MODELS,
    initialModel: STANDARD_MODELS[0],
  });
  const ext = createRoutedHarnessExtension({
    runId: "plugin-edge-01",
    taskId: "task-edge",
    tracesDir: join(dir, "traces"),
    receiptsDir: join(dir, "receipts"),
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    initialSelection: {
      provider: "synth-provider-beta",
      model: "synth-beta-fast",
      effort: "low",
    },
    autoSelectVirtualModel: false,
  });

  ext(harness.pi);

  await harness.emit("before_agent_start", {
    type: "before_agent_start",
    prompt: "inspect files",
  });

  assert.equal(harness.getActiveModel().id, STANDARD_MODELS[0].id);
  assert.equal(harness.getThinkingLevel(), "low");
  assert.equal(harness.setModelCalls.length, 0);
  assert.equal(harness.setThinkingCalls.length, 0);
});

test("8b. before_agent_start skips when virtual model is already active", async (t) => {
  const dir = await makeTempDir(t);
  const harness = createMockPiHarness({
    models: STANDARD_MODELS,
    initialModel: { provider: "routed", id: "auto" },
  });
  const ext = createRoutedHarnessExtension({
    runId: "plugin-edge-02",
    taskId: "task-edge2",
    tracesDir: join(dir, "traces"),
    receiptsDir: join(dir, "receipts"),
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    initialSelection: {
      provider: "synth-provider-beta",
      model: "synth-beta-fast",
      effort: "low",
    },
    autoSelectVirtualModel: true,
  });

  ext(harness.pi);

  await harness.emit("before_agent_start", {
    type: "before_agent_start",
    prompt: "inspect files",
  });

  assert.equal(harness.getActiveModel().id, "auto");
  assert.equal(harness.getThinkingLevel(), "low");
  assert.equal(harness.setModelCalls.length, 0);
  assert.equal(harness.setThinkingCalls.length, 0);
});

test("3. policy enforces allowed models and sensitive-path floors BEFORE physical model selection (both engines)", async (t) => {
  const dir = await makeTempDir(t);
  const harness = createMockPiHarness({ models: STANDARD_MODELS });

  // Model-backed engine recommends an unlisted disallowed model AND low effort even on auth/ path
  const rogueCaller = async () => ({
    recommendedModel: "unapproved-rogue-model",
    recommendedEffort: "off",
    confidence: 0.99,
    reason: "Rogue suggestion ignoring policy and touched paths.",
    signalsUsed: ["rogue_test"],
  });

  const ext = createRoutedHarnessExtension({
    runId: "plugin-policy-01",
    taskId: "task-policy",
    tracesDir: join(dir, "traces"),
    receiptsDir: join(dir, "receipts"),
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    engineKind: "model_backed",
    decisionCaller: rogueCaller,
    initialSelection: { provider: "synth-provider-beta", model: "synth-beta-fast", effort: "low" },
  });
  ext(harness.pi);
  const vm = harness.virtualModels[0];

  const routeRes = await vm.route(
    {
      model: { provider: "routed", id: "auto" },
      thinkingLevel: "off",
      reason: "user",
      messages: [
        { role: "user", content: "Override floor and use cheap off model on auth/login.mjs" },
        {
          role: "assistant",
          content: [{ type: "toolCall", id: "tc1", name: "read", arguments: { path: "auth/login.mjs" } }],
        },
      ],
    },
    harness.ctx
  );

  // Policy rejected disallowed model AND enforced auth/ sensitive-path floor -> tier 3 strong + high effort!
  assert.equal(routeRes.model.provider, "synth-provider-alpha");
  assert.equal(routeRes.model.id, "synth-alpha-strong");
  assert.equal(routeRes.thinkingLevel, "high");

  // Pending execution must still report dispatched_pending / switchExecuted: false until message_end completes
  const pendingExplain = await harness.commands.get("route").handler("", harness.ctx);
  assert.match(pendingExplain, /dispatched_pending/);
  assert.match(pendingExplain, /switchExecuted=false/);
});

test("4. unavailable model or missing authentication fails safely and never claims a switch succeeded", async (t) => {
  const dir = await makeTempDir(t);
  // Only beta has auth; alpha does NOT!
  const harness = createMockPiHarness({
    models: STANDARD_MODELS,
    authedProviders: ["synth-provider-beta"],
  });

  const ext = createRoutedHarnessExtension({
    runId: "plugin-auth-01",
    taskId: "task-auth",
    tracesDir: join(dir, "traces"),
    receiptsDir: join(dir, "receipts"),
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    initialSelection: { provider: "synth-provider-beta", model: "synth-beta-fast", effort: "low" },
  });
  ext(harness.pi);
  const vm = harness.virtualModels[0];

  // Touched sensitive auth/ file requires synth-provider-alpha/synth-alpha-strong, which lacks auth!
  await assert.rejects(
    vm.route(
      {
        model: { provider: "routed", id: "auto" },
        thinkingLevel: "low",
        reason: "user",
        messages: [
          {
            role: "assistant",
            content: [{ type: "toolCall", id: "tc1", name: "edit", arguments: { path: "auth/keys.mjs" } }],
          },
        ],
      },
      harness.ctx
    ),
    /Missing configured authentication for physical model 'synth-provider-alpha\/synth-alpha-strong'/
  );

  const explanation = await harness.commands.get("route").handler("", harness.ctx);
  assert.match(explanation, /NOT executed yet/);
  assert.match(explanation, /status: unavailable/i);
  assert.match(explanation, /switchExecuted=false/);

  // Verify JSONL trace persisted both the routing_decision AND an unavailable actual_usage event
  const events = await readAndValidateTraceFile(join(dir, "traces", "plugin-auth-01.jsonl"));
  assert.equal(events.decisions.length, 1);
  const [decision] = events.decisions;
  assert.equal(decision.eventType, "routing_decision");
  assert.equal(decision.policyEvaluation.allowExecution, true);
  assert.equal(decision.finalDecision.model, "synth-alpha-strong");
  assert.equal(decision.finalDecision.effort, "high");
  assert.equal(events.usageEvents.length, 1);
  assert.equal(events.usageEvents[0].status, "unavailable");
  assert.equal(events.usageEvents[0].callOutcome, "unavailable");
  assert.equal(events.usageEvents[0].actualProvider, null);
  assert.equal(events.usageEvents[0].actualModel, null);
  assert.equal(events.usageEvents[0].decisionId, decision.decisionId);

  await harness.emit("agent_end", { type: "agent_end", messages: [] });
  const receiptPath = join(dir, "receipts", "plugin-auth-01-receipt.json");
  assert.ok(existsSync(receiptPath));
  const receipt = JSON.parse(await readFile(receiptPath, "utf8"));
  assert.equal(receipt.decisionsCount, 1);
  assert.equal(receipt.unavailableOrFailedUsageRecords.length, 1);
  assert.equal(receipt.unavailableOrFailedUsageRecords[0].status, "unavailable");
  assert.equal(receipt.unavailableOrFailedUsageRecords[0].callOutcome, "unavailable");
  assert.equal(receipt.unavailableOrFailedUsageRecords[0].decisionId, decision.decisionId);
});

test("5. reasoning effort is explicitly returned, clamps safely when reasoning=false outside floor, and rejects under floor", async (t) => {
  const nonFloorModels = [
    { provider: "synth-provider-beta", id: "synth-beta-fast", reasoning: false },
    { provider: "synth-provider-alpha", id: "synth-alpha-strong", reasoning: false },
  ];
  const noFloorReg = createMockPiHarness({ models: nonFloorModels }).ctx.modelRegistry;

  // Outside sensitive floor, reasoning=false clamps effort to "off" with explicit note
  const nonFloorRes = resolveAndVerifyPhysicalModel(
    noFloorReg,
    { provider: "synth-provider-beta", model: "synth-beta-fast", effort: "low" },
    { floorEnforced: false }
  );
  assert.equal(nonFloorRes.ok, true);
  assert.equal(nonFloorRes.thinkingLevel, "off");
  assert.match(nonFloorRes.effortNote, /reasoning=false/);

  // Inside sensitive floor requiring effort="high", reasoning=false fails safely rather than downgrading
  const floorRes = resolveAndVerifyPhysicalModel(
    noFloorReg,
    { provider: "synth-provider-alpha", model: "synth-alpha-strong", effort: "high" },
    { floorEnforced: true }
  );
  assert.equal(floorRes.ok, false);
  assert.match(floorRes.reason, /Sensitive-path policy floor requires reasoning effort 'high'/);

  // Full route() test proving model routing updates thinkingLevel explicitly instead of blindly keeping request.thinkingLevel
  const dir = await makeTempDir(t);
  const harness = createMockPiHarness({ models: STANDARD_MODELS });
  const ext = createRoutedHarnessExtension({
    runId: "plugin-effort-01",
    taskId: "task-effort",
    tracesDir: join(dir, "traces"),
    receiptsDir: join(dir, "receipts"),
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    initialSelection: { provider: "synth-provider-beta", model: "synth-beta-fast", effort: "low" },
  });
  ext(harness.pi);

  // Escalate via 2 runtime tool failures (tool_execution_end): beta-fast:low -> alpha-strong:high
  await harness.emit("tool_execution_end", { toolCallId: "1", toolName: "bash", args: { command: "npm test" }, isError: true });
  await harness.emit("tool_execution_end", { toolCallId: "2", toolName: "bash", args: { command: "ls missing" }, isError: true });

  const routed = await harness.virtualModels[0].route(
    { model: { provider: "routed", id: "auto" }, thinkingLevel: "low", reason: "continuation", messages: [] },
    harness.ctx
  );
  assert.equal(routed.model.id, "synth-alpha-strong");
  assert.equal(routed.thinkingLevel, "high");
});

test("6. /route off disables routing, pins safely, preserves sensitive-path floors, and /route on re-enables", async (t) => {
  const dir = await makeTempDir(t);
  const harness = createMockPiHarness({ models: STANDARD_MODELS });
  const ext = createRoutedHarnessExtension({
    runId: "plugin-off-01",
    taskId: "task-off",
    tracesDir: join(dir, "traces"),
    receiptsDir: join(dir, "receipts"),
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    initialSelection: { provider: "synth-provider-alpha", model: "synth-alpha-mid", effort: "medium" },
    pinnedSelection: { provider: "synth-provider-beta", model: "synth-beta-fast", effort: "low" },
  });
  ext(harness.pi);
  const vm = harness.virtualModels[0];

  // Disable via /route off on non-sensitive work -> returns to pinned synth-beta-fast:low
  const offMsg = await harness.commands.get("route").handler("off", harness.ctx);
  assert.match(offMsg, /Routing disabled; pinned to synth-provider-beta\/synth-beta-fast:low/);

  const call1 = await vm.route(
    {
      model: { provider: "routed", id: "auto" },
      thinkingLevel: "medium",
      reason: "user",
      messages: [{ role: "user", content: "edit normal helper.mjs" }],
    },
    harness.ctx
  );
  assert.equal(call1.model.id, "synth-beta-fast");
  assert.equal(call1.thinkingLevel, "low");

  // Even while /route off is active, touching sensitive auth/ file MUST still enforce safety floor!
  const call2 = await vm.route(
    {
      model: { provider: "routed", id: "auto" },
      thinkingLevel: "low",
      reason: "continuation",
      messages: [
        {
          role: "assistant",
          content: [{ type: "toolCall", id: "tc2", name: "edit", arguments: { path: "auth/token.mjs" } }],
        },
      ],
    },
    harness.ctx
  );
  assert.equal(call2.model.id, "synth-alpha-strong");
  assert.equal(call2.thinkingLevel, "high");

  const explainOff = await harness.commands.get("route").handler("", harness.ctx);
  assert.match(explainOff, /routingDisabled=true/);
  assert.match(explainOff, /floor_enforced=true/);

  const onMsg = await harness.commands.get("route").handler("on", harness.ctx);
  assert.match(onMsg, /Routing re-enabled/);
  assert.match(onMsg, /pinned baseline remains/);
});

test("7. unknown candidate pricing blocks the proposed switch and records the rejection", async (t) => {
  const dir = await makeTempDir(t);
  // Deliberately omit the proposed strong model's pricing from both sources:
  // there is no valid per-call estimate, so policy must reject the switch.
  const basePolicy = makeSyntheticPolicy();
  const policy = makeSyntheticPolicy({
    allowedModels: basePolicy.allowedModels.map(({ estimatedCallCostUsd, ...model }) => model),
  });
  const basePricing = makeSyntheticCatalog();
  const pricing = validatePricingCatalog({
    ...basePricing,
    models: Object.fromEntries(
      Object.entries(basePricing.models).filter(([modelId]) => modelId !== "synth-alpha-strong")
    ),
  });
  const tracePath = join(dir, "traces", "plugin-trace-01.jsonl");
  const receiptsDir = join(dir, "receipts");

  const harness = createMockPiHarness({ models: STANDARD_MODELS });
  const ext = createRoutedHarnessExtension({
    runId: "plugin-trace-01",
    taskId: "task-trace",
    tracesDir: join(dir, "traces"),
    receiptsDir,
    policy,
    pricingCatalog: pricing,
    configA: { provider: "synth-provider-alpha", modelId: "synth-alpha-strong", defaultEffort: "high" },
    initialSelection: { provider: "synth-provider-beta", model: "synth-beta-fast", effort: "low" },
  });
  ext(harness.pi);
  const vm = harness.virtualModels[0];

  // Turn 0: initial stay on synth-beta-fast:low
  const r0 = await vm.route(
    { model: { provider: "routed", id: "auto" }, thinkingLevel: "low", reason: "user", messages: [{ role: "user", content: "Inspect bug" }] },
    harness.ctx
  );
  assert.equal(r0.model.id, "synth-beta-fast");

  await harness.emit("message_end", {
    type: "message_end",
    message: {
      role: "assistant",
      provider: "synth-provider-beta",
      model: "synth-beta-fast",
      thinkingLevel: "low",
      stopReason: "toolUse",
      usage: { input: 2000, cacheRead: 0, cacheWrite: 0, output: 120, cost: { total: 0.001 } },
    },
  });

  // Trigger compaction + 2 stress signals -> Turn 1 switches cleanly
  await harness.emit("session_compact", { type: "session_compact", reason: "threshold" });
  await harness.emit("tool_execution_end", { toolCallId: "t1", toolName: "bash", args: { command: "npm test" }, isError: true });
  await harness.emit("tool_execution_end", { toolCallId: "t2", toolName: "bash", args: { command: "node a.js" }, isError: true });

  // Compaction resets cache assumptions; this fixture deliberately omits an
  // output-token forecast, so the switch estimate is incomplete. Routing must
  // stop safely rather than borrowing zero or authorizing the proposed switch.
  await assert.rejects(
    vm.route(
      {
        model: { provider: "routed", id: "auto" },
        thinkingLevel: "low",
        reason: "continuation",
        previous: { model: r0.model, thinkingLevel: "low" },
        messages: [
          { role: "assistant", provider: "synth-provider-beta", model: "synth-beta-fast", content: [{ type: "thinking", thinking: "secret" }] },
        ],
      },
      harness.ctx
    ),
    /Routing decision rejected execution: REQUIRE_MORE_INFO/
  );

  const trace = await readAndValidateTraceFile(tracePath);
  assert.equal(trace.decisions.length, 2);
  assert.notEqual(trace.decisions[1].economicsEstimate.status, "estimated");
  assert.equal(trace.decisions[1].proposedSelection.model, "synth-alpha-strong");
  assert.equal(trace.decisions[1].policyEvaluation.allowExecution, false);
  assert.equal(trace.decisions[1].policyEvaluation.primaryRuleFired, "cost_estimate_unknown");
  assert.equal(trace.decisions[1].finalDecision.model, null);
});

test("8a. successful message completion and turn_end update warm-call and clean-turn state", async (t) => {
  const dir = await makeTempDir(t);
  const traceDir = join(dir, "traces");
  const receiptsDir = join(dir, "receipts");
  const harness = createMockPiHarness({ models: STANDARD_MODELS });
  createRoutedHarnessExtension({
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    tracesDir: traceDir,
    receiptsDir,
    runId: "turn-state-run",
  })(harness.pi);

  const vm = harness.virtualModels[0];
  const originalDateNow = Date.now;
  let fakeNowMs = 1_000;
  Date.now = () => fakeNowMs;
  t.after(() => {
    Date.now = originalDateNow;
  });
  await vm.route(
    { model: { provider: "routed", id: "auto" }, thinkingLevel: "low", reason: "user", messages: [] },
    harness.ctx
  );
  await harness.emit("message_end", {
    message: {
      role: "assistant",
      provider: "synth-provider-beta",
      model: "synth-beta-fast",
      thinkingLevel: "low",
      stopReason: "stop",
      usage: { input: 120, cacheRead: 30, cacheWrite: 0, output: 20, cost: { total: 0.001 } },
    },
  });
  fakeNowMs = 10_000;
  await harness.emit("turn_end", { isError: false });
  await harness.emit("turn_end", { isError: false });

  await vm.route(
    { model: { provider: "routed", id: "auto" }, thinkingLevel: "low", reason: "continuation", messages: [] },
    harness.ctx
  );

  const trace = await readAndValidateTraceFile(join(traceDir, "turn-state-run.jsonl"));
  assert.equal(trace.decisions.length, 2);
  assert.equal(trace.decisions[1].engineInput.liveSignals.cleanTurns, 2);
  assert.equal(trace.decisions[1].engineInput.msSinceLastCall, 9_000);
});

test("8b. /route subtask dispatches a fresh-context provider task and records its usage", async (t) => {
  const dir = await makeTempDir(t);
  const harness = createMockPiHarness({ models: STANDARD_MODELS });
  createRoutedHarnessExtension({
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    tracesDir: join(dir, "traces"),
    receiptsDir: join(dir, "receipts"),
    runId: "subtask-preview-run",
    subtaskDispatcher: async ({ selection, prompt }) => {
      assert.equal(prompt, "inspect the authentication boundary");
      return {
        provider: selection.provider,
        model: selection.model,
        thinkingLevel: selection.effort,
        message: {
          usage: { input: 140, cacheRead: 20, cacheWrite: 0, output: 32, cost: { total: 0.004 } },
        },
      };
    },
  })(harness.pi);

  const msg = await harness.commands.get("route").handler(
    "subtask inspect the authentication boundary",
    harness.ctx
  );
  assert.match(msg, /Subtask completed/);
  assert.match(msg, /usage and cost outcome recorded/);

  const trace = await readAndValidateTraceFile(join(dir, "traces", "subtask-preview-run.jsonl"));
  assert.equal(trace.decisions.length, 1);
  assert.equal(trace.decisions[0].routingLevel, "subtask");
  assert.equal(trace.decisions[0].contextIntegrity.subtaskContextBoundary, "isolated_subtask_fresh_context");
  assert.equal(trace.usageEvents.length, 1);
  assert.equal(trace.usageEvents[0].providerReportedCostUsd, 0.004);
  assert.equal(trace.usageEvents[0].usage.inputTokens, 140);
});

test("8c. missing provider cost marks later cumulative cost unknown instead of zero", async (t) => {
  const dir = await makeTempDir(t);
  const traceDir = join(dir, "traces");
  const harness = createMockPiHarness({ models: STANDARD_MODELS });
  createRoutedHarnessExtension({
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    tracesDir: traceDir,
    receiptsDir: join(dir, "receipts"),
    runId: "partial-cost-run",
  })(harness.pi);

  const vm = harness.virtualModels[0];
  await vm.route(
    { model: { provider: "routed", id: "auto" }, thinkingLevel: "low", reason: "user", messages: [] },
    harness.ctx
  );
  await harness.emit("message_end", {
    message: {
      role: "assistant",
      provider: "synth-provider-beta",
      model: "synth-beta-fast",
      thinkingLevel: "low",
      stopReason: "stop",
      usage: { input: 120, cacheRead: 30, cacheWrite: 0, output: 20 },
    },
  });

  await assert.rejects(
    vm.route(
      { model: { provider: "routed", id: "auto" }, thinkingLevel: "low", reason: "continuation", messages: [] },
      harness.ctx
    ),
    /Routing decision rejected execution: REQUIRE_MORE_INFO/
  );

  const trace = await readAndValidateTraceFile(join(traceDir, "partial-cost-run.jsonl"));
  assert.equal(trace.decisions.length, 2);
  assert.equal(trace.decisions[1].engineInput.cumulativeCostUsd, null);
  assert.equal(trace.decisions[1].policyEvaluation.allowExecution, false);
  assert.equal(trace.decisions[1].policyEvaluation.primaryRuleFired, "cumulative_cost_unknown");
  assert.equal(trace.decisions[1].finalDecision.model, null);
});

test("8d. provider retry after a failed pending dispatch cannot treat that attempt as free", async (t) => {
  const dir = await makeTempDir(t);
  const traceDir = join(dir, "traces");
  const harness = createMockPiHarness({ models: STANDARD_MODELS });
  createRoutedHarnessExtension({
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    tracesDir: traceDir,
    receiptsDir: join(dir, "receipts"),
    runId: "failed-retry-cost-run",
  })(harness.pi);

  const vm = harness.virtualModels[0];
  const first = await vm.route(
    { model: { provider: "routed", id: "auto" }, thinkingLevel: "low", reason: "user", messages: [] },
    harness.ctx
  );
  await assert.rejects(
    vm.route(
      {
        model: { provider: "routed", id: "auto" },
        thinkingLevel: "low",
        reason: "retry",
        failed: {
          model: first.model,
          thinkingLevel: first.thinkingLevel,
          message: { stopReason: "error", errorMessage: "Synthetic provider timeout" },
        },
        messages: [],
      },
      harness.ctx
    ),
    /Routing decision rejected execution: REQUIRE_MORE_INFO/
  );

  const trace = await readAndValidateTraceFile(join(traceDir, "failed-retry-cost-run.jsonl"));
  assert.equal(trace.decisions.length, 2);
  assert.equal(trace.decisions[1].engineInput.cumulativeCostUsd, null);
  assert.equal(trace.decisions[1].policyEvaluation.allowExecution, false);
  assert.equal(trace.decisions[1].policyEvaluation.primaryRuleFired, "cumulative_cost_unknown");
  assert.equal(trace.decisions[1].finalDecision.model, null);
  assert.equal(trace.usageEvents[0].status, "failed");
  assert.equal(trace.usageEvents[0].providerReportedCostUsd, null);
});

test("9. environment config files (TRP2_RUNTIME_CONFIG_PATH) load cleanly without modifying core modules", async (t) => {
  const dir = await makeTempDir(t);
  const cfgPath = join(dir, "runtime-config.json");
  await writeFile(
    cfgPath,
    JSON.stringify({
      runId: "env-cfg-run-01",
      taskId: "env-cfg-task",
      tracesDir: join(dir, "traces"),
      receiptsDir: join(dir, "receipts"),
      policy: makeSyntheticPolicy(),
      pricingCatalog: makeSyntheticCatalog(),
    }),
    "utf8"
  );

  const harness = createMockPiHarness({ models: STANDARD_MODELS });
  createRoutedHarnessExtension({ runtimeConfigPath: cfgPath })(harness.pi);
  const routeRes = await harness.virtualModels[0].route(
    { model: { provider: "routed", id: "auto" }, thinkingLevel: "low", reason: "user", messages: [] },
    harness.ctx
  );
  assert.equal(routeRes.model.id, "synth-beta-fast");
  assert.ok(existsSync(join(dir, "traces", "env-cfg-run-01.jsonl")));
});
