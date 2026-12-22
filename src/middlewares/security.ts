import type { IncomingMessage, ServerResponse } from 'node:http';
import { getEnv } from '../config/env';
import { AppError } from '../utils/response';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

function getClientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0]?.trim() || 'unknown';
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function applySecurityHeaders(res: ServerResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
}

export function enforceRateLimit(req: IncomingMessage): void {
  const env = getEnv();
  const now = Date.now();
  const clientIp = getClientIp(req);

  // Opportunistic cleanup to bound memory inside warm invocation
  if (rateLimitStore.size > 5000) {
    for (const [key, value] of rateLimitStore.entries()) {
      if (value.resetAt <= now) {
        rateLimitStore.delete(key);
      }
    }
  }

  const current = rateLimitStore.get(clientIp);
  if (!current || current.resetAt <= now) {
    rateLimitStore.set(clientIp, {
      count: 1,
      resetAt: now + env.RATE_LIMIT_WINDOW_MS,
    });
    return;
  }

  current.count += 1;
  if (current.count > env.RATE_LIMIT_MAX_REQUESTS) {
    throw new AppError(
      429,
      'RATE_LIMIT_EXCEEDED',
      'Too many requests',
      'Rate limit exceeded. Please retry later.',
    );
  }
}

export function resetRateLimitForTest(): void {
  rateLimitStore.clear();
}
