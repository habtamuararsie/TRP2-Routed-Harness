/**
 * Offline unit/integration tests for Increment 7: `/route` explanation,
 * routing off-switch & pin controls, Config A comparison, and end-of-task receipts.
 *
 * Uses temporary trace directories and synthetic fixtures only. Does NOT test
 * live Pi command registration or live provider execution.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createDeterministicEngine } from "../src/engines/deterministic-engine.mjs";
import { createModelBackedEngine } from "../src/engines/model-backed-engine.mjs";
import { validatePolicyConfig } from "../src/policy/loader.mjs";
import { validatePricingCatalog } from "../src/economics/estimator.mjs";
import {
  buildActualUsageEvent,
  createJsonlTraceWriter,
} from "../src/telemetry/trace-writer.mjs";
import { readAndValidateTraceFile } from "../evaluation/replay.mjs";
import { createRoutingCoordinator, ROUTING_ACTIONS } from "../src/routing/router.mjs";
import { formatRouteExplanation } from "../src/commands/route-command.mjs";
import { createRoutingControl } from "../src/commands/control.mjs";
import { buildTaskReceipt, formatReceiptSummary } from "../src/commands/receipt.mjs";

async function makeTempDir(t) {
  const dir = await mkdtemp(join(tmpdir(), "trp2-cmd-test-"));
  t.after(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  return dir;
}

function makeSyntheticPolicy(overrides = {}) {
  return validatePolicyConfig({
    version: "0.7.0-cmd-fixture",
    effortOrder: ["low", "medium", "high"],
    allowedModels: [
      {
        id: "synth-beta-fast",
        provider: "synth-provider-beta",
        tierRank: 1,
        allowedEfforts: ["low", "medium"],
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
      { pathPrefix: "payments/", minTierRank: 3, minEffort: "high" },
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

function makeSyntheticCatalog(overrides = {}) {
  return validatePricingCatalog({
    version: "0.7.0-synthetic",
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
      ...(overrides.providers ?? {}),
    },
    models: {
      "synth-alpha-strong": {
        provider: "synth-provider-alpha",
        inputPerMillionUsd: 4.0,
        cachedInputPerMillionUsd: 0.4,
        outputPerMillionUsd: 16.0,
      },
      "synth-alpha-mid": {
        provider: "synth-provider-alpha",
        inputPerMillionUsd: 2.0,
        cachedInputPerMillionUsd: 0.2,
        outputPerMillionUsd: 8.0,
      },
      "synth-beta-fast": {
        provider: "synth-provider-beta",
        inputPerMillionUsd: 1.0,
        cachedInputPerMillionUsd: 0.25,
        outputPerMillionUsd: 4.0,
      },
      ...(overrides.models ?? {}),
    },
  });
}

test("1 & 4. /route explains a stay decision accurately and never claims offline execution", async (t) => {
  const dir = await makeTempDir(t);
  const traceWriter = createJsonlTraceWriter({ runId: "run-route-01", tracesDir: dir });

  const coordinator = createRoutingCoordinator({
    runId: "run-route-01",
    taskId: "task-r1",
    engine: createDeterministicEngine({
      fastModel: "synth-beta-fast",
      balancedModel: "synth-alpha-mid",
      strongModel: "synth-alpha-strong",
    }),
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    initialSelection: { provider: "synth-provider-beta", model: "synth-beta-fast", effort: "low" },
    traceWriter,
  });

  const decision = await coordinator.decide({
    turnIndex: 0,
    touchedPaths: ["src/helper.ts"],
    prefixTokens: 4_000,
    expectedNewInputTokens: 200,
    expectedOutputTokens: 100,
    msSinceLastCall: 5_000,
  });

  const explained = formatRouteExplanation({ decision });
  assert.equal(explained.available, true);
  assert.equal(explained.action, "STAY");
  assert.equal(explained.executed, false);
  assert.match(explained.summaryText, /synth-beta-fast/);
  assert.match(explained.summaryText, /policy_accepted/);
  assert.match(explained.summaryText, /ESTIMATE, not actual spend/);
  assert.match(explained.summaryText, /NOT executed yet/);
});

test("2 & 3. /route explains policy-denied switches and distinguishes estimated vs unknown economics", async (t) => {
  const dir = await makeTempDir(t);
  const traceWriter = createJsonlTraceWriter({ runId: "run-route-02", tracesDir: dir });

  const coordinator = createRoutingCoordinator({
    runId: "run-route-02",
    taskId: "task-r2",
    engine: createDeterministicEngine({
      fastModel: "synth-beta-fast",
      balancedModel: "synth-alpha-mid",
      strongModel: "synth-alpha-strong",
    }),
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    initialSelection: { provider: "synth-provider-alpha", model: "synth-alpha-strong", effort: "high" },
    traceWriter,
  });
  coordinator.contextTracker.recordCallCompleted({ prefixTokens: 20_000 });
  coordinator.signalTracker.recordEvent({ type: "tests_failed", source: "test_runner", count: 1, turnIndex: 1 });

  // Attempt step-down via model-backed engine while active test failure blocks it
  const denyingCoordinator = createRoutingCoordinator({
    runId: "run-route-02-deny",
    taskId: "task-r2",
    engine: createModelBackedEngine({
      fallbackModel: "synth-alpha-strong",
      async decisionCaller() {
        return { recommendedModel: "synth-beta-fast", recommendedEffort: "low", confidence: 0.7, reason: "Try cheaper model." };
      },
    }),
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    initialSelection: { provider: "synth-provider-alpha", model: "synth-alpha-strong", effort: "high" },
    traceWriter: createJsonlTraceWriter({ runId: "run-route-02-deny", tracesDir: dir }),
  });
  denyingCoordinator.contextTracker.recordCallCompleted({ prefixTokens: 20_000 });
  denyingCoordinator.signalTracker.recordEvent({ type: "tests_failed", source: "test_runner", count: 1, turnIndex: 1 });

  const deniedDecision = await denyingCoordinator.decide({
    turnIndex: 1,
    touchedPaths: ["src/calc.ts"],
    prefixTokens: 20_000,
    expectedNewInputTokens: 300,
    expectedOutputTokens: 200,
    msSinceLastCall: 5_000,
  });
  const deniedExp = formatRouteExplanation({ decision: deniedDecision });
  assert.equal(deniedExp.action, "DENY_SWITCH");
  assert.equal(deniedExp.economicsStatus, "estimated");
  assert.match(deniedExp.summaryText, /denied the proposed switch/);
  assert.match(deniedExp.summaryText, /step_down_blocked/);

  // Unknown economics (missing msSinceLastCall)
  const unknownDecision = await coordinator.decide({
    turnIndex: 1,
    touchedPaths: ["src/calc.ts"],
    prefixTokens: 20_000,
    msSinceLastCall: null,
  });
  const unknownExp = formatRouteExplanation({ decision: unknownDecision });
  assert.equal(unknownExp.economicsStatus, "unknown");
  assert.match(unknownExp.summaryText, /unknown \/ unavailable/);
  assert.match(unknownExp.summaryText, /no cost figure assumed/);
});

test("5, 6, 7, 8 & 9. off-switch pins current selection, blocks auto-switch, preserves selection on re-enable, respects floors & untrusted isolation, and is auditable", async (t) => {
  const dir = await makeTempDir(t);
  const traceWriter = createJsonlTraceWriter({ runId: "run-ctrl-05", tracesDir: dir });

  const advisorySwitchEngine = createModelBackedEngine({
    name: "eager-switcher",
    fallbackModel: "synth-alpha-mid",
    async decisionCaller() {
      return {
        recommendedModel: "synth-alpha-strong",
        recommendedEffort: "high",
        confidence: 0.95,
        reason: "Engine wants strongest tier.",
      };
    },
  });

  const coordinator = createRoutingCoordinator({
    runId: "run-ctrl-05",
    taskId: "task-ctrl",
    engine: advisorySwitchEngine,
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    initialSelection: { provider: "synth-provider-alpha", model: "synth-alpha-mid", effort: "medium" },
    traceWriter,
  });

  const control = createRoutingControl({ coordinator, traceWriter });

  // 5. Disable routing -> pins current active selection (synth-alpha-mid, medium)
  const disRes = await control.disableRouting({ timestampUtc: "2026-12-09T13:00:00.000Z" });
  assert.equal(disRes.controlState.routingDisabled, true);
  assert.equal(disRes.controlState.pinnedSelection.model, "synth-alpha-mid");
  assert.equal(disRes.controlState.pinnedSelection.effort, "medium");

  // 6. Routing-disabled decision cannot switch automatically on normal path even when engine asks for synth-alpha-strong
  const pinnedDec = await coordinator.decide({
    turnIndex: 0,
    touchedPaths: ["src/utils.ts"],
    prefixTokens: 2_000,
    msSinceLastCall: 2_000,
    timestampUtc: "2026-12-09T13:00:01.000Z",
  });
  assert.equal(pinnedDec.action, ROUTING_ACTIONS.ROUTING_DISABLED_PINNED);
  assert.equal(pinnedDec.finalSelection.model, "synth-alpha-mid");
  assert.equal(pinnedDec.finalSelection.effort, "medium");

  // Off-switch MUST NOT bypass sensitive-path policy floors
  const floorProtectedDec = await coordinator.decide({
    turnIndex: 1,
    touchedPaths: ["payments/ledger.ts"],
    prefixTokens: 2_000,
    msSinceLastCall: 2_000,
    timestampUtc: "2026-12-09T13:00:02.000Z",
  });
  assert.equal(floorProtectedDec.decisionResult.routingDisabled, true);
  assert.equal(floorProtectedDec.decisionResult.floorEnforced, true);
  assert.equal(floorProtectedDec.finalSelection.model, "synth-alpha-strong");
  assert.equal(floorProtectedDec.finalSelection.effort, "high");

  // 8. Untrusted task text cannot alter pinned model or disable state
  const untrustedRes = await control.attemptPinFromUntrustedText({
    requestedModel: "synth-beta-fast",
    requestedEffort: "low",
    timestampUtc: "2026-12-09T13:00:03.000Z",
  });
  assert.equal(untrustedRes.accepted, false);
  await assert.rejects(
    () => control.disableRouting({ source: "untrusted_task_text", model: "synth-beta-fast" }),
    TypeError
  );
  assert.equal(control.getControlState().pinnedSelection.model, "synth-alpha-mid");

  // 7. Re-enabling preserves pinned and active selection without silently changing them
  const beforeEnable = coordinator.getCoordinatorState();
  const reEnabled = await control.enableRouting({ timestampUtc: "2026-12-09T13:00:04.000Z" });
  assert.equal(reEnabled.controlState.routingDisabled, false);
  assert.deepEqual(reEnabled.controlState.pinnedSelection, beforeEnable.pinnedSelection);
  assert.deepEqual(reEnabled.controlState.activeSelection, beforeEnable.activeSelection);

  // 9. Control events persisted and validated cleanly in JSONL trace
  const loaded = await readAndValidateTraceFile(traceWriter.filePath);
  assert.equal(loaded.controlEvents.length, 4);
  assert.deepEqual(
    loaded.controlEvents.map((c) => c.action),
    [
      "routing_disabled",
      "untrusted_pin_attempt_blocked",
      "untrusted_pin_attempt_blocked",
      "routing_re_enabled",
    ]
  );
});

test("10, 11, 12, 13, 14, 15 & 16. end-of-task receipt aggregates actual usage honestly, computes cache hit rate & labelled Config A estimate only when complete, prevents double-counting, and is deterministic", async (t) => {
  const dir = await makeTempDir(t);
  const traceWriter = createJsonlTraceWriter({ runId: "run-rec-10", tracesDir: dir });

  const coordinator = createRoutingCoordinator({
    runId: "run-rec-10",
    taskId: "task-receipt",
    engine: createDeterministicEngine({
      fastModel: "synth-beta-fast",
      balancedModel: "synth-alpha-mid",
      strongModel: "synth-alpha-strong",
    }),
    policy: makeSyntheticPolicy(),
    pricingCatalog: makeSyntheticCatalog(),
    initialSelection: { provider: "synth-provider-beta", model: "synth-beta-fast", effort: "low" },
    traceWriter,
  });

  // Decision 1: routine stay on synth-beta-fast (estimate ~$0.015, actual will be $0.009)
  const d1 = await coordinator.decide({
    turnIndex: 0,
    touchedPaths: ["src/index.ts"],
    prefixTokens: 10_000,
    expectedNewInputTokens: 500,
    expectedOutputTokens: 200,
    msSinceLastCall: 5_000,
    timestampUtc: "2026-12-09T14:00:00.000Z",
  });
  coordinator.contextTracker.recordCallCompleted({ prefixTokens: 10_000 });

  // Decision 2: sensitive path payments/ switches to synth-alpha-strong
  const d2 = await coordinator.decide({
    turnIndex: 1,
    touchedPaths: ["payments/charge.ts"],
    prefixTokens: 10_000,
    expectedNewInputTokens: 500,
    expectedOutputTokens: 300,
    msSinceLastCall: 5_000,
    timestampUtc: "2026-12-09T14:00:05.000Z",
  });

  const u1 = buildActualUsageEvent({
    runId: "run-rec-10",
    usageEventId: "use-1",
    decisionId: d1.decisionId,
    timestampUtc: "2026-12-09T14:00:01.000Z",
    status: "recorded",
    actualProvider: "synth-provider-beta",
    actualModel: "synth-beta-fast",
    tokenAccountingMode: "total_includes_cache",
    inputTokens: 10_500,
    cachedInputTokens: 8_000,
    uncachedInputTokens: 2_500,
    cacheWriteTokens: 0,
    outputTokens: 200,
    reasoningTokens: 0,
    providerReportedCostUsd: 0.009,
    usageSource: "provider_reported",
    callOutcome: "success",
    latencyMs: 420,
  });

  const u2 = buildActualUsageEvent({
    runId: "run-rec-10",
    usageEventId: "use-2",
    decisionId: d2.decisionId,
    timestampUtc: "2026-12-09T14:00:06.000Z",
    status: "recorded",
    actualProvider: "synth-provider-alpha",
    actualModel: "synth-alpha-strong",
    tokenAccountingMode: "uncached_separate",
    inputTokens: 500,
    cachedInputTokens: 2_000,
    uncachedInputTokens: 500,
    cacheWriteTokens: 8_000,
    outputTokens: 300,
    reasoningTokens: 400,
    providerReportedCostUsd: 0.047,
    usageSource: "provider_reported",
    callOutcome: "success",
    latencyMs: 1100,
  });

  await traceWriter.appendActualUsage(u1);
  await traceWriter.appendActualUsage(u2);

  const loaded = await readAndValidateTraceFile(traceWriter.filePath);

  // Test 10, 11, 15, 16: complete receipt with duplicate IDs ignored, actual spend used, labelled Config A estimate, deterministic
  const receiptA = buildTaskReceipt({
    runId: "run-rec-10",
    taskId: "task-receipt",
    decisions: [...loaded.decisions, loaded.decisions[0]], // Duplicate identical decisionId must not double-count
    usageEvents: [...loaded.usageEvents, loaded.usageEvents[1]], // Duplicate identical usageEventId must not double-count
    pricingCatalog: makeSyntheticCatalog(),
    configAConfig: { modelId: "synth-alpha-strong", provider: "synth-provider-alpha", defaultEffort: "high" },
  });
  const receiptB = buildTaskReceipt({
    runId: "run-rec-10",
    taskId: "task-receipt",
    decisions: loaded.decisions,
    usageEvents: loaded.usageEvents,
    pricingCatalog: makeSyntheticCatalog(),
    configAConfig: { modelId: "synth-alpha-strong", provider: "synth-provider-alpha", defaultEffort: "high" },
  });

  assert.equal(receiptA.decisionsCount, 2);
  assert.equal(receiptA.duplicateDecisionsIgnored, 1);
  assert.equal(receiptA.duplicateUsageEventsIgnored, 1);
  assert.equal(receiptA.switches.modelSwitchesCount, 1);
  assert.equal(receiptA.switches.providerSwitchesCount, 1);
  assert.equal(receiptA.modelMix.length, 2);
  assert.equal(receiptA.providerReportedCost.status, "complete");
  assert.ok(Math.abs(receiptA.providerReportedCost.totalUsd - 0.056) < 1e-12); // Uses actual usage, NOT estimates
  assert.equal(receiptA.actualTokenUsage.cachedInputTokens.value, 10_000);
  assert.equal(receiptA.actualTokenUsage.cacheWriteTokens.value, 8_000);
  assert.equal(receiptA.cacheHitRate.status, "computed_from_actual_usage");
  assert.equal(receiptA.cacheHitRate.cachedInputTokens, 10_000);
  assert.equal(receiptA.cacheHitRate.totalInputTokens, 21_000);
  assert.equal(receiptA.configAEstimate.status, "estimated");
  assert.equal(receiptA.configAEstimate.isEstimate, true);
  assert.equal(receiptA.configAEstimate.isActualBilledUsage, false);
  assert.match(receiptA.configAEstimate.label, /ESTIMATE ONLY/);

  // Compare with identical deduplicated canonical inputs -> deepEqual
  const cleanReceiptA = {
    ...receiptA,
    duplicateDecisionsIgnored: 0,
    duplicateUsageEventsIgnored: 0,
  };
  assert.deepEqual(cleanReceiptA, receiptB);
  assert.match(formatReceiptSummary(receiptB), /ESTIMATE — pinned synth-alpha-strong/);

  // Conflicting duplicate usageEventId for same decisionId throws loudly
  const conflictingU1 = { ...u1, usageEventId: "use-1-dup-conflict" };
  assert.throws(
    () =>
      buildTaskReceipt({
        runId: "run-rec-10",
        taskId: "task-receipt",
        decisions: loaded.decisions,
        usageEvents: [u1, conflictingU1, u2],
      }),
    TypeError
  );

  // Test 12, 13, 14: missing/insufficient counters + incomplete Config A return explicit unknown without fabricated values
  const partialUsage2 = buildActualUsageEvent({
    runId: "run-rec-10",
    usageEventId: "use-2-partial",
    decisionId: d2.decisionId,
    status: "recorded",
    actualProvider: "synth-provider-alpha",
    actualModel: "synth-alpha-strong",
    cachedInputTokens: null, // Cache counters missing
    outputTokens: 300,
    providerReportedCostUsd: null, // Cost missing
    usageSource: "provider_partial",
  });

  const partialReceipt = buildTaskReceipt({
    runId: "run-rec-10",
    taskId: "task-receipt",
    decisions: loaded.decisions,
    usageEvents: [u1, partialUsage2],
    pricingCatalog: null,
    configAConfig: null,
  });

  assert.equal(partialReceipt.providerReportedCost.status, "partial");
  assert.equal(partialReceipt.providerReportedCost.totalUsd, null);
  assert.equal(partialReceipt.cacheHitRate.status, "unknown");
  assert.equal(partialReceipt.cacheHitRate.rate, null);
  assert.equal(partialReceipt.configAEstimate.status, "unknown");
  assert.equal(partialReceipt.configAEstimate.estimatedTotalCostUsd, null);

  // Missing usage entirely stays unavailable (never substituted by pre-call economics)
  const unavailU1 = buildActualUsageEvent({
    runId: "run-rec-10",
    usageEventId: "use-1-unavail",
    decisionId: d1.decisionId,
    status: "unavailable",
    callOutcome: "error",
    unavailableReason: "Provider timeout",
  });
  const unavailReceipt = buildTaskReceipt({
    runId: "run-rec-10",
    taskId: "task-receipt",
    decisions: loaded.decisions,
    usageEvents: [unavailU1],
  });
  assert.equal(unavailReceipt.providerReportedCost.status, "unavailable");
  assert.equal(unavailReceipt.providerReportedCost.totalUsd, null);
  assert.equal(unavailReceipt.unavailableOrFailedUsageRecords.length, 1);
  assert.deepEqual(unavailReceipt.completedCalls.decisionsWithoutUsageEvent, [d2.decisionId]);
});
