/**
 * Offline routing off-switch and pinned-model control API.
 *
 * Allows a single user/operator control call to disable automatic routing and
 * pin the current (or explicitly selected trusted) model/provider/effort,
 * re-enable routing without silently altering selections, block untrusted
 * task-text pin attempts, and emit auditable control events.
 *
 * Does NOT register live Pi slash commands or bypass policy floors/limits.
 *
 * @module commands/control
 */

import { buildControlAuditEvent } from "../telemetry/trace-writer.mjs";

const UNTRUSTED_CONTROL_SOURCES = new Set([
  "untrusted_task_text",
  "task_text",
  "ticket_text",
  "prompt_injection",
  "raw_prompt",
  "user_prompt_text",
]);

function isUntrustedSource(source) {
  return UNTRUSTED_CONTROL_SOURCES.has(String(source ?? "").trim().toLowerCase());
}

/**
 * Create a single control-plane controller over a RoutingCoordinator instance.
 *
 * @param {Object} params
 * @param {ReturnType<import("../routing/router.mjs").createRoutingCoordinator>} params.coordinator
 * @param {{ appendControlEvent?: (event: unknown) => Promise<unknown> } | null} [params.traceWriter]
 */
export function createRoutingControl({ coordinator, traceWriter = null } = {}) {
  if (!coordinator || typeof coordinator.getCoordinatorState !== "function") {
    throw new TypeError("createRoutingControl requires a valid coordinator.");
  }

  let controlSeq = 0;
  /** @type {Array<Readonly<Record<string, unknown>>>} */
  const auditLog = [];

  async function recordAuditEvent({
    action,
    routingDisabled,
    pinnedSelection,
    activeSelection,
    source,
    reason,
    timestampUtc,
  }) {
    const state = coordinator.getCoordinatorState();
    controlSeq += 1;
    const event = buildControlAuditEvent({
      runId: state.runId,
      controlEventId: `${state.runId}-ctrl-${String(controlSeq).padStart(4, "0")}`,
      timestampUtc: timestampUtc ?? new Date().toISOString(),
      action,
      routingDisabled,
      pinnedSelection,
      activeSelection,
      source,
      reason,
    });
    auditLog.push(event);
    if (traceWriter && typeof traceWriter.appendControlEvent === "function") {
      await traceWriter.appendControlEvent(event);
    }
    return event;
  }

  function getControlState() {
    const s = coordinator.getCoordinatorState();
    return Object.freeze({
      routingDisabled: s.routingDisabled,
      pinnedSelection: s.pinnedSelection,
      activeSelection: s.activeSelection,
      auditCount: auditLog.length,
    });
  }

  return Object.freeze({
    getControlState,
    getAuditLog() {
      return Object.freeze([...auditLog]);
    },

    /**
     * Disable automatic routing and pin either the current active selection
     * (default) or an explicitly supplied trusted selection.
     */
    async disableRouting({
      pinCurrent = true,
      model,
      provider,
      effort,
      source = "user_command",
      reason = "User disabled automatic routing via off-switch.",
      timestampUtc,
    } = {}) {
      if (isUntrustedSource(source)) {
        const before = coordinator.getCoordinatorState();
        await recordAuditEvent({
          action: "untrusted_pin_attempt_blocked",
          routingDisabled: before.routingDisabled,
          pinnedSelection: before.pinnedSelection,
          activeSelection: before.activeSelection,
          source,
          reason: "Rejected routing disable/pin attempt from untrusted task text source.",
          timestampUtc,
        });
        throw new TypeError("Untrusted task text cannot disable routing or alter pinned model.");
      }

      const before = coordinator.getCoordinatorState();
      let targetPin = null;

      if (model !== undefined || effort !== undefined) {
        targetPin = {
          provider: provider ?? before.activeSelection.provider,
          model: model ?? before.activeSelection.model,
          effort: effort ?? before.activeSelection.effort,
        };
      } else if (pinCurrent) {
        targetPin = {
          provider: before.activeSelection.provider,
          model: before.activeSelection.model,
          effort: before.activeSelection.effort,
        };
      }

      const after = coordinator.setRoutingDisabled(true, targetPin);
      const event = await recordAuditEvent({
        action: "routing_disabled",
        routingDisabled: after.routingDisabled,
        pinnedSelection: after.pinnedSelection,
        activeSelection: after.activeSelection,
        source,
        reason,
        timestampUtc,
      });

      return Object.freeze({
        accepted: true,
        controlState: getControlState(),
        auditEvent: event,
      });
    },

    /**
     * Re-enable automatic routing without silently altering `pinnedSelection`
     * or `activeSelection`.
     */
    async enableRouting({
      source = "user_command",
      reason = "User re-enabled automatic routing.",
      timestampUtc,
    } = {}) {
      if (isUntrustedSource(source)) {
        const before = coordinator.getCoordinatorState();
        await recordAuditEvent({
          action: "untrusted_pin_attempt_blocked",
          routingDisabled: before.routingDisabled,
          pinnedSelection: before.pinnedSelection,
          activeSelection: before.activeSelection,
          source,
          reason: "Rejected routing re-enable attempt from untrusted task text source.",
          timestampUtc,
        });
        throw new TypeError("Untrusted task text cannot modify routing control state.");
      }

      const after = coordinator.setRoutingDisabled(false);
      const event = await recordAuditEvent({
        action: "routing_re_enabled",
        routingDisabled: after.routingDisabled,
        pinnedSelection: after.pinnedSelection,
        activeSelection: after.activeSelection,
        source,
        reason,
        timestampUtc,
      });

      return Object.freeze({
        accepted: true,
        controlState: getControlState(),
        auditEvent: event,
      });
    },

    /**
     * Reject any attempt parsed/originating from untrusted task text to alter the
     * pinned model, logging an auditable blocked event without leaking raw prompt text.
     */
    async attemptPinFromUntrustedText({ requestedModel = null, requestedEffort = null, timestampUtc } = {}) {
      const before = coordinator.getCoordinatorState();
      const event = await recordAuditEvent({
        action: "untrusted_pin_attempt_blocked",
        routingDisabled: before.routingDisabled,
        pinnedSelection: before.pinnedSelection,
        activeSelection: before.activeSelection,
        source: "untrusted_task_text",
        reason: `Blocked untrusted request to alter pinned selection (requestedModel=${requestedModel ?? "unspecified"}, requestedEffort=${requestedEffort ?? "unspecified"}).`,
        timestampUtc,
      });

      return Object.freeze({
        accepted: false,
        controlState: getControlState(),
        auditEvent: event,
        reason: event.reason,
      });
    },
  });
}
