import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getEnv } from '../config/env';
import { getR2Client } from '../config/r2';
import type {
  FileMetadataData,
  ParsedMultipartFile,
  PresignedUploadData,
  UploadedFileData,
} from '../types/file.types';
import { buildPublicUrl, generateObjectKey, validateObjectKey } from '../utils/file.util';
import { AppError } from '../utils/response';
import {
  validatePresignedContentType,
  validatePresignedUrlInput,
} from './file.service.helpers';
import { validateUploadedFile } from '../validators/file.validator';

function isNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { name?: string; $metadata?: { httpStatusCode?: number } };
  return record.name === 'NotFound' || record.$metadata?.httpStatusCode === 404;
}

export class FileService {
  public async uploadSingle(
    file: ParsedMultipartFile,
    folder = 'uploads',
  ): Promise<UploadedFileData> {
    const env = getEnv();
    const validated = validateUploadedFile(file, env.MAX_FILE_SIZE);
    const { id, key } = generateObjectKey(folder, validated.extension);
    const client = getR2Client();

    try {
      await client.send(
        new PutObjectCommand({
          Bucket: env.R2_BUCKET_NAME,
          Key: key,
          Body: validated.buffer,
          ContentType: validated.mimeType,
          ContentLength: validated.size,
        }),
      );
    } catch (err) {
      throw new AppError(
        502,
        'UPLOAD_ERROR',
        'File upload failed',
        err instanceof Error ? err.message : 'Unable to upload file to Cloudflare R2',
      );
    }

    return {
      id,
      originalName: validated.originalName,
      key,
      mimeType: validated.mimeType,
      size: validated.size,
      url: buildPublicUrl(env.resolvedPublicUrl, key),
    };
  }

  public async getMetadata(rawKey: string): Promise<FileMetadataData> {
    const key = validateObjectKey(rawKey);
    const env = getEnv();
    const client = getR2Client();

    try {
      const response = await client.send(
        new HeadObjectCommand({
          Bucket: env.R2_BUCKET_NAME,
          Key: key,
        }),
      );

      return {
        key,
        contentType: response.ContentType || 'application/octet-stream',
        contentLength: response.ContentLength ?? 0,
        lastModified: response.LastModified ? response.LastModified.toISOString() : null,
        etag: response.ETag ?? null,
        url: buildPublicUrl(env.resolvedPublicUrl, key),
      };
    } catch (err) {
      if (isNotFoundError(err)) {
        throw new AppError(404, 'NOT_FOUND', 'File not found', `Object '${key}' does not exist`);
      }
      throw new AppError(
        502,
        'STORAGE_ERROR',
        'Failed to fetch file metadata',
        err instanceof Error ? err.message : 'Unable to communicate with Cloudflare R2',
      );
    }
  }

  public async deleteFile(rawKey: string): Promise<{ key: string; deleted: boolean }> {
    const key = validateObjectKey(rawKey);
    const env = getEnv();
    const client = getR2Client();

    try {
      await client.send(
        new HeadObjectCommand({
          Bucket: env.R2_BUCKET_NAME,
          Key: key,
        }),
      );
    } catch (err) {
      if (isNotFoundError(err)) {
        throw new AppError(404, 'NOT_FOUND', 'File not found', `Object '${key}' does not exist`);
      }
      throw new AppError(
        502,
        'STORAGE_ERROR',
        'Failed to verify file before deletion',
        err instanceof Error ? err.message : 'Unable to communicate with Cloudflare R2',
      );
    }

    try {
      await client.send(
        new DeleteObjectCommand({
          Bucket: env.R2_BUCKET_NAME,
          Key: key,
        }),
      );
    } catch (err) {
      throw new AppError(
        502,
        'STORAGE_ERROR',
        'Failed to delete file',
        err instanceof Error ? err.message : 'Unable to delete object from Cloudflare R2',
      );
    }

    return { key, deleted: true };
  }

  public async generatePresignedUploadUrl(rawInput: unknown): Promise<PresignedUploadData> {
    const input = validatePresignedUrlInput(rawInput);
    const { mimeType, extension } = validatePresignedContentType(input.contentType, input.filename);
    const { id, key } = generateObjectKey(input.folder, extension);
    const env = getEnv();
    const client = getR2Client();

    try {
      const command = new PutObjectCommand({
        Bucket: env.R2_BUCKET_NAME,
        Key: key,
        ContentType: mimeType,
      });

      const uploadUrl = await getSignedUrl(client, command, {
        expiresIn: input.expiresIn,
      });

      return {
        id,
        key,
        uploadUrl,
        method: 'PUT',
        expiresIn: input.expiresIn,
        contentType: mimeType,
        publicUrl: buildPublicUrl(env.resolvedPublicUrl, key),
      };
    } catch (err) {
      throw new AppError(
        502,
        'PRESIGN_ERROR',
        'Failed to generate presigned URL',
        err instanceof Error ? err.message : 'Unable to sign R2 upload URL',
      );
    }
  }
}

export const fileService = new FileService();
