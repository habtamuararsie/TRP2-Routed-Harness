import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export async function auditHeldoutDocument(filePath) {
  const text = await readFile(filePath, "utf8");
  const taskRows = [...text.matchAll(/^\|\s*(\d{1,2}|[1-9]\d*)\s*\|/gm)]
    .map((match) => Number(match[1]));
  const uniqueIds = new Set(taskRows);
  const placeholders = /\[TBD[^\]]*\]|\[ \]|—/i.test(text);
  const tableHasNoPlaceholders =
    !text.includes("[TBD — Populate unchanged upon Friday draw]");
  return {
    status:
      uniqueIds.size === 20 &&
      !placeholders &&
      tableHasNoPlaceholders
        ? "HELDOUT_READY_FOR_FREEZE"
        : "NOT_READY",
    taskRowCount: uniqueIds.size,
    placeholdersPresent: placeholders,
    exactRowsNotVerified: true,
  };
}

async function main() {
  const filePath = process.argv[2] ?? "HELDOUT.md";
  const report = await auditHeldoutDocument(filePath);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (report.status !== "HELDOUT_READY_FOR_FREEZE") process.exitCode = 2;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  await main();
}
