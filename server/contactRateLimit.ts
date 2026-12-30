const CONTACT_WINDOW_MS = 10 * 60 * 1000;
const CONTACT_MAX_ATTEMPTS = 5;
const attemptsByKey = new Map<string, number[]>();

/**
 * Best-effort per-process limiter for the public contact mutation.
 * A distributed limiter should replace this when the app runs on multiple instances.
 */
export function consumeContactRateLimit(key: string, now = Date.now()): boolean {
  const cutoff = now - CONTACT_WINDOW_MS;
  const recent = (attemptsByKey.get(key) ?? []).filter(timestamp => timestamp > cutoff);
  if (recent.length >= CONTACT_MAX_ATTEMPTS) {
    attemptsByKey.set(key, recent);
    return false;
  }
  recent.push(now);
  attemptsByKey.set(key, recent);
  return true;
}

export function resetContactRateLimitForTests(): void {
  attemptsByKey.clear();
}
