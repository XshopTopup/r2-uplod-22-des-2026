import type { IncomingMessage, ServerResponse } from 'node:http';
import { applyCorsHeaders } from '../../src/middlewares/cors';
import { applySecurityHeaders, enforceRateLimit } from '../../src/middlewares/security';
import { handleApiError, sendError, sendSuccess } from '../../src/utils/response';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (applyCorsHeaders(req, res)) return;

  try {
    enforceRateLimit(req);

    if (req.method !== 'GET') {
      sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed', 'Only GET is supported');
      return;
    }

    sendSuccess(res, 200, 'API is running', { status: 'healthy' });
  } catch (err) {
    handleApiError(res, err, 'Health check failed');
  }
}
