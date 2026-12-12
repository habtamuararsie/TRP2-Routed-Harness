import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { runABBestEvaluation, validateEvaluationManifest } from "../evaluation/runner.mjs";
import { loadPolicyFile } from "../src/policy/loader.mjs";
import { validatePricingCatalog } from "../src/economics/estimator.mjs";

test("versioned production policy and reference pricing catalog validate", async () => {
  const policy = await loadPolicyFile("policy/policy.json");
  const pricing = validatePricingCatalog(JSON.parse(await readFile("policy/pricing-catalog.json", "utf8")));
  assert.equal(policy.version, "trp2-policy-1.0.0");
  assert.equal(policy.allowedModels.length, 3);
  assert.equal(pricing.models["claude-opus-5-5"].inputPerMillionUsd, 4);
  assert.equal(pricing.models["gpt-6.2-sol"].cacheWritePerMillionUsd, 2.5);
  assert.equal(pricing.models["claude-haiku-5-5"].longContextRates.inputPerMillionUsd, 0.5);
  assert.equal(pricing.providers.anthropic.cacheTtlMs, 5 * 60 * 1000);
  assert.equal(pricing.providers.openai.cacheTtlMs, 30 * 60 * 1000);
});

test("evaluation manifests protect reserved task IDs and require all official held-out IDs", () => {
  assert.throws(() => validateEvaluationManifest({
    classification: "development", tasks: [{ taskId: "held-1" }],
  }, { reservedTaskIds: ["held-1"] }), /reserved held-out/);
  assert.throws(() => validateEvaluationManifest({
    classification: "official-heldout", tasks: [{ taskId: "held-1" }],
    provenance: { source: "organizer", sha256: "a".repeat(64) },
  }, { reservedTaskIds: ["held-1"] }), /all 20 task IDs/);
  assert.throws(() => validateEvaluationManifest({
    classification: "development", tasks: [{ taskId: "dev-1" }],
  }), /explicit reservedTaskIds/);
  const ids = Array.from({ length: 20 }, (_, index) => `held-${String(index + 1).padStart(2, "0")}`);
  const idsSha256 = createHash("sha256").update(`${ids.join("\n")}\n`).digest("hex");
  assert.equal(validateEvaluationManifest({
    classification: "official-heldout", tasks: ids.map((taskId) => ({ taskId })),
    provenance: { sourceArtifact: "organizer task-list", sourceArtifactSha256: "b".repeat(64), taskIdsSha256: idsSha256 },
  }, { reservedTaskIds: ids }).ids.length, 20);
});

test("A/B/Best runner executes the same development IDs and aggregates Harbor evidence", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "trp2-evaluation-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const manifest = { classification: "development", tasks: [{ taskId: "dev-one" }, { taskId: "dev-two" }] };
  const configs = {
    runtimeFiles: { policy_path: "policy/policy.json", pricing_path: "policy/pricing-catalog.json" },
    A: { selection: { provider: "anthropic", model: "claude-opus-5-5", effort: "medium" }, agentKwargs: { routing_disabled: true, auto_select_virtual_model: true } },
    B: { selection: { provider: "anthropic", model: "claude-haiku-5-5", effort: "medium" }, agentKwargs: { routing_disabled: true, auto_select_virtual_model: true } },
    Best: { agentKwargs: { engine_kind: "deterministic", routing_disabled: false, auto_select_virtual_model: true } },
  };
  let calls = 0;
  const outputDir = join(root, "run");
  const { report } = await runABBestEvaluation({
    manifest, reservedTaskIds: ["held-one"], dataset: "example/swe@1", configs, outputDir,
    repositoryRoot: process.cwd(),
    executeOne: async ({ configName, taskId, modelName, jobsDir, agentKwargs }) => {
      calls += 1;
      if (configName === "A") assert.equal(modelName, "anthropic/claude-opus-5-5");
      if (configName === "B") assert.equal(modelName, "anthropic/claude-haiku-5-5");
      if (configName === "Best") assert.equal(modelName, "openai/gpt-6.2-sol");
      assert.ok(agentKwargs.policy_path.endsWith("policy\\policy.json") || agentKwargs.policy_path.endsWith("policy/policy.json"));
      assert.equal(agentKwargs.auto_select_virtual_model, true);
      if (configName === "A") {
        assert.equal(agentKwargs.routing_disabled, true);
        assert.equal(agentKwargs.initial_model, "claude-opus-5-5");
      }
      if (configName === "B") assert.equal(agentKwargs.initial_model, "claude-haiku-5-5");
      if (configName === "Best") assert.equal(agentKwargs.routing_disabled, false);
      await mkdir(join(jobsDir, "trial"), { recursive: true });
      await writeFile(join(jobsDir, "trial", "result.json"), JSON.stringify({
        task_name: taskId,
        agent_result: { n_input_tokens: 100, n_output_tokens: 50, n_cache_tokens: 20, cost_usd: 0.01 },
        verifier_result: { reward: 1 },
      }));
      return { exitCode: 0, stdout: "actual fake adapter output", stderr: "" };
    },
  });
  assert.equal(calls, 6);
  assert.deepEqual(report.runs.map((row) => row.taskId), ["dev-one", "dev-two", "dev-one", "dev-two", "dev-one", "dev-two"]);
  assert.equal(report.status, "RESULTS_COLLECTED");
  assert.equal(report.aggregate.A.successRate, 1);
  assert.equal(report.aggregate.B.totalProviderReportedCostUsd, null);
  assert.equal(report.runs[2].metrics.costUsd, null);
  assert.equal(report.runs[2].metrics.harborReportedCostUsd, 0.01);
  assert.equal((await readFile(join(outputDir, "report.json"), "utf8")).includes("RESULTS_COLLECTED"), true);
});
