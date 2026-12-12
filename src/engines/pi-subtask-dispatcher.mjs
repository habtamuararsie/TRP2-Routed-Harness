/**
 * Isolated Pi SDK dispatcher for explicitly requested routed subtasks.
 * A new in-memory session is created for every call; parent transcript/context
 * is never copied. This module is loaded only when /route subtask is invoked.
 */
export async function dispatchPiSubtask({ selection, cwd = process.cwd(), prompt, timeoutMs = 300_000 }) {
  if (!selection?.provider || !selection?.model || !selection?.effort) {
    throw new TypeError("A policy-approved provider, model, and effort are required.");
  }
  if (typeof prompt !== "string" || prompt.trim() === "") {
    throw new TypeError("A non-empty subtask prompt is required.");
  }

  const sdk = await import("@earendil-works/pi-coding-agent");
  if (typeof sdk.createAgentSession !== "function" || typeof sdk.ModelRuntime?.create !== "function") {
    throw new Error("Installed Pi SDK does not expose createAgentSession and ModelRuntime.create.");
  }
  if (typeof sdk.SessionManager?.inMemory !== "function") {
    throw new Error("Installed Pi SDK does not expose SessionManager.inMemory; refusing a persistent-context fallback.");
  }
  const modelRuntime = await sdk.ModelRuntime.create();
  const model = modelRuntime.getModel(selection.provider, selection.model);
  if (!model) throw new Error(`Pi model registry does not contain ${selection.provider}/${selection.model}.`);
  const available = await modelRuntime.getAvailable();
  if (!available.some((candidate) => candidate.provider === model.provider && candidate.id === model.id)) {
    throw new Error(`Pi model ${selection.provider}/${selection.model} is not authenticated and available.`);
  }

  const { session } = await sdk.createAgentSession({
    cwd,
    modelRuntime,
    model,
    thinkingLevel: selection.effort,
    sessionManager: sdk.SessionManager.inMemory(cwd),
  });
  const timeout = AbortSignal.timeout(timeoutMs);
  let timer;
  try {
    const promptPromise = session.prompt(prompt);
    await Promise.race([
      promptPromise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Pi subtask exceeded ${timeoutMs}ms.`)), timeoutMs);
        timeout.addEventListener("abort", () => reject(timeout.reason), { once: true });
      }),
    ]);
    const messages = Array.isArray(session.messages) ? session.messages : [];
    const assistantMessages = messages.filter((message) => message?.role === "assistant");
    const message = assistantMessages.at(-1) ?? null;
    if (!message || message.stopReason === "error" || message.stopReason === "aborted") {
      throw new Error(message?.errorMessage ?? "Pi subtask returned no successful assistant response.");
    }
    return Object.freeze({
      provider: message.provider ?? model.provider,
      model: message.model ?? model.id,
      thinkingLevel: message.thinkingLevel ?? session.thinkingLevel ?? selection.effort,
      message,
      transcript: messages,
      text: typeof session.getLastAssistantText === "function" ? session.getLastAssistantText() : null,
    });
  } finally {
    clearTimeout(timer);
    session.dispose();
  }
}
