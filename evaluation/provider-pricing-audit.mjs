import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

function isPositiveNumber(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function auditProviderPricingEvidence(evidence) {
  if (!evidence || typeof evidence !== "object") {
    return {
      status: "NOT_VERIFIED",
      reason: "No provider pricing evidence supplied.",
      actualSpendUsd: 0,
      actualProviderCalls: 0,
      distinctProviders: 0,
      inputRatio: null,
      outputRatio: null,
      inputThreeXMet: false,
      outputThreeXMet: false,
      cacheVerified: false,
      providers: [],
    };
  }

  if (!Array.isArray(evidence.providers)) {
    throw new TypeError("evidence.providers must be an array.");
  }

  const providers = evidence.providers.map((provider) => {
    if (!provider || typeof provider !== "object") {
      throw new TypeError("Each provider evidence row must be an object.");
    }
    for (const field of [
      "provider",
      "inputUsdPerMillion",
      "outputUsdPerMillion",
      "sourceUrl",
      "sourceAccessedUtc",
    ]) {
      if (provider[field] === undefined || provider[field] === null) {
        throw new TypeError(`Missing required provider evidence field '${field}'.`);
      }
    }
    if (!isPositiveNumber(provider.inputUsdPerMillion) || !isPositiveNumber(provider.outputUsdPerMillion)) {
      throw new TypeError("Provider input/output prices must be non-negative finite numbers.");
    }
    if (typeof provider.provider !== "string" || provider.provider.trim() === "") {
      throw new TypeError("Provider identity must be a non-empty string.");
    }
    if (typeof provider.sourceUrl !== "string" || !/^https?:\/\//i.test(provider.sourceUrl)) {
      throw new TypeError("Provider sourceUrl must be an HTTP(S) URL.");
    }
    if (Number.isNaN(Date.parse(provider.sourceAccessedUtc))) {
      throw new TypeError("sourceAccessedUtc must be a valid ISO timestamp.");
    }
  });

  const distinct = new Set(evidence.providers.map((p) => p.provider.trim())).size;
  const inputs = evidence.providers.map((p) => p.inputUsdPerMillion);
  const outputs = evidence.providers.map((p) => p.outputUsdPerMillion);
  const inputRatio =
    distinct >= 2 && Math.min(...inputs) > 0
      ? Math.max(...inputs) / Math.min(...inputs)
      : null;
  const outputRatio =
    distinct >= 2 && Math.min(...outputs) > 0
      ? Math.max(...outputs) / Math.min(...outputs)
      : null;
  const cacheVerified =
    evidence.providers.length >= 2 &&
    evidence.providers.every((p) =>
      isPositiveNumber(p.cacheReadUsdPerMillion) &&
      isPositiveNumber(p.cacheWriteUsdPerMillion) &&
      isPositiveNumber(p.cacheTtlSeconds)
    );
  const actualSpendUsd = evidence.actualSpendUsd ?? 0;
  const actualProviderCalls = evidence.actualProviderCalls ?? 0;

  if (!isPositiveNumber(actualSpendUsd) || actualSpendUsd !== 0) {
    throw new TypeError("actualSpendUsd must be present and equal to zero for zero-cost verification.");
  }
  if (!Number.isInteger(actualProviderCalls) || actualProviderCalls !== 0) {
    throw new TypeError("actualProviderCalls must be present and equal to zero for zero-cost verification.");
  }

  const inputThreeXMet = inputRatio !== null && inputRatio >= 3;
  const outputThreeXMet = outputRatio !== null && outputRatio >= 3;
  const complete = distinct >= 2 && inputThreeXMet && outputThreeXMet && cacheVerified;

  return {
    status: complete ? "REFERENCE_PRICING_VERIFIED" : "NOT_VERIFIED",
    actualSpendUsd,
    actualProviderCalls,
    distinctProviders: distinct,
    inputRatio,
    outputRatio,
    inputThreeXMet,
    outputThreeXMet,
    cacheVerified,
    providers: evidence.providers.map((p) => ({
      provider: p.provider,
      inputUsdPerMillion: p.inputUsdPerMillion,
      outputUsdPerMillion: p.outputUsdPerMillion,
      cacheReadUsdPerMillion: p.cacheReadUsdPerMillion ?? null,
      cacheWriteUsdPerMillion: p.cacheWriteUsdPerMillion ?? null,
      cacheTtlSeconds: p.cacheTtlSeconds ?? null,
      sourceUrl: p.sourceUrl,
      sourceAccessedUtc: p.sourceAccessedUtc,
    })),
  };
}

async function main() {
  const args = process.argv.slice(2);
  const inputIndex = args.indexOf("--input");
  const outIndex = args.indexOf("--out");
  let report;

  if (inputIndex >= 0) {
    const inputPath = args[inputIndex + 1];
    if (!inputPath) throw new TypeError("--input requires a file path.");
    report = auditProviderPricingEvidence(
      JSON.parse(await readFile(inputPath, "utf8"))
    );
  } else {
    report = auditProviderPricingEvidence(null);
  }

  const text = `${JSON.stringify(report, null, 2)}\n`;
  if (outIndex >= 0) {
    const outPath = args[outIndex + 1];
    if (!outPath) throw new TypeError("--out requires a file path.");
    const { writeFile, mkdir } = await import("node:fs/promises");
    const { dirname } = await import("node:path");
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, text, "utf8");
  }
  process.stdout.write(text);
  if (report.status !== "REFERENCE_PRICING_VERIFIED") process.exitCode = 2;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  await main();
}
