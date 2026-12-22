import type { IncomingMessage } from 'node:http';
import Busboy from 'busboy';
import type { ParsedMultipartFile } from '../types/file.types';
import { AppError } from './response';

export interface ParsedMultipartResult {
  fields: Record<string, string>;
  files: ParsedMultipartFile[];
}

export function parseMultipartRequest(
  req: IncomingMessage,
  options: { maxFileSize: number; maxFiles: number },
): Promise<ParsedMultipartResult> {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    return Promise.reject(
      new AppError(
        400,
        'VALIDATION_ERROR',
        'Invalid content type',
        'Request must use multipart/form-data',
      ),
    );
  }

  return new Promise((resolve, reject) => {
    const fields: Record<string, string> = {};
    const files: ParsedMultipartFile[] = [];
    let settled = false;

    const fail = (err: AppError) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const busboy = Busboy({
      headers: req.headers,
      limits: {
        fileSize: options.maxFileSize,
        files: options.maxFiles + 1,
        fields: 20,
      },
    });

    busboy.on('field', (name, val) => {
      fields[name] = val;
    });

    busboy.on('file', (fieldName, stream, info) => {
      const { filename, mimeType } = info;
      const chunks: Buffer[] = [];
      let totalSize = 0;
      let truncated = false;

      stream.on('data', (chunk: Buffer) => {
        totalSize += chunk.length;
        if (totalSize > options.maxFileSize) {
          truncated = true;
          stream.resume();
          return;
        }
        chunks.push(chunk);
      });

      stream.on('limit', () => {
        truncated = true;
      });

      stream.on('end', () => {
        if (truncated) {
          fail(
            new AppError(
              413,
              'FILE_TOO_LARGE',
              'File upload failed',
              `File '${filename || fieldName}' exceeds maximum allowed size`,
            ),
          );
          return;
        }

        if (!filename && totalSize === 0) {
          return;
        }

        files.push({
          fieldName,
          originalName: filename || 'file',
          mimeType: mimeType || 'application/octet-stream',
          buffer: Buffer.concat(chunks),
          size: totalSize,
        });
      });
    });

    busboy.on('filesLimit', () => {
      fail(
        new AppError(
          400,
          'TOO_MANY_FILES',
          'Upload failed',
          `Maximum allowed files per request is ${options.maxFiles}`,
        ),
      );
    });

    busboy.on('error', () => {
      fail(new AppError(400, 'VALIDATION_ERROR', 'Malformed multipart payload', 'Unable to parse form data'));
    });

    busboy.on('finish', () => {
      if (settled) return;
      settled = true;
      resolve({ fields, files });
    });

    req.on('error', () => {
      fail(new AppError(400, 'VALIDATION_ERROR', 'Request stream error', 'Failed reading incoming request'));
    });

    req.pipe(busboy);
  });
}
