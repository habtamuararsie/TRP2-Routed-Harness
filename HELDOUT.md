# Shared Held-Out Evaluation Tasks — The Routed Harness

**Status:** `NOT STARTED` (Template only — awaiting Friday draw of 20 official SWE-rebench tasks)

> **Strict Integrity Rule:** Do **not** invent, substitute, tune on, or modify tasks. After pushing the frozen tag on Friday, commit the exact 20 task IDs drawn by the tenx autograder unchanged as `HELDOUT.md`. Do not use retired SWE-bench Verified tasks.

---

## 1. Benchmark Provenance

- **Benchmark Suite:** SWE-rebench (newest task window via Harbor SWE-rebench dataset)
- **Expected Task Count:** 20 held-out tasks (Standalone PDF p. 18 / Combined p. 25)
- **Frozen Tag Reference:** `[TBD — Git tag pushed before draw]`
- **Draw Timestamp:** `[TBD — Friday draw]`
- **Integrity Check:** `[ ] Committed unchanged from official draw; no plugin/policy edits after draw`

---

## 2. Official Shared Held-Out Task List (20 Tasks)

| # | SWE-rebench Task / Instance ID | Repository | Config A Run Ref | Config B Run Ref | Config Best Run Ref |
|---|---|---|---|---|---|
| 1–20 | `[TBD — Populate unchanged upon Friday draw]` | — | `[ ]` | `[ ]` | `[ ]` |

---

## 3. Execution Parity Checklist

- [ ] All 20 held-out IDs run after the frozen tag date under identical Harbor / Docker constraints.
- [ ] Configurations `A`, `B`, and `Best` executed on all 20 IDs; tuning runs excluded from held-out reporting.
- [ ] Run outputs committed in `runs/` and `Best` JSONL decision traces committed in `traces/`.
