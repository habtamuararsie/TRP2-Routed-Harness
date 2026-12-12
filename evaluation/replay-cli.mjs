import { access, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { replayTraceFile } from "./replay.mjs";
import { validatePolicyConfig } from "../src/policy/loader.mjs";

function arg(name) {
  const index = process.argv.indexOf(name);
  return index < 0 ? null : process.argv[index + 1] ?? null;
}

const tracePath = arg("--trace");
const policyPath = arg("--policy");
const outputPath = arg("--out");
if (!tracePath || !policyPath || !outputPath) {
  throw new Error("Usage: node evaluation/replay-cli.mjs --trace <run.jsonl> --policy <policy.json> --out <new-replay.json>");
}
const out = resolve(outputPath);
try {
  await access(out);
  throw new Error(`Refusing to overwrite existing replay output: ${out}`);
} catch (error) {
  if (error?.code !== "ENOENT") throw error;
}
const alternativePolicy = validatePolicyConfig(JSON.parse(await readFile(policyPath, "utf8")));
const report = await replayTraceFile({ tracePath, alternativePolicy });
await writeFile(out, `${JSON.stringify(report, null, 2)}\n`, { flag: "wx" });
process.stdout.write(`${JSON.stringify({ output: out, status: "REPLAY_WRITTEN", summary: report.summary }, null, 2)}\n`);
