/**
 * Exponential backoff with jitter for retry logic.
 *
 * Implements bounded retries with exponential backoff and random jitter.
 * Never invents provider availability, token usage, cost, or latency.
 */

export function exponentialBackoffJitter({ attempt, baseMs = 1000, maxMs = 30_000, jitterFactor = 0.5 }) {
  if (attempt < 1) attempt = 1;
  if (baseMs < 0) baseMs = 0;
  if (maxMs <= baseMs) maxMs = baseMs * 2;

  // Exponential backoff: base * 2^(attempt-1)
  const calculatedDelay = baseMs * Math.pow(2, attempt - 1);

  // Apply jitter: random factor within [1 - jitterFactor, 1 + jitterFactor]
  const jitterRange = calculatedDelay * jitterFactor;
  const randomJitter = (Math.random() * 2 - 1) * jitterRange;
  const delayWithJitter = calculatedDelay + randomJitter;

  // Cap at maxMs
  const finalDelay = Math.min(Math.max(delayWithJitter, 0), maxMs);

  return Math.round(finalDelay);
}

export class ProviderCooldownManager {
  constructor({ cooldownMs = 30_000, now = Date.now } = {}) {
    this.cooldownMs = cooldownMs;
    this.now = now;
    this.cooldowns = new Map();
  }

  recordFailure(provider) {
    const key = String(provider);
    this.cooldowns.set(key, this.now() + this.cooldownMs);
  }

  recordSuccess(provider) {
    this.cooldowns.delete(String(provider));
  }

  isCoolingDown(provider) {
    const until = this.cooldowns.get(String(provider));
    if (!until) return false;
    if (until <= this.now()) {
      this.cooldowns.delete(String(provider));
      return false;
    }
    return true;
  }

  state(provider) {
    return Object.freeze({
      provider: String(provider),
      coolingDown: this.isCoolingDown(provider),
      cooldownUntil:
        this.cooldowns.get(String(provider)) ?? null,
    });
  }
}

/**
 * Bounded retry executor.
 * Executes a function with retries, exponential backoff, and jitter.
 *
 * @param {Object} params
 * @param {Function} params.fn - async function to execute
 * @param {number} [params.maxRetries=3] - Maximum number of retry attempts
 * @param {number} [params.baseMs=1000] - Base backoff interval in ms
 * @param {number} [params.maxMs=30000] - Maximum delay in ms
 * @param {number} [params.jitterFactor=0.5] - Jitter factor
 * @param {Function} [params.onRetry] - Called on each retry with { attempt, delay, error }
 * @returns {Promise<Object>} { success, result, attempts, lastError }
 */
export async function boundedRetryExecutor({
  fn,
  maxRetries = 3,
  baseMs = 1000,
  maxMs = 30_000,
  jitterFactor = 0.5,
  onRetry,
}) {
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const result = await fn();
      return { success: true, result, attempts: attempt };
    } catch (error) {
      lastError = error;

      if (attempt >= maxRetries) {
        break;
      }

      const delay = exponentialBackoffJitter({
        attempt,
        baseMs,
        maxMs,
        jitterFactor,
      });

      if (onRetry) {
        onRetry({ attempt, delay, error });
      }

      // Wait before retry
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  return { success: false, result: null, attempts: maxRetries, lastError };
}