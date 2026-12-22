import type { IncomingMessage, ServerResponse } from 'node:http';
import { getEnv } from '../../../src/config/env';
import { applyCorsHeaders } from '../../../src/middlewares/cors';
import { applySecurityHeaders, enforceRateLimit } from '../../../src/middlewares/security';
import { fileService } from '../../../src/services/file.service';
import type {
  MultipleUploadItemResult,
  MultipleUploadResponseData,
  ParsedMultipartFile,
} from '../../../src/types/file.types';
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
      maxFiles: env.MAX_FILES,
    });

    const targetFiles = files.filter(
      (f: ParsedMultipartFile) => f.fieldName === 'files' || f.fieldName === 'file',
    );
    if (targetFiles.length === 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Upload failed', "Field 'files' is required");
    }

    if (targetFiles.length > env.MAX_FILES) {
      throw new AppError(
        400,
        'TOO_MANY_FILES',
        'Upload failed',
        `Maximum allowed files per request is ${env.MAX_FILES}`,
      );
    }

    const folder = fields.folder || 'uploads';
    const settled = await Promise.allSettled(
      targetFiles.map((file: ParsedMultipartFile) => fileService.uploadSingle(file, folder)),
    );

    const results: MultipleUploadItemResult[] = settled.map(
      (item: PromiseSettledResult<Awaited<ReturnType<typeof fileService.uploadSingle>>>, index: number) => {
        const originalName = targetFiles[index]?.originalName || `file_${index}`;
        if (item.status === 'fulfilled') {
          return {
            index,
            originalName,
            success: true,
            data: item.value,
          };
        }

        if (item.reason instanceof AppError) {
          return {
            index,
            originalName,
            success: false,
            error: {
              code: item.reason.code,
              details: item.reason.details,
            },
          };
        }

        return {
          index,
          originalName,
          success: false,
          error: {
            code: 'UPLOAD_ERROR',
            details: 'Unable to upload file',
          },
        };
      },
    );

    const succeeded = results.filter((r) => r.success).length;
    const failed = results.length - succeeded;

    const payload: MultipleUploadResponseData = {
      total: results.length,
      succeeded,
      failed,
      results,
    };

    const statusCode = succeeded === 0 ? 400 : failed > 0 ? 207 : 201;
    sendSuccess(res, statusCode, 'Multiple upload processed', payload);
  } catch (err) {
    handleApiError(res, err, 'Multiple upload failed');
  }
}
