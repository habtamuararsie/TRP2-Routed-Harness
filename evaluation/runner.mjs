/** Reproducible paired A/B/Best Harbor evaluation runner. */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CONFIGS = ["A", "B", "Best"];
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

export function validateEvaluationManifest(manifest, { reservedTaskIds = [] } = {}) {
  if (!manifest || typeof manifest !== "object" || !Array.isArray(manifest.tasks)) {
    throw new TypeError("Manifest must be an object with a tasks array.");
  }
  if (!new Set(["development", "official-heldout"]).has(manifest.classification)) {
    throw new TypeError("Manifest classification must be development or official-heldout.");
  }
  const ids = manifest.tasks.map((task) => typeof task === "string" ? task : task?.taskId);
  if (ids.some((id) => typeof id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(id) || id.includes(".."))) {
    throw new TypeError("Every task must have a safe, non-empty taskId.");
  }
  if (!Array.isArray(reservedTaskIds) || reservedTaskIds.some((id) => typeof id !== "string")) {
    throw new TypeError("reservedTaskIds must be an array of strings.");
  }
  if (new Set(ids).size !== ids.length) throw new TypeError("Manifest task IDs must be unique.");
  const reserved = new Set(reservedTaskIds);
  const overlap = ids.filter((id) => reserved.has(id));
  if (manifest.classification === "development" && overlap.length) throw new Error(`Refusing to use reserved held-out task IDs in development: ${overlap.join(", ")}`);
  if (manifest.classification === "development" && reserved.size === 0) {
    throw new Error("Development manifest requires an explicit reservedTaskIds list to protect held-out tasks.");
  }
  if (manifest.classification === "official-heldout") {
    if (ids.length !== 20) throw new Error(`Official held-out manifest must contain all 20 task IDs; received ${ids.length}.`);
    if (reserved.size !== 20 || ids.some((id) => !reserved.has(id))) {
      throw new Error("Official held-out run must match the separately frozen 20-ID reserved task set.");
    }
    const idsSha256 = sha256(`${ids.join("\n")}\n`);
    if (!manifest.provenance?.sourceArtifact ||
        !/^[a-f0-9]{64}$/i.test(manifest.provenance?.sourceArtifactSha256 ?? "") ||
        manifest.provenance?.taskIdsSha256 !== idsSha256) {
      throw new Error("Official held-out manifest requires source-artifact provenance and a verified ordered task-ID-list SHA-256.");
    }
  }
  if (!ids.length) throw new TypeError("Manifest must contain at least one task.");
  return Object.freeze({ ids: Object.freeze(ids), classification: manifest.classification });
}

async function walkJsonFiles(root) {
  const files = [];
  let entries;
  try { entries = await readdir(root, { withFileTypes: true }); } catch { return files; }
  for (const entry of entries) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) files.push(...await walkJsonFiles(path));
    else if (entry.isFile() && entry.name === "result.json") files.push(path);
  }
  return files;
}

async function walkFiles(root, suffix, files = []) {
  let entries;
  try { entries = await readdir(root, { withFileTypes: true }); } catch { return files; }
  for (const entry of entries) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) await walkFiles(path, suffix, files);
    else if (entry.isFile() && entry.name.endsWith(suffix)) files.push(path);
  }
  return files;
}

async function collectHarnessTrace(root) {
  const events = [];
  for (const path of await walkFiles(root, ".jsonl")) {
    const content = await readFile(path, "utf8");
    for (const line of content.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try { events.push({ path, ...JSON.parse(line) }); } catch { /* malformed lines are not measurements */ }
    }
  }
  const decisions = events.filter((event) => event.eventType === "routing_decision");
  const usages = events.filter((event) => event.eventType === "actual_usage");
  const receiptFiles = (await walkFiles(root, "-receipt.json")).concat(await walkFiles(root, "-receipt.txt"));
  return {
    traceFiles: [...new Set(events.map((event) => event.path))], receiptFiles, decisions, usages,
    modelSwitches: decisions.filter((event) => event.policyEvaluation?.switched === true).length,
    providerReportedCostUsd: usages.length && usages.every((event) => Number.isFinite(event.providerReportedCostUsd)) ? usages.reduce((sum, event) => sum + event.providerReportedCostUsd, 0) : null,
    inputTokens: usages.length && usages.every((event) => Number.isInteger(event.usage?.inputTokens)) ? usages.reduce((sum, event) => sum + event.usage.inputTokens, 0) : null,
    outputTokens: usages.length && usages.every((event) => Number.isInteger(event.usage?.outputTokens)) ? usages.reduce((sum, event) => sum + event.usage.outputTokens, 0) : null,
    cacheTokens: usages.length && usages.every((event) => Number.isInteger(event.usage?.cachedInputTokens)) ? usages.reduce((sum, event) => sum + event.usage.cachedInputTokens, 0) : null,
  };
}

function readTrialMetrics(result, path) {
  const verifier = result.verifier_result ?? {};
  const rewardValue = verifier.reward ?? verifier.rewards?.reward;
  const reward = typeof rewardValue === "number" && Number.isFinite(rewardValue) ? rewardValue : null;
  const agent = result.agent_result ?? {};
  const meta = agent.metadata ?? {};
  return {
    taskSuccess: reward === null ? null : reward >= 1,
    reward,
    provider: agent.provider ?? null,
    model: agent.model ?? null,
    inputTokens: Number.isFinite(agent.n_input_tokens) ? agent.n_input_tokens : null,
    outputTokens: Number.isFinite(agent.n_output_tokens) ? agent.n_output_tokens : null,
    cacheTokens: Number.isFinite(agent.n_cache_tokens) ? agent.n_cache_tokens : null,
    costUsd: Number.isFinite(agent.cost_usd) ? agent.cost_usd : null,
    latencyMs: Array.isArray(meta.api_request_times_msec) && meta.api_request_times_msec.length
      ? Math.round(meta.api_request_times_msec.reduce((sum, value) => sum + value, 0)) : null,
    failure: result.exception_info?.exception_type ?? (reward === null ? "verifier_reward_unavailable" : null),
    resultPath: path,
  };
}

export async function collectHarborMetrics(jobDir) {
  const resultFiles = await walkJsonFiles(jobDir);
  const metrics = [];
  for (const path of resultFiles) {
    try { metrics.push(readTrialMetrics(JSON.parse(await readFile(path, "utf8")), path)); }
    catch (error) { metrics.push({ taskSuccess: null, reward: null, failure: `invalid_result:${error.message}`, resultPath: path }); }
  }
  return metrics;
}

function runHarbor({ harbor, dataset, taskId, configPath, modelName, agentKwargs = {}, jobsDir, cwd }) {
  const args = ["run", "--dataset", dataset, "--agent", "evaluation.routed_pi_agent:RoutedPiAgent", "--task-name", taskId, "--jobs-dir", jobsDir];
  if (modelName) args.push("--model", modelName);
  if (configPath) args.push("--config", configPath);
  for (const [key, value] of Object.entries(agentKwargs)) args.push("--agent-kwarg", `${key}=${String(value)}`);
  return new Promise((resolveRun) => {
    const child = spawn(harbor, args, { cwd, shell: false, windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk) => { stdout += chunk; });
    child.stderr?.on("data", (chunk) => { stderr += chunk; });
    child.on("error", (error) => resolveRun({ exitCode: null, stdout, stderr: `${stderr}${error.message}` }));
    child.on("close", (exitCode) => resolveRun({ exitCode, stdout, stderr }));
  });
}

/**
 * Run the identical frozen task IDs under A, B, and Best. executeOne is
 * injectable for offline contract tests; production defaults to Harbor CLI.
 */
export async function runABBestEvaluation({
  manifest, reservedTaskIds, dataset, configs, outputDir, repositoryRoot = process.cwd(),
  harbor = "harbor", runId, executeOne = runHarbor,
}) {
  const { ids, classification } = validateEvaluationManifest(manifest, { reservedTaskIds });
  if (!dataset) throw new TypeError("A version-pinned Harbor dataset is required.");
  for (const name of CONFIGS) {
    if (!configs?.[name] || typeof configs[name] !== "object") throw new TypeError(`A runtime config object for ${name} is required.`);
  }
  const root = resolve(outputDir ?? join(repositoryRoot, "runs", runId ?? `ab-best-${Date.now()}`));
  await mkdir(dirname(root), { recursive: true });
  await mkdir(root, { recursive: false });
  const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
  await writeFile(join(root, "manifest.json"), manifestText, { flag: "wx" });
  const report = {
    schemaVersion: "trp2-evaluation-run-1.0.0", runId: runId ?? root.split(/[\\/]/).at(-1),
    createdAtUtc: new Date().toISOString(), classification, dataset, manifestSha256: sha256(manifestText),
    configSha256: {}, taskIds: ids, runs: [],
  };
  for (const name of CONFIGS) {
    const config = configs[name];
    const configPath = config.configPath ? resolve(repositoryRoot, config.configPath) : null;
    if (configPath) await readFile(configPath, "utf8");
    const agentKwargs = { ...(configs.runtimeFiles ?? {}), ...(config.agentKwargs ?? {}) };
    if (config.selection) {
      agentKwargs.initial_provider = config.selection.provider;
      agentKwargs.initial_model = config.selection.model;
      agentKwargs.initial_effort = config.selection.effort;
    }
    if (agentKwargs.policy_path) agentKwargs.policy_path = resolve(repositoryRoot, agentKwargs.policy_path);
    if (agentKwargs.pricing_path) agentKwargs.pricing_path = resolve(repositoryRoot, agentKwargs.pricing_path);
    const modelName = config.selection
      ? `${config.selection.provider}/${config.selection.model}`
      : "openai/gpt-6.2-sol";
    report.configSha256[name] = sha256(JSON.stringify({ config, agentKwargs, configText: configPath ? await readFile(configPath, "utf8") : null }));
    for (const taskId of ids) {
      const runDir = join(root, name, taskId);
      const jobsDir = join(runDir, "harbor-jobs");
      await mkdir(jobsDir, { recursive: true });
      const start = Date.now();
      const result = await executeOne({ configName: name, harbor, dataset, taskId, configPath, modelName, agentKwargs, jobsDir, cwd: repositoryRoot });
      const wallClockMs = Date.now() - start;
      const metrics = await collectHarborMetrics(jobsDir);
      const harnessTrace = await collectHarnessTrace(jobsDir);
      const harborMetric = metrics.length === 1 ? metrics[0] : null;
      const combinedMetrics = {
        taskSuccess: harborMetric?.taskSuccess ?? null,
        reward: harborMetric?.reward ?? null,
        provider: harnessTrace.usages.at(-1)?.actualProvider ?? harnessTrace.decisions.at(-1)?.finalDecision?.provider ?? harborMetric?.provider ?? null,
        model: harnessTrace.usages.at(-1)?.actualModel ?? harnessTrace.decisions.at(-1)?.finalDecision?.model ?? harborMetric?.model ?? null,
        inputTokens: harnessTrace.inputTokens ?? harborMetric?.inputTokens ?? null,
        outputTokens: harnessTrace.outputTokens ?? harborMetric?.outputTokens ?? null,
        cacheTokens: harnessTrace.cacheTokens ?? harborMetric?.cacheTokens ?? null,
        costUsd: harnessTrace.usages.length ? harnessTrace.providerReportedCostUsd : null,
        harborReportedCostUsd: harborMetric?.costUsd ?? null,
        latencyMs: harborMetric?.latencyMs ?? null,
        modelSwitches: harnessTrace.modelSwitches,
        failures: metrics.map((metric) => metric.failure).filter(Boolean),
        traces: harnessTrace.traceFiles,
        receipts: harnessTrace.receiptFiles,
        resultFiles: metrics.map((metric) => metric.resultPath),
      };
      await writeFile(join(runDir, "stdout.log"), result.stdout ?? "", { flag: "wx" });
      await writeFile(join(runDir, "stderr.log"), result.stderr ?? "", { flag: "wx" });
      await writeFile(join(runDir, "execution.json"), `${JSON.stringify({ exitCode: result.exitCode, wallClockMs, harborMetrics: metrics, metrics: combinedMetrics }, null, 2)}\n`, { flag: "wx" });
      report.runs.push({ config: name, taskId, exitCode: result.exitCode, wallClockMs, harborMetrics: metrics, metrics: combinedMetrics });
    }
  }
  const aggregate = Object.fromEntries(CONFIGS.map((name) => {
    const rows = report.runs.filter((row) => row.config === name);
    const successes = rows.filter((row) => row.metrics.taskSuccess === true).length;
    const knownRewards = rows.map((row) => row.metrics.reward).filter(Number.isFinite);
    const knownCosts = rows.map((row) => row.metrics.costUsd).filter(Number.isFinite);
    return [name, {
      tasks: rows.length,
      successCount: successes,
      successRate: rows.length ? successes / rows.length : null,
      meanReward: knownRewards.length ? knownRewards.reduce((a, b) => a + b, 0) / knownRewards.length : null,
      totalProviderReportedCostUsd: knownCosts.length ? knownCosts.reduce((a, b) => a + b, 0) : null,
      providerCostCoverage: `${knownCosts.length}/${rows.length}`,
    }];
  }));
  report.aggregate = aggregate;
  report.status = report.runs.every((row) => row.exitCode === 0 && row.metrics.taskSuccess !== null)
    ? "RESULTS_COLLECTED" : "INCOMPLETE_RESULTS";
  await writeFile(join(root, "report.json"), `${JSON.stringify(report, null, 2)}\n`, { flag: "wx" });
  await writeFile(join(root, "comparison.md"), renderComparison(report), { flag: "wx" });
  return Object.freeze({ root, report });
}

function renderComparison(report) {
  const lines = ["# A/B/Best Evaluation", "", `Run: ${report.runId}`, `Dataset: ${report.dataset}`, `Tasks: ${report.taskIds.length}`, `Status: ${report.status}`, "", "| Config | Successes | Rate | Mean reward | Provider-reported cost USD | Cost coverage |", "|---|---:|---:|---:|---:|---:|"];
  for (const name of CONFIGS) {
    const row = report.aggregate[name];
    lines.push(`| ${name} | ${row.successCount}/${row.tasks} | ${row.successRate ?? "unknown"} | ${row.meanReward ?? "unknown"} | ${row.totalProviderReportedCostUsd ?? "unknown"} | ${row.providerCostCoverage} |`);
  }
  lines.push("", "All values come from Harbor result.json files. Missing values remain unknown; runner wall time is recorded per task/config. Inspect report.json and each execution.json for failures and raw outputs.", "");
  return lines.join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  const value = (key) => { const index = args.indexOf(key); return index >= 0 ? args[index + 1] : null; };
  const manifestPath = value("--manifest");
  const reservedPath = value("--reserved");
  const configPath = value("--configs");
  if (!manifestPath || !reservedPath || !configPath || !value("--dataset")) {
    throw new Error("Usage: node evaluation/runner.mjs --manifest <manifest.json> --reserved <reserved-ids.json> --configs <A-B-Best.json> --dataset <dataset@version> [--output <new-directory>]");
  }
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const reserved = JSON.parse(await readFile(reservedPath, "utf8"));
  const configs = JSON.parse(await readFile(configPath, "utf8"));
  const { root, report } = await runABBestEvaluation({ manifest, reservedTaskIds: reserved.taskIds, dataset: value("--dataset"), configs, outputDir: value("--output") ?? undefined });
  process.stdout.write(`${JSON.stringify({ root, status: report.status, aggregate: report.aggregate }, null, 2)}\n`);
  if (report.status !== "RESULTS_COLLECTED") process.exitCode = 2;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) await main();
