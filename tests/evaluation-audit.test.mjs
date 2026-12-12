import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  auditProviderPricingEvidence,
} from "../evaluation/provider-pricing-audit.mjs";
import { auditHeldoutDocument } from "../evaluation/heldout-audit.mjs";

test("provider pricing audit rejects missing evidence and never fabricates providers", () => {
  const report = auditProviderPricingEvidence(null);
  assert.equal(report.status, "NOT_VERIFIED");
  assert.equal(report.actualSpendUsd, 0);
  assert.equal(report.actualProviderCalls, 0);
  assert.deepEqual(report.providers, []);
});

test("provider pricing audit calculates independent 3x input/output ratios", () => {
  const report = auditProviderPricingEvidence({
    actualSpendUsd: 0,
    actualProviderCalls: 0,
    providers: [
      {
        provider: "provider-low",
        inputUsdPerMillion: 1,
        outputUsdPerMillion: 5,
        cacheReadUsdPerMillion: 0.1,
        cacheWriteUsdPerMillion: 1.25,
        cacheTtlSeconds: 300,
        sourceUrl: "https://example.invalid/low",
        sourceAccessedUtc: "2026-12-12T00:00:00Z",
      },
      {
        provider: "provider-high",
        inputUsdPerMillion: 3,
        outputUsdPerMillion: 15,
        cacheReadUsdPerMillion: 0.3,
        cacheWriteUsdPerMillion: 3.75,
        cacheTtlSeconds: 300,
        sourceUrl: "https://example.invalid/high",
        sourceAccessedUtc: "2026-12-12T00:00:00Z",
      },
    ],
  });
  assert.equal(report.status, "REFERENCE_PRICING_VERIFIED");
  assert.equal(report.inputRatio, 3);
  assert.equal(report.outputRatio, 3);
  assert.equal(report.cacheVerified, true);
});

test("held-out audit remains blocked for placeholder task IDs", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "trp2-heldout-audit-"));
  t.after(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  const filePath = join(dir, "HELDOUT.md");
  await writeFile(filePath, "# Held-out\n| 1–20 | [TBD — Populate unchanged upon Friday draw] |\n", "utf8");
  const report = await auditHeldoutDocument(filePath);
  assert.equal(report.status, "NOT_READY");
  assert.equal(report.taskRowCount, 0);
});
