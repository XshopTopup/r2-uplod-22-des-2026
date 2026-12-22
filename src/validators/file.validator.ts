import { z } from 'zod';
import type { ParsedMultipartFile } from '../types/file.types';
import { AppError } from '../utils/response';
import {
  ALLOWED_MIME_TO_EXTENSIONS,
  detectMagicBytesMime,
  extractExtension,
  sanitizeFilename,
} from '../utils/file.util';

export const presignedUrlSchema = z.object({
  filename: z.string().trim().min(1, 'filename is required').max(200),
  contentType: z.string().trim().min(1, 'contentType is required').max(100),
  folder: z
    .string()
    .trim()
    .max(80)
    .regex(/^[a-zA-Z0-9/_-]*$/, 'folder contains invalid characters')
    .optional()
    .default('uploads'),
  expiresIn: z.number().int().min(30).max(3600).optional().default(300),
});

export type PresignedUrlInput = z.infer<typeof presignedUrlSchema>;

export interface ValidatedFile {
  originalName: string;
  mimeType: string;
  extension: string;
  size: number;
  buffer: Buffer;
}

export function validateUploadedFile(
  file: ParsedMultipartFile,
  maxFileSize: number,
): ValidatedFile {
  const safeName = sanitizeFilename(file.originalName);

  if (file.size <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'File upload failed', 'Uploaded file is empty');
  }

  if (file.size > maxFileSize) {
    throw new AppError(
      413,
      'FILE_TOO_LARGE',
      'File upload failed',
      `File exceeds maximum allowed size of ${maxFileSize} bytes`,
    );
  }

  const normalizedMime = file.mimeType.toLowerCase().trim();
  const allowedExts = ALLOWED_MIME_TO_EXTENSIONS[normalizedMime];
  if (!allowedExts) {
    throw new AppError(
      415,
      'INVALID_FILE_TYPE',
      'File upload failed',
      `MIME type '${file.mimeType}' is not allowed`,
    );
  }

  const ext = extractExtension(safeName);
  if (!ext || !allowedExts.includes(ext)) {
    throw new AppError(
      415,
      'INVALID_FILE_TYPE',
      'File upload failed',
      `File extension '${ext || 'none'}' does not match MIME type '${normalizedMime}'`,
    );
  }

  // Magic-byte signature check for binary formats
  const detectedMime = detectMagicBytesMime(file.buffer);
  if (normalizedMime !== 'text/plain' && normalizedMime !== 'application/json') {
    if (!detectedMime) {
      throw new AppError(
        415,
        'INVALID_FILE_TYPE',
        'File upload failed',
        'File signature could not be verified',
      );
    }

    const isJpegPair =
      (normalizedMime === 'image/jpeg' || normalizedMime === 'image/jpg') &&
      detectedMime === 'image/jpeg';

    if (!isJpegPair && detectedMime !== normalizedMime) {
      throw new AppError(
        415,
        'INVALID_FILE_TYPE',
        'File upload failed',
        `File content signature '${detectedMime}' does not match declared '${normalizedMime}'`,
      );
    }
  } else if (normalizedMime === 'application/json') {
    try {
      JSON.parse(file.buffer.toString('utf8'));
    } catch {
      throw new AppError(
        415,
        'INVALID_FILE_TYPE',
        'File upload failed',
        'Invalid JSON file content',
      );
    }
  }

  return {
    originalName: safeName,
    mimeType: normalizedMime,
    extension: ext === '.jpeg' ? '.jpg' : ext,
    size: file.size,
    buffer: file.buffer,
  };
}

export function validatePresignedContentType(contentType: string, filename: string): {
  mimeType: string;
  extension: string;
} {
  const normalizedMime = contentType.toLowerCase().trim();
  const allowedExts = ALLOWED_MIME_TO_EXTENSIONS[normalizedMime];
  if (!allowedExts) {
    throw new AppError(
      415,
      'INVALID_FILE_TYPE',
      'Presigned URL generation failed',
      `Unsupported contentType '${contentType}'`,
    );
  }

  const safeName = sanitizeFilename(filename);
  const ext = extractExtension(safeName);
  if (!ext || !allowedExts.includes(ext)) {
    throw new AppError(
      415,
      'INVALID_FILE_TYPE',
      'Presigned URL generation failed',
      `File extension '${ext || 'none'}' does not match contentType '${normalizedMime}'`,
    );
  }

  return {
    mimeType: normalizedMime,
    extension: ext === '.jpeg' ? '.jpg' : ext,
  };
}
