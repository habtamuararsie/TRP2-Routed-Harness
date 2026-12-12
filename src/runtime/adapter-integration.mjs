/**
 * Runtime adapter integration.
 * Connects the runtime adapter to the existing subtask dispatcher and routing policy.
 */

import { createRoutingCoordinator } from "../routing/router.mjs";
import { createJsonlTraceWriter } from "../telemetry/trace-writer.mjs";
import { estimateSwitchEconomics } from "../economics/estimator.mjs";
import { enforceBudgetBeforeDispatch, enforceLatencyLimit } from "../resilience/model-eligibility.mjs";
import { classifyProviderError, selectAlternateModel } from "../resilience/provider-resilience.mjs";
import { ROUTING_ACTIONS } from "../routing/router.mjs";

export { ROUTING_ACTIONS };