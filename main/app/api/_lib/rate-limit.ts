const windows = new Map<string, number[]>();

export type RateLimitResult =
  | { ok: true; remaining: number }
  | { ok: false; retryAfterSeconds: number };

export function checkSlidingWindowRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  now?: number;
}): RateLimitResult {
  const now = params.now ?? Date.now();
  const cutoff = now - params.windowMs;
  const existing = windows.get(params.key) ?? [];
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length >= params.limit) {
    const oldest = active[0];
    const retryAfterMs = Math.max(1000, oldest + params.windowMs - now);
    windows.set(params.key, active);
    return { ok: false, retryAfterSeconds: Math.ceil(retryAfterMs / 1000) };
  }

  active.push(now);
  windows.set(params.key, active);
  return { ok: true, remaining: params.limit - active.length };
}

export function resetRateLimitStore(): void {
  windows.clear();
}
