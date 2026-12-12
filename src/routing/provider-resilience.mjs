/** Provider failure classification and bounded in-process retry state. */
export function classifyProviderFailure(failure) {
  const status = Number(failure?.status ?? failure?.statusCode ?? failure?.message?.status ?? NaN);
  const code = String(failure?.code ?? failure?.message?.code ?? "").toLowerCase();
  const message = String(failure?.errorMessage ?? failure?.message?.errorMessage ?? failure?.message ?? failure ?? "");
  if (/abort|cancel/i.test(message) || code.includes("abort")) return { kind: "aborted", retryable: false, status, message };
  if ([401, 403].includes(status) || /auth|permission|invalid api key/i.test(message)) return { kind: "authorization", retryable: false, status, message };
  if (status === 429 || /rate.?limit|too many requests/i.test(message)) return { kind: "rate_limit", retryable: true, status: status || 429, message };
  if ([408, 500, 502, 503, 504, 529].includes(status) || /overload|temporar|timeout|unavailable|try again/i.test(message)) return { kind: "temporary", retryable: true, status, message };
  return { kind: "permanent", retryable: false, status, message };
}

export function createProviderResilience({ maxRetries = 2, baseBackoffMs = 1000, maxBackoffMs = 30_000, now = Date.now } = {}) {
  if (!Number.isInteger(maxRetries) || maxRetries < 0) throw new RangeError("maxRetries must be a non-negative integer.");
  const providers = new Map();
  function recordFailure(provider, failure) {
    const classification = classifyProviderFailure(failure);
    if (!classification.retryable) return Object.freeze({ ...classification, cooldownUntil: null, retryAfterMs: 0 });
    const previous = providers.get(provider) ?? { failures: 0, cooldownUntil: 0 };
    const failures = previous.failures + 1;
    const multiplier = classification.kind === "rate_limit" ? 2 ** (failures - 1) : 1;
    const cooldownMs = Math.min(maxBackoffMs, baseBackoffMs * multiplier);
    const cooldownUntil = now() + cooldownMs;
    providers.set(provider, { failures, cooldownUntil });
    return Object.freeze({ ...classification, failures, cooldownUntil, retryAfterMs: cooldownMs });
  }
  function recordSuccess(provider) { providers.delete(provider); }
  function isCoolingDown(provider) { return (providers.get(provider)?.cooldownUntil ?? 0) > now(); }
  function state(provider) { return Object.freeze({ ...(providers.get(provider) ?? { failures: 0, cooldownUntil: 0 }), coolingDown: isCoolingDown(provider) }); }
  function retryAllowed(attemptNumber, classification, cumulativeCostUsd) {
    return classification.retryable && attemptNumber < maxRetries && Number.isFinite(cumulativeCostUsd) && cumulativeCostUsd >= 0;
  }
  return Object.freeze({ recordFailure, recordSuccess, isCoolingDown, state, retryAllowed, maxRetries, baseBackoffMs, maxBackoffMs });
}

export async function waitForRetry(ms, signal) {
  if (signal?.aborted) throw signal.reason ?? new Error("Retry aborted.");
  if (ms <= 0) return;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(done, ms);
    function done() { signal?.removeEventListener("abort", abort); resolve(); }
    function abort() { clearTimeout(timer); signal?.removeEventListener("abort", abort); reject(signal.reason ?? new Error("Retry aborted.")); }
    signal?.addEventListener("abort", abort, { once: true });
  });
}
