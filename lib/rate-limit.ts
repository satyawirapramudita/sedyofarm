import type { NextRequest } from 'next/server';

interface RateBucket {
  count: number;
  resetAt: number;
}

declare global {
  var __sedyofarmRateBuckets: Map<string, RateBucket> | undefined;
}

const buckets = (global.__sedyofarmRateBuckets ??= new Map<string, RateBucket>());

/**
 * Extracts a best-effort client IP address from reverse-proxy headers (Vercel / Cloudflare / standard).
 */
export function getClientIp(req: NextRequest | Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) {
    const first = fwd.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

/**
 * Lightweight fixed-window rate limiter for API routes.
 * Protects auth, telemetry, and upload endpoints against automated abuse per instance.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  // Periodic cleanup to keep memory bounded
  if (buckets.size > 5000) {
    for (const [k, v] of buckets.entries()) {
      if (v.resetAt <= now) buckets.delete(k);
    }
  }

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: Math.max(0, limit - 1), retryAfterSeconds: Math.ceil(windowMs / 1000) };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}
