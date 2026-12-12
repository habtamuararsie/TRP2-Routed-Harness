/**
 * Unit tests for Increment 5: Append-only JSONL decision tracing, post-call
 * actual-usage events, secret/raw-field hygiene, and deterministic offline replay.
 *
 * Uses temporary directories (`mkdtemp` in OS temp dir) and synthetic fixtures
 * only. Generates zero artifacts under repo `traces/` and proves zero live
 * Pi, Harbor, or provider execution.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createDeterministicEngine } from "../src/engines/deterministic-engine.mjs";
import { createEngineInput } from "../src/engines/interface.mjs";
import { validatePolicyConfig } from "../src/policy/loader.mjs";
import { evaluateEngineWithPolicy } from "../src/policy/enforcer.mjs";
import {
  estimateSwitchEconomics,
  toPolicyEconomicsContext,
  validatePricingCatalog,
} from "../src/economics/estimator.mjs";
import {
  createContextTracker,
  getEconomicsContextSignals,
  prepareBetweenCallContext,
} from "../src/context/tracker.mjs";
import {
  buildActualUsageEvent,
  buildDecisionTraceRecord,
  createJsonlTraceWriter,
  TRACE_SCHEMA_VERSION,
} from "../src/telemetry/trace-writer.mjs";
import {
  readAndValidateTraceFile,
  replayTraceFile,
} from "../evaluation/replay.mjs";

async function makeTempDir(t) {
  const dir = await mkdtemp(join(tmpdir(), "trp2-trace-test-"));
  t.after(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  return dir;
}

function makeSyntheticPolicy(overrides = {}) {
  return validatePolicyConfig({
    version: "0.5.0-baseline-fixture",
    effortOrder: ["low", "medium", "high"],
    allowedModels: [
      {
        id: "synth-beta-fast",
        provider: "synth-provider-beta",
        tierRank: 1,
        allowedEfforts: ["low", "medium"],
        defaultLatencyMs: 600,
        estimatedCallCostUsd: 0.05,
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
    costCeilingUsdPerTask: 2.0,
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

function makeSyntheticCatalog() {
  return validatePricingCatalog({
    version: "0.5.0-synthetic",
    providers: {
      "synth-provider-alpha": { cacheTtlMs: 300_000, cacheWriteMultiplier: 1.25 },
      "synth-provider-beta": { cacheTtlMs: 60_000, cacheWriteMultiplier: 1.0 },
    },
    models: {
      "synth-alpha-strong": {
        provider: "synth-provider-alpha",
        inputPerMillionUsd: 4.0,
        cachedInputPerMillionUsd: 0.4,
        outputPerMillionUsd: 16.0,
      },
      "synth-beta-fast": {
        provider: "synth-provider-beta",
        inputPerMillionUsd: 1.0,
        cachedInputPerMillionUsd: 0.25,
        outputPerMillionUsd: 4.0,
      },
    },
  });
}

async function makeSampleDecision({
  runId = "run-001",
  decisionId = "dec-001",
  decisionSeq = 1,
  touchedPaths = ["src/utils.ts"],
  currentModel = "synth-beta-fast",
  currentEffort = "low",
  untrustedTaskText = undefined,
} = {}) {
  const policy = makeSyntheticPolicy();
  const catalog = makeSyntheticCatalog();
  const engine = createDeterministicEngine({
    fastModel: "synth-beta-fast",
    strongModel: "synth-alpha-strong",
  });
  const tracker = createContextTracker({
    model: currentModel,
    provider: currentModel === "synth-beta-fast" ? "synth-provider-beta" : "synth-provider-alpha",
  });
  const state = tracker.recordCallCompleted({ prefixTokens: 10_000 });
  const ctxSignals = getEconomicsContextSignals(state);

  const input = createEngineInput({
    taskId: "task-synth-1",
    turnIndex: decisionSeq - 1,
    routingLevel: "between_call",
    touchedPaths,
    currentModel,
    currentEffort,
    prefixTokens: 10_000,
    msSinceLastCall: 5_000,
    compactedSinceLastCall: ctxSignals.compactedSinceLastCall,
    liveSignals: { cleanTurns: 1 },
    untrustedTaskText,
  });

  const est = estimateSwitchEconomics({
    catalog,
    input: {
      currentModel,
      candidateModel: currentModel,
      prefixTokens: 10_000,
      expectedNewInputTokens: 500,
      expectedOutputTokens: 200,
      msSinceLastCall: 5_000,
      compactedSinceLastCall: ctxSignals.compactedSinceLastCall,
      hasPriorCallOnCurrentModel: ctxSignals.hasPriorCallOnCurrentModel,
    },
  });

  const policyContext = {
    touchedPaths: input.touchedPaths,
    currentModel,
    currentEffort,
    cumulativeCostUsd: 0.05,
    turnsSinceLastSwitch: 3,
    economics: toPolicyEconomicsContext(est),
    untrustedTaskText,
  };

  const { decisionResult } = await evaluateEngineWithPolicy({
    engine,
    input,
    policy,
    context: policyContext,
  });

  const betweenCtx = prepareBetweenCallContext({
    blocks: [
      { id: "m1", kind: "text", text: "Fix parser bug" },
      {
        id: "t1",
        kind: "thinking",
        originModel: "synth-beta-fast",
        originProvider: "synth-provider-beta",
        content: "Thought",
      },
    ],
    currentModel,
    currentProvider: "synth-provider-beta",
    targetModel: decisionResult.finalDecision.model ?? currentModel,
    targetProvider: decisionResult.finalDecision.provider ?? "synth-provider-beta",
    contextGeneration: state.contextGeneration,
  });

  return buildDecisionTraceRecord({
    runId,
    decisionId,
    decisionSeq,
    timestampUtc: "2026-12-09T12:00:00.000Z",
    engineVersion: "0.2.0",
    engineKind: engine.kind,
    engineInput: input,
    policyContext,
    decisionResult,
    activeProvider: "synth-provider-beta",
    proposedProvider: "synth-provider-beta",
    economicsEstimate: est,
    contextIntegrity: {
      contextGeneration: state.contextGeneration,
      compactedSinceLastCall: ctxSignals.compactedSinceLastCall,
      prefixAssumptionValid: state.prefixAssumptionValid,
      thinkingBlocksExcludedCount: betweenCtx.excludedThinkingBlocks.length,
      excludedThinkingBlocks: betweenCtx.excludedThinkingBlocks,
      reconstructedThinkingBlocks: betweenCtx.reconstructedThinkingBlocks,
      subtaskContextBoundary: null,
      prefixPurityAllowed: true,
    },
  });
}

test("1. valid decision record appends cleanly to run trace JSONL file", async (t) => {
  const dir = await makeTempDir(t);
  const writer = createJsonlTraceWriter({ runId: "run-001", tracesDir: dir });
  const record = await makeSampleDecision({ runId: "run-001", decisionId: "dec-001" });

  const written = await writer.appendDecision(record);
  assert.equal(written.decisionId, "dec-001");
  assert.ok(written.bytesWritten > 0);

  const loaded = await readAndValidateTraceFile(writer.filePath);
  assert.equal(loaded.runId, "run-001");
  assert.equal(loaded.decisions.length, 1);
  assert.equal(loaded.decisions[0].schemaVersion, TRACE_SCHEMA_VERSION);
  assert.equal(loaded.decisions[0].decisionId, "dec-001");
  assert.equal(loaded.decisions[0].engine.version, "0.2.0");
  assert.equal(loaded.decisions[0].economicsEstimate.isActualBilledUsage, false);
});

test("2. multiple decisions append sequentially to the same run file without overwriting", async (t) => {
  const dir = await makeTempDir(t);
  const writer = createJsonlTraceWriter({ runId: "run-002", tracesDir: dir });

  const d1 = await makeSampleDecision({ runId: "run-002", decisionId: "dec-001", decisionSeq: 1 });
  const d2 = await makeSampleDecision({
    runId: "run-002",
    decisionId: "dec-002",
    decisionSeq: 2,
    touchedPaths: ["payments/ledger.ts"],
  });

  await writer.appendDecision(d1);
  await writer.appendDecision(d2);

  // Duplicate decisionId must be rejected rather than duplicated or overwritten
  await assert.rejects(() => writer.appendDecision(d1), TypeError);

  const lines = (await readFile(writer.filePath, "utf8")).trim().split(/\r?\n/);
  assert.equal(lines.length, 2);
  assert.equal(JSON.parse(lines[0]).decisionId, "dec-001");
  assert.equal(JSON.parse(lines[1]).decisionId, "dec-002");
});

test("3. malformed decision records are rejected loudly before writing", async (t) => {
  const dir = await makeTempDir(t);
  const writer = createJsonlTraceWriter({ runId: "run-003", tracesDir: dir });

  await assert.rejects(() => writer.appendDecision(null), TypeError);
  await assert.rejects(() => writer.appendDecision({ eventType: "routing_decision" }), TypeError);

  const valid = await makeSampleDecision({ runId: "run-003", decisionId: "dec-001" });
  const wrongRun = { ...valid, runId: "other-run" };
  await assert.rejects(() => writer.appendDecision(wrongRun), TypeError);

  const forgedBilling = {
    ...valid,
    economicsEstimate: { ...valid.economicsEstimate, isActualBilledUsage: true },
  };
  await assert.rejects(() => writer.appendDecision(forgedBilling), TypeError);
});

test("4. actual usage is appended as a separate linked event supporting provider token formats", async (t) => {
  const dir = await makeTempDir(t);
  const writer = createJsonlTraceWriter({ runId: "run-004", tracesDir: dir });

  const d1 = await makeSampleDecision({ runId: "run-004", decisionId: "dec-001", decisionSeq: 1 });
  const d2 = await makeSampleDecision({ runId: "run-004", decisionId: "dec-002", decisionSeq: 2 });
  await writer.appendDecision(d1);
  await writer.appendDecision(d2);

  const inclusiveUsage = buildActualUsageEvent({
    runId: "run-004",
    usageEventId: "use-001",
    decisionId: "dec-001",
    timestampUtc: "2026-12-09T12:00:01.000Z",
    status: "recorded",
    actualProvider: "synth-provider-beta",
    actualModel: "synth-beta-fast",
    tokenAccountingMode: "total_includes_cache",
    inputTokens: 10_500,
    cachedInputTokens: 9_000,
    uncachedInputTokens: 1_500,
    cacheWriteTokens: 0,
    outputTokens: 200,
    reasoningTokens: 0,
    providerReportedCostUsd: 0.008,
    usageSource: "provider_reported",
    callOutcome: "success",
    latencyMs: 520,
  });

  const separateUsage = buildActualUsageEvent({
    runId: "run-004",
    usageEventId: "use-002",
    decisionId: "dec-002",
    timestampUtc: "2026-12-09T12:00:05.000Z",
    status: "recorded",
    actualProvider: "synth-provider-alpha",
    actualModel: "synth-alpha-strong",
    tokenAccountingMode: "uncached_separate",
    inputTokens: 500,
    cachedInputTokens: 9_000,
    uncachedInputTokens: 500,
    cacheWriteTokens: 1_000,
    outputTokens: 300,
    reasoningTokens: 450,
    providerReportedCostUsd: 0.015,
    usageSource: "provider_reported",
    callOutcome: "success",
    latencyMs: 1180,
  });

  await writer.appendActualUsage(inclusiveUsage);
  await writer.appendActualUsage(separateUsage);

  const loaded = await readAndValidateTraceFile(writer.filePath);
  assert.equal(loaded.decisions.length, 2);
  assert.equal(loaded.usageEvents.length, 2);
  assert.equal(loaded.usageEvents[0].decisionId, "dec-001");
  assert.equal(loaded.usageEvents[0].billingVerified, true);
  assert.equal(loaded.usageEvents[1].decisionId, "dec-002");

  // Contradictory token relationship under total_includes_cache must be rejected
  assert.throws(
    () =>
      buildActualUsageEvent({
        runId: "run-004",
        usageEventId: "use-bad",
        decisionId: "dec-001",
        status: "recorded",
        tokenAccountingMode: "total_includes_cache",
        inputTokens: 1_000,
        cachedInputTokens: 900,
        uncachedInputTokens: 500,
        providerReportedCostUsd: 0.01,
      }),
    RangeError
  );
});

test("5. original decision line remains byte-for-byte unchanged after actual usage is appended", async (t) => {
  const dir = await makeTempDir(t);
  const writer = createJsonlTraceWriter({ runId: "run-005", tracesDir: dir });

  const d1 = await makeSampleDecision({ runId: "run-005", decisionId: "dec-001" });
  await writer.appendDecision(d1);
  const beforeText = await readFile(writer.filePath, "utf8");

  const u1 = buildActualUsageEvent({
    runId: "run-005",
    usageEventId: "use-001",
    decisionId: "dec-001",
    status: "recorded",
    actualProvider: "synth-provider-beta",
    actualModel: "synth-beta-fast",
    outputTokens: 150,
    providerReportedCostUsd: 0.011,
    usageSource: "provider_reported",
    callOutcome: "success",
    latencyMs: 490,
  });
  await writer.appendActualUsage(u1);

  const afterText = await readFile(writer.filePath, "utf8");
  assert.equal(afterText.startsWith(beforeText), true);
  const lines = afterText.trim().split(/\r?\n/);
  assert.equal(lines.length, 2);
  assert.equal(`${lines[0]}\n`, beforeText);
});

test("6. missing actual usage stays explicitly unavailable and never substitutes estimated cost", async (t) => {
  const dir = await makeTempDir(t);
  const writer = createJsonlTraceWriter({ runId: "run-006", tracesDir: dir });
  const d1 = await makeSampleDecision({ runId: "run-006", decisionId: "dec-001" });
  await writer.appendDecision(d1);

  const unavailableUsage = buildActualUsageEvent({
    runId: "run-006",
    usageEventId: "use-unavail",
    decisionId: "dec-001",
    status: "unavailable",
    actualProvider: "synth-provider-beta",
    actualModel: "synth-beta-fast",
    providerReportedCostUsd: 0.99, // Must be nullified when status is unavailable
    callOutcome: "error",
    unavailableReason: "Provider omitted usage block after mid-stream failure.",
  });

  assert.equal(unavailableUsage.usageSource, "unavailable");
  assert.equal(unavailableUsage.providerReportedCostUsd, null);
  assert.equal(unavailableUsage.billingVerified, false);

  // Submitting an estimate disguised as actual usage must throw
  assert.throws(
    () =>
      buildActualUsageEvent({
        runId: "run-006",
        usageEventId: "use-fake",
        decisionId: "dec-001",
        status: "recorded",
        providerReportedCostUsd: d1.economicsEstimate.stayCostUsd,
        usageSource: /** @type {any} */ ("estimated"),
      }),
    TypeError
  );

  await writer.appendActualUsage(unavailableUsage);
  const loaded = await readAndValidateTraceFile(writer.filePath);
  assert.equal(loaded.usageEvents[0].providerReportedCostUsd, null);
  assert.equal(loaded.usageEvents[0].billingVerified, false);
});

test("7. secrets and prohibited raw fields are excluded or rejected", async (t) => {
  const dir = await makeTempDir(t);
  const writer = createJsonlTraceWriter({ runId: "run-007", tracesDir: dir });

  // Raw untrustedTaskText is stripped into boolean untrustedTextPresent (never stored verbatim)
  const secretPromptText =
    "SYNTHETIC_UNTRUSTED_TEST_TEXT Authorization: Bearer SYNTHETIC_TEST_VALUE_NOT_A_CREDENTIAL";
  const d1 = await makeSampleDecision({
    runId: "run-007",
    decisionId: "dec-001",
    touchedPaths: ["payments/card.ts"],
    untrustedTaskText: secretPromptText,
  });

  assert.equal(d1.engineInput.untrustedTextPresent, true);
  assert.equal("untrustedTaskText" in d1.engineInput, false);

  await writer.appendDecision(d1);
  const rawDisk = await readFile(writer.filePath, "utf8");
  assert.equal(rawDisk.includes("SYNTHETIC_UNTRUSTED_TEST_TEXT"), false);
  assert.equal(rawDisk.includes("SYNTHETIC_TEST_VALUE_NOT_A_CREDENTIAL"), false);

  // Direct injection of secrets or prohibited keys into trace writer must fail loudly
  await assert.rejects(
    () =>
      writer.appendDecision({
        ...d1,
        decisionId: "dec-secret",
        apiKey: "SYNTHETIC_TEST_VALUE_NOT_A_CREDENTIAL",
      }),
    TypeError
  );
  await assert.rejects(
    () =>
      writer.appendDecision({
        ...d1,
        decisionId: "dec-raw",
        decisionReason: "Failed with token sk-ant-TEST-FIXTURE-000000000000",
      }),
    TypeError
  );
});

test("8 & 9. replay reads, validates, and applies an alternative policy to recorded recommendations", async (t) => {
  const dir = await makeTempDir(t);
  const writer = createJsonlTraceWriter({ runId: "run-008", tracesDir: dir });

  // Turn 1: non-sensitive path auth/ is NOT floored in baseline policy (only payments/ is),
  // so baseline lets synth-beta-fast (tier 1) run.
  const d1 = await makeSampleDecision({
    runId: "run-008",
    decisionId: "dec-001",
    decisionSeq: 1,
    touchedPaths: ["auth/session.ts"],
    currentModel: "synth-beta-fast",
    currentEffort: "low",
  });
  const u1 = buildActualUsageEvent({
    runId: "run-008",
    usageEventId: "use-001",
    decisionId: "dec-001",
    status: "recorded",
    actualProvider: "synth-provider-beta",
    actualModel: "synth-beta-fast",
    outputTokens: 120,
    providerReportedCostUsd: 0.004,
    usageSource: "provider_reported",
  });
  await writer.appendDecision(d1);
  await writer.appendActualUsage(u1);

  // Alternative stricter policy adds an auth/ floor requiring tier 3 + high effort
  const stricterPolicy = makeSyntheticPolicy({
    version: "0.6.0-stricter-auth-floor",
    sensitivePathFloors: [
      { pathPrefix: "payments/", minTierRank: 3, minEffort: "high" },
      { pathPrefix: "auth/", minTierRank: 3, minEffort: "high" },
    ],
  });

  const replay = await replayTraceFile({
    tracePath: writer.filePath,
    alternativePolicy: stricterPolicy,
  });

  assert.equal(replay.replayMode, "policy_only_over_recorded_recommendations");
  assert.equal(replay.reranDecisionEngine, false);
  assert.equal(replay.calledExternalProvider, false);
  assert.equal(replay.replayedPolicyVersion, "0.6.0-stricter-auth-floor");
  assert.equal(replay.summary.totalDecisions, 1);
  assert.equal(replay.summary.changedDecisions, 1);
  assert.equal(replay.summary.modelChanges, 1);
  assert.equal(replay.summary.newlyAllowedSwitches, 1);
  assert.equal(replay.decisions[0].original.model, "synth-beta-fast");
  assert.equal(replay.decisions[0].replayed.model, "synth-alpha-strong");
  assert.equal(replay.decisions[0].replayed.effort, "high");
  assert.equal(replay.decisions[0].replayed.primaryRuleFired, "sensitive_path_floor_enforced");
  assert.equal(replay.summary.estimatedCostImpact.status, "estimated");
  assert.ok(replay.summary.estimatedCostImpact.totalUsdDelta > 0);
  assert.equal(replay.decisions[0].historicalUsageEvents.length, 1);
});

test("10 & 11. replay is strictly deterministic and never modifies the source trace file", async (t) => {
  const dir = await makeTempDir(t);
  const writer = createJsonlTraceWriter({ runId: "run-010", tracesDir: dir });

  const d1 = await makeSampleDecision({
    runId: "run-010",
    decisionId: "dec-001",
    decisionSeq: 1,
    touchedPaths: ["src/main.ts"],
  });
  const d2 = await makeSampleDecision({
    runId: "run-010",
    decisionId: "dec-002",
    decisionSeq: 2,
    touchedPaths: ["auth/token.ts"],
  });
  await writer.appendDecision(d1);
  await writer.appendDecision(d2);

  const originalContent = await readFile(writer.filePath, "utf8");
  const altPolicy = makeSyntheticPolicy({
    version: "0.6.0-alt",
    sensitivePathFloors: [
      { pathPrefix: "payments/", minTierRank: 3, minEffort: "high" },
      { pathPrefix: "auth/", minTierRank: 3, minEffort: "high" },
    ],
  });

  const firstReplay = await replayTraceFile({
    tracePath: writer.filePath,
    alternativePolicy: altPolicy,
  });
  const secondReplay = await replayTraceFile({
    tracePath: writer.filePath,
    alternativePolicy: altPolicy,
  });

  assert.deepEqual(firstReplay.summary, secondReplay.summary);
  assert.deepEqual(firstReplay.decisions, secondReplay.decisions);
  assert.equal(firstReplay.sourceTraceModified, false);

  const contentAfterReplay = await readFile(writer.filePath, "utf8");
  assert.equal(contentAfterReplay, originalContent);
});

test("12. broken event references and malformed JSONL are handled safely without modifying trace", async (t) => {
  const dir = await makeTempDir(t);

  // Case A: appending usage to non-existent decisionId fails
  const writer = createJsonlTraceWriter({ runId: "run-broken", tracesDir: dir });
  const d1 = await makeSampleDecision({ runId: "run-broken", decisionId: "dec-001" });
  await writer.appendDecision(d1);

  const orphanUsage = buildActualUsageEvent({
    runId: "run-broken",
    usageEventId: "use-orphan",
    decisionId: "dec-missing",
    status: "recorded",
    providerReportedCostUsd: 0.01,
  });
  await assert.rejects(() => writer.appendActualUsage(orphanUsage), TypeError);

  // Case B: malformed JSON line in trace rejected cleanly with line number
  const badJsonPath = join(dir, "bad-json.jsonl");
  await writeFile(badJsonPath, '{"not": "complete"\n', "utf8");
  await assert.rejects(() => readAndValidateTraceFile(badJsonPath), SyntaxError);

  // Case C: trace file containing actual_usage referencing missing decisionId rejected cleanly
  const brokenRefPath = join(dir, "broken-ref.jsonl");
  await writeFile(brokenRefPath, `${JSON.stringify(orphanUsage)}\n`, "utf8");
  await assert.rejects(() => replayTraceFile({
    tracePath: brokenRefPath,
    alternativePolicy: makeSyntheticPolicy(),
  }), TypeError);
});
