/** Concrete Pi SDK caller for model-backed routing advice.
 *
 * It uses a fresh, in-memory session with all tools disabled. Import is lazy so
 * deterministic/offline operation does not require the Pi SDK at module load.
 */
export function buildDecisionPrompt(payload) {
  return [
    "Return only one JSON object with recommendedModel, recommendedEffort, confidence, reason and signalsUsed.",
    "Choose only from the supplied model and effort options. This recommendation is advisory; independent policy decides whether it may execute.",
    JSON.stringify({
      taskId: payload.taskId,
      turnIndex: payload.turnIndex,
      routingLevel: payload.routingLevel,
      allowedModels: payload.allowedModels,
      effortOrder: payload.effortOrder,
      currentModel: payload.currentModel,
      currentEffort: payload.currentEffort,
      touchedPaths: payload.touchedPaths,
      prefixTokens: payload.prefixTokens,
      msSinceLastCall: payload.msSinceLastCall,
      compactedSinceLastCall: payload.compactedSinceLastCall,
      liveSignals: payload.liveSignals,
      subtaskSpecSummary: payload.subtaskSpecSummary,
    }),
  ].join("\n");
}

export function createPiDecisionCaller({
  provider,
  model,
  effort = "low",
  cwd = process.cwd(),
  sdkLoader = () => import("@earendil-works/pi-coding-agent"),
  modelLoader = () => import("@earendil-works/pi-ai"),
  timeoutMs = 30_000,
} = {}) {
  if (!provider || !model) throw new TypeError("Pi decision caller requires an explicit provider and model.");
  return async (payload) => {
    const [sdk, piAi] = await Promise.all([sdkLoader(), modelLoader()]);
    const target = piAi.getModel(provider, model);
    if (!target) throw new Error(`Pi model catalog does not contain ${provider}/${model}.`);
    const { session } = await sdk.createAgentSession({
      cwd,
      model: target,
      thinkingLevel: effort,
      sessionManager: sdk.SessionManager.inMemory(),
      noTools: "all",
      tools: [],
    });
    const timer = setTimeout(() => session.abort().catch(() => {}), timeoutMs);
    try {
      await session.prompt(buildDecisionPrompt(payload));
      const messages = session.messages ?? [];
      const message = [...messages].reverse().find((entry) => entry?.role === "assistant");
      if (!message) throw new Error("Pi decision call returned no assistant message.");
      if (message.stopReason === "error" || message.stopReason === "aborted") {
        throw new Error(message.errorMessage ?? `Pi decision call ended with ${message.stopReason}.`);
      }
      const text = session.getLastAssistantText?.();
      if (typeof text !== "string" || !text.trim()) throw new Error("Pi decision call returned an incomplete response.");
      const parsed = JSON.parse(text);
      if (message.usage) Object.defineProperty(parsed, "_piUsage", { value: message.usage, enumerable: false });
      return parsed;
    } finally {
      clearTimeout(timer);
      session.dispose();
    }
  };
}
