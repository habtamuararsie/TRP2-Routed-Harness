/**
 * Provider error classification: distinguishes transient vs permanent errors.
 *
 * Never invents provider availability, token usage, cost, or latency.
 * Classification is based on error message patterns and names.
 */

export function classifyProviderError(error) {
  const message = (error?.message ?? "").toLowerCase();
  const name = (error?.name ?? "").toLowerCase();

  // Transient errors - retryable
  const transientPatterns = [
    "timeout",
    "rate limit",
    "network error",
    "connection refused",
    "temporarily unavailable",
    "service unavailable",
    "overloaded",
    "internal error",
    "500 error",
    "502 error",
    "503 error",
    "504 error",
    "etrnodata",
    "etimedout",
    "eaddrinuse",
    "econnreset",
  ];

  // Permanent errors - not retryable
  const permanentPatterns = [
    "authentication",
    "unauthorized",
    "invalid api key",
    "invalid credentials",
    "forbidden",
    "401 error",
    "403 error",
    "model not found",
    "model deprecated",
    "model disabled",
    "quota exceeded",
    "billing issue",
    "payment required",
    "request forbidden",
  ];

  for (const pattern of transientPatterns) {
    if (message.includes(pattern) || name.includes(pattern)) {
      return { type: "transient", retryable: true, reason: `Transient error pattern: ${pattern}` };
    }
  }

  for (const pattern of permanentPatterns) {
    if (message.includes(pattern) || name.includes(pattern)) {
      return { type: "permanent", retryable: false, reason: `Permanent error pattern: ${pattern}` };
    }
  }

  // Default: unknown error, assume transient for safety
  return { type: "unknown", retryable: true, reason: "Unknown error assumed transient" };
}