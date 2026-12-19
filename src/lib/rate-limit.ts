interface RateLimitEntry {
  timestamps: number[];
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

const globalForRateLimit = globalThis as unknown as {
  rateLimitStore?: Map<string, RateLimitEntry>;
  rateLimitLastCleanup?: number;
};

const store = globalForRateLimit.rateLimitStore ?? new Map<string, RateLimitEntry>();
globalForRateLimit.rateLimitStore = store;

const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
const MAX_WINDOW_MS = 60 * 60 * 1000;

export const RATE_LIMITS = {
  LOGIN: { limit: 10, windowMs: 15 * 60 * 1000 },
  REGISTER: { limit: 5, windowMs: 60 * 60 * 1000 },
  FAMILY_CREATE: { limit: 5, windowMs: 60 * 60 * 1000 },
  FAMILY_JOIN: { limit: 10, windowMs: 15 * 60 * 1000 },
  INVITE_ROTATE: { limit: 10, windowMs: 15 * 60 * 1000 },
  FAMILY_AI_KEY: { limit: 10, windowMs: 15 * 60 * 1000 },
  AI_HOURLY: { limit: 20, windowMs: 60 * 60 * 1000 },
  AI_BURST: { limit: 5, windowMs: 60 * 1000 },
} as const;

function cleanupExpired(now: number): void {
  const lastCleanup = globalForRateLimit.rateLimitLastCleanup ?? 0;
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) {
    return;
  }

  globalForRateLimit.rateLimitLastCleanup = now;
  for (const [key, entry] of store.entries()) {
    const valid = entry.timestamps.filter((ts) => now - ts < MAX_WINDOW_MS);
    if (valid.length === 0) {
      store.delete(key);
    } else {
      entry.timestamps = valid;
    }
  }
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) {
    return cfIp;
  }

  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const firstIp = xff.split(",")[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }

  return "unknown";
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now();
  cleanupExpired(now);

  const windowStart = now - windowMs;
  const entry = store.get(key) ?? { timestamps: [] };
  const recent = entry.timestamps.filter((ts) => ts > windowStart);

  if (recent.length >= limit) {
    const oldestInWindow = recent[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldestInWindow + windowMs - now) / 1000));
    entry.timestamps = recent;
    store.set(key, entry);
    return {
      allowed: false,
      retryAfterSeconds,
      remaining: 0,
    };
  }

  recent.push(now);
  entry.timestamps = recent;
  store.set(key, entry);

  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, limit - recent.length),
  };
}
