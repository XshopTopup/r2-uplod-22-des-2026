import type { IncomingMessage, ServerResponse } from 'node:http';
import { getEnv } from '../../../src/config/env';
import { applyCorsHeaders } from '../../../src/middlewares/cors';
import { applySecurityHeaders, enforceRateLimit } from '../../../src/middlewares/security';
import { fileService } from '../../../src/services/file.service';
import type { ParsedMultipartFile } from '../../../src/types/file.types';
import { parseMultipartRequest } from '../../../src/utils/multipart.util';
import { AppError, handleApiError, sendError, sendSuccess } from '../../../src/utils/response';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (applyCorsHeaders(req, res)) return;

  try {
    enforceRateLimit(req);

    if (req.method !== 'POST') {
      sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed', 'Only POST is supported');
      return;
    }

    const env = getEnv();
    const { fields, files } = await parseMultipartRequest(req, {
      maxFileSize: env.MAX_FILE_SIZE,
      maxFiles: 1,
    });

    const targetFile = files.find((f: ParsedMultipartFile) => f.fieldName === 'file') ?? files[0];
    if (!targetFile) {
      throw new AppError(400, 'VALIDATION_ERROR', 'File upload failed', "Field 'file' is required");
    }

    const uploaded = await fileService.uploadSingle(targetFile, fields.folder || 'uploads');
    sendSuccess(res, 201, 'File uploaded successfully', uploaded);
  } catch (err) {
    handleApiError(res, err, 'File upload failed');
  }
}
