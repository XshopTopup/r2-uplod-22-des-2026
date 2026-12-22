import type { IncomingMessage, ServerResponse } from 'node:http';
import { applyCorsHeaders } from '../../../src/middlewares/cors';
import { applySecurityHeaders, enforceRateLimit } from '../../../src/middlewares/security';
import { fileService } from '../../../src/services/file.service';
import { AppError, handleApiError, sendError, sendSuccess } from '../../../src/utils/response';

function extractKeyFromRequest(req: IncomingMessage): string {
  const reqWithQuery = req as IncomingMessage & { query?: { key?: string | string[] } };
  const queryKey = reqWithQuery.query?.key;
  if (typeof queryKey === 'string' && queryKey.length > 0) {
    return queryKey;
  }
  if (Array.isArray(queryKey) && queryKey.length > 0) {
    return queryKey.join('/');
  }

  const rawUrl = req.url || '';
  const pathname = rawUrl.split('?')[0] || '';
  const marker = '/api/v1/files/';
  const idx = pathname.indexOf(marker);
  if (idx === -1) {
    throw new AppError(400, 'INVALID_KEY', 'Invalid object key', 'Object key is missing');
  }
  return pathname.slice(idx + marker.length);
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (applyCorsHeaders(req, res)) return;

  try {
    enforceRateLimit(req);

    const key = extractKeyFromRequest(req);

    if (req.method === 'GET') {
      const metadata = await fileService.getMetadata(key);
      sendSuccess(res, 200, 'File metadata retrieved', metadata);
      return;
    }

    if (req.method === 'DELETE') {
      const deleted = await fileService.deleteFile(key);
      sendSuccess(res, 200, 'File deleted successfully', deleted);
      return;
    }

    sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed', 'Only GET and DELETE are supported');
  } catch (err) {
    handleApiError(res, err, 'File operation failed');
  }
}
