import type { IncomingMessage, ServerResponse } from 'node:http';
import { applyCorsHeaders } from '../../../src/middlewares/cors';
import { applySecurityHeaders, enforceRateLimit } from '../../../src/middlewares/security';
import { fileService } from '../../../src/services/file.service';
import { readJsonBody } from '../../../src/utils/json-body.util';
import { handleApiError, sendError, sendSuccess } from '../../../src/utils/response';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (applyCorsHeaders(req, res)) return;

  try {
    enforceRateLimit(req);

    if (req.method !== 'POST') {
      sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed', 'Only POST is supported');
      return;
    }

    const body = await readJsonBody(req);
    const data = await fileService.generatePresignedUploadUrl(body);
    sendSuccess(res, 200, 'Presigned upload URL generated', data);
  } catch (err) {
    handleApiError(res, err, 'Failed to generate presigned URL');
  }
}
