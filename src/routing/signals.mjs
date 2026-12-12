/**
 * Structured live-session signal tracker for policy-governed step-up and
 * step-down routing decisions.
 *
 * Distinguishes active stress signals from resolved historical counts, tracks
 * recency and cooldown turns since last switch, rejects untrusted natural-language
 * prompt sources, and never bypasses policy enforcement.
 *
 * @module routing/signals
 */

export const VALID_SIGNAL_EVENT_TYPES = Object.freeze([
  "command_failed",
  "command_succeeded",
  "tests_failed",
  "tests_passed",
  "file_region_edited",
  "no_progress_turn",
  "progress_recorded",
  "clean_turn",
]);

const UNTRUSTED_SOURCES = new Set([
  "untrusted_task_text",
  "task_text",
  "ticket_text",
  "prompt_injection",
  "raw_prompt",
  "user_prompt_text",
]);

/**
 * Create an isolated live-session signal tracker.
 *
 * @param {Object} [options]
 * @param {number} [options.initialTurnsSinceLastSwitch]
 */
export function createSignalTracker({ initialTurnsSinceLastSwitch = 0 } = {}) {
  if (!Number.isInteger(initialTurnsSinceLastSwitch) || initialTurnsSinceLastSwitch < 0) {
    throw new RangeError("initialTurnsSinceLastSwitch must be a non-negative integer.");
  }

  let activeFailedCommands = 0;
  let activeFailingTests = 0;
  let activeNoProgressTurns = 0;
  let cleanTurns = 0;
  let turnsSinceLastSwitch = initialTurnsSinceLastSwitch;
  let eventSeq = 0;

  /** @type {Map<string, number>} */
  const activeRegionEditCounts = new Map();

  const historical = {
    failedCommands: 0,
    succeededCommands: 0,
    failingTestEvents: 0,
    passedTestEvents: 0,
    regionEdits: 0,
    noProgressTurns: 0,
    progressEvents: 0,
    cleanTurns: 0,
  };

  /** @type {Record<string, { turnIndex: number | null, seq: number, timestampUtc: string }>} */
  const recency = {};

  function maxActiveRegionEdits() {
    let max = 0;
    for (const count of activeRegionEditCounts.values()) {
      if (count > max) max = count;
    }
    return max;
  }

  function hasAnyActiveFailure() {
    return activeFailedCommands > 0 || activeFailingTests > 0 || activeNoProgressTurns > 0;
  }

  /**
   * Snapshot active signals formatted directly for `EngineInput.liveSignals`
   * and `PolicyEvaluationContext.liveSignals`.
   *
   * @returns {import("../engines/interface.mjs").LiveSessionSignals}
   */
  function getLiveSignals() {
    return Object.freeze({
      failedCommands: activeFailedCommands,
      failingTests: activeFailingTests,
      repeatedRegionEdits: maxActiveRegionEdits(),
      turnsWithoutProgress: activeNoProgressTurns,
      cleanTurns,
    });
  }

  function getSummary({ repeatedEditThreshold = 3, stagnantTurnThreshold = 4 } = {}) {
    const activeNames = [];
    if (activeFailedCommands > 0) activeNames.push("failedCommands");
    if (activeFailingTests > 0) activeNames.push("failingTests");
    if (maxActiveRegionEdits() >= repeatedEditThreshold) activeNames.push("repeatedRegionEdits");
    if (activeNoProgressTurns >= stagnantTurnThreshold) activeNames.push("turnsWithoutProgress");

    const copiedRecency = {};
    for (const [k, v] of Object.entries(recency)) {
      copiedRecency[k] = Object.freeze({ ...v });
    }

    return Object.freeze({
      activeSignals: getLiveSignals(),
      activeStressCount: activeNames.length,
      activeStressNames: Object.freeze(activeNames),
      cleanTurns,
      turnsSinceLastSwitch,
      historicalTotals: Object.freeze({ ...historical }),
      recencyByEventType: Object.freeze(copiedRecency),
    });
  }

  return Object.freeze({
    getLiveSignals,
    getSummary,

    /**
     * Record a structured runtime signal event. Rejects events originating from
     * untrusted task/ticket text so prompt text cannot manufacture trusted signals.
     *
     * @param {Object} event
     * @param {string} event.type
     * @param {string} [event.source]
     * @param {number} [event.turnIndex]
     * @param {number} [event.count]
     * @param {string} [event.regionKey]
     * @param {string} [event.timestampUtc]
     */
    recordEvent(event) {
      if (!event || typeof event !== "object") {
        throw new TypeError("Signal event must be a non-null object.");
      }
      if (typeof event.type !== "string" || !VALID_SIGNAL_EVENT_TYPES.includes(event.type)) {
        throw new TypeError(`Unsupported signal event type '${String(event.type)}'.`);
      }

      if (event.source !== undefined && UNTRUSTED_SOURCES.has(String(event.source).toLowerCase())) {
        throw new TypeError(
          `Untrusted source '${event.source}' cannot manufacture trusted live-session signals.`
        );
      }

      const turnIndex =
        event.turnIndex === undefined ? null : Number.isInteger(event.turnIndex) ? event.turnIndex : null;
      const timestampUtc = event.timestampUtc ?? new Date().toISOString();
      eventSeq += 1;
      recency[event.type] = { turnIndex, seq: eventSeq, timestampUtc };

      switch (event.type) {
        case "command_failed": {
          const delta = event.count ?? 1;
          if (!Number.isInteger(delta) || delta < 1) {
            throw new RangeError("command_failed count must be a positive integer.");
          }
          activeFailedCommands += delta;
          historical.failedCommands += delta;
          cleanTurns = 0;
          break;
        }
        case "command_succeeded": {
          activeFailedCommands = 0;
          historical.succeededCommands += 1;
          break;
        }
        case "tests_failed": {
          const count = event.count ?? 1;
          if (!Number.isInteger(count) || count < 1) {
            throw new RangeError("tests_failed count must be a positive integer.");
          }
          activeFailingTests = count;
          historical.failingTestEvents += 1;
          cleanTurns = 0;
          break;
        }
        case "tests_passed": {
          activeFailingTests = 0;
          activeRegionEditCounts.clear();
          activeNoProgressTurns = 0;
          historical.passedTestEvents += 1;
          break;
        }
        case "file_region_edited": {
          const regionKey =
            typeof event.regionKey === "string" && event.regionKey.trim() !== ""
              ? event.regionKey.trim()
              : "default_region";
          const next = (activeRegionEditCounts.get(regionKey) ?? 0) + 1;
          activeRegionEditCounts.set(regionKey, next);
          historical.regionEdits += 1;
          break;
        }
        case "no_progress_turn": {
          activeNoProgressTurns += 1;
          historical.noProgressTurns += 1;
          cleanTurns = 0;
          break;
        }
        case "progress_recorded": {
          activeNoProgressTurns = 0;
          activeRegionEditCounts.clear();
          historical.progressEvents += 1;
          break;
        }
        case "clean_turn": {
          // Only accumulate clean streak when no active failure counters remain
          if (!hasAnyActiveFailure()) {
            cleanTurns += 1;
          } else {
            cleanTurns = 0;
          }
          historical.cleanTurns += 1;
          break;
        }
      }

      return getSummary();
    },

    /**
     * Advance between-turn cooldown tracking without mutating active signals.
     */
    advanceTurn() {
      turnsSinceLastSwitch += 1;
      return turnsSinceLastSwitch;
    },

    /**
     * Reset switch cooldown counter when an approved model/provider switch is selected.
     */
    recordSwitchOccurred() {
      turnsSinceLastSwitch = 0;
    },
  });
}
