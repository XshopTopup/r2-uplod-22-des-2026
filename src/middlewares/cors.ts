import type { IncomingMessage, ServerResponse } from 'node:http';
import { getEnv } from '../config/env';

export function applyCorsHeaders(req: IncomingMessage, res: ServerResponse): boolean {
  const env = getEnv();
  const origin = req.headers.origin;
  const allowAll = env.CORS_ALLOWED_ORIGINS.trim() === '*';

  if (allowAll) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (origin) {
    const allowedList = env.CORS_ALLOWED_ORIGINS.split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (allowedList.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  res.setHeader('Access-Control-Max-Age', '86400');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }

  return false;
}
