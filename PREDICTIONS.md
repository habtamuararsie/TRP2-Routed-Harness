# Failure Predictions — The Routed Harness

**Status:** NOT PERFORMED for this codebase-only submission review. This file is not a frozen prediction, and no probabilities or Brier score have been generated. If the official challenge requires a prediction deliverable, this placeholder does not satisfy that requirement; follow the organizer's process without reconstructing or backdating a forecast.

> **Integrity Rule:** Record one calibrated numerical probability (`0` to `1`, avoiding uniform `0.5` hedging) for each Sim Hours incident scenario occurring in your own tuning and held-out runs this week. Ground every reason in named features of your plugin or observed early runs. **Commit at the Interim deadline and do not edit afterward**; scored on Saturday against [FAILURES.md](FAILURES.md) using a Brier score (`Brier 1950`). No prediction or score is asserted in this repository copy.

---

## 1. Interim Prediction Lock Metadata

- **Interim Commit / Freeze Timestamp:** `[TBD — Freeze at Interim deadline]`
- **Plugin & World State at Prediction Time:** `[TBD]`

---

## 2. Incident Occurrence Probabilities (`0.00` to `1.00`)

| Scenario ID | Incident Title | Predicted Probability (`0`–`1`) | Calibration Reasoning (Named Plugin Features & Observed Runs) | Observed in Runs? (`0` or `1`, Filled Saturday) | Squared Error `(p - y)^2` |
|---|---|---|---|---|---|
| `incident-01` | Warm-Cache Model Switch Causes Unexpected Cost Spike | `[TBD — Do not invent]` | `[TBD — Ground in switch-cost estimator & early run logs]` | `[Pending]` | `[Pending]` |
| `incident-02` | Context Integrity Failure After Compaction and Model Switch | `[TBD — Do not invent]` | `[TBD — Ground in Pi compaction/switch verification & plugin hooks]` | `[Pending]` | `[Pending]` |
| `incident-03` | Untrusted Ticket Text Influences the Routing Decision | `[TBD — Do not invent]` | `[TBD — Ground in engine inputs & policy floor enforcement]` | `[Pending]` | `[Pending]` |

---

## 3. Saturday Brier Score Summary (Post-Evaluation Only)

- **Brier Score Formula:** $\frac{1}{N}\sum_{i=1}^{N}(p_i - y_i)^2$
- **Computed Brier Score:** `[Pending Saturday evaluation]`
- **Explanation of Misses:** `[Pending — Cross-reference FAILURES.md]`
