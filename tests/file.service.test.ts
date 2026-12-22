import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetEnvCacheForTest } from '../src/config/env';
import { resetR2ClientCacheForTest } from '../src/config/r2';
import { fileService } from '../src/services/file.service';
import { AppError } from '../src/utils/response';

const sendMock = vi.fn();
const getSignedUrlMock = vi.fn();

vi.mock('@aws-sdk/client-s3', () => {
  class MockS3Client {
    public send = sendMock;
  }
  class PutObjectCommand {
    public input: unknown;
    constructor(input: unknown) {
      this.input = input;
    }
  }
  class HeadObjectCommand {
    public input: unknown;
    constructor(input: unknown) {
      this.input = input;
    }
  }
  class DeleteObjectCommand {
    public input: unknown;
    constructor(input: unknown) {
      this.input = input;
    }
  }
  return {
    S3Client: MockS3Client,
    PutObjectCommand,
    HeadObjectCommand,
    DeleteObjectCommand,
  };
});

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: (...args: unknown[]) => getSignedUrlMock(...args),
}));

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]);

function setValidEnv(): void {
  process.env.R2_ACCOUNT_ID = 'acc123';
  process.env.R2_ACCESS_KEY_ID = 'key123';
  process.env.R2_SECRET_ACCESS_KEY = 'secret123';
  process.env.R2_BUCKET_NAME = 'test-bucket';
  process.env.R2_ENDPOINT = 'https://acc123.r2.cloudflarestorage.com';
  process.env.R2_PUBLIC_URL = 'https://cdn.example.com';
  process.env.MAX_FILE_SIZE = '10485760';
  process.env.MAX_FILES = '10';
  process.env.LOG_LEVEL = 'silent';
  resetEnvCacheForTest();
  resetR2ClientCacheForTest();
}

describe('FileService with mocked AWS SDK', () => {
  beforeEach(() => {
    sendMock.mockReset();
    getSignedUrlMock.mockReset();
    setValidEnv();
  });

  it('uploads a single file and returns UUID key + public URL', async () => {
    sendMock.mockResolvedValueOnce({});

    const res = await fileService.uploadSingle(
      {
        fieldName: 'file',
        originalName: 'avatar.png',
        mimeType: 'image/png',
        buffer: PNG_HEADER,
        size: PNG_HEADER.length,
      },
      'avatars',
    );

    expect(res.key).toMatch(/^avatars\/[0-9a-f-]{36}\.png$/);
    expect(res.url).toBe(`https://cdn.example.com/${res.key}`);
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it('throws UPLOAD_ERROR on R2 connection failure', async () => {
    sendMock.mockRejectedValueOnce(new Error('Network timeout'));

    await expect(
      fileService.uploadSingle(
        {
          fieldName: 'file',
          originalName: 'avatar.png',
          mimeType: 'image/png',
          buffer: PNG_HEADER,
          size: PNG_HEADER.length,
        },
        'avatars',
      ),
    ).rejects.toMatchObject({
      statusCode: 502,
      code: 'UPLOAD_ERROR',
    });
  });

  it('gets file metadata via HeadObjectCommand', async () => {
    const lastModified = new Date('2026-12-21T00:00:00.000Z');
    sendMock.mockResolvedValueOnce({
      ContentType: 'image/png',
      ContentLength: 9,
      LastModified: lastModified,
      ETag: '"abc123"',
    });

    const meta = await fileService.getMetadata('avatars/test.png');
    expect(meta.key).toBe('avatars/test.png');
    expect(meta.contentLength).toBe(9);
    expect(meta.etag).toBe('"abc123"');
  });

  it('throws NOT_FOUND when metadata object does not exist', async () => {
    const notFoundErr = Object.assign(new Error('Not Found'), {
      name: 'NotFound',
      $metadata: { httpStatusCode: 404 },
    });
    sendMock.mockRejectedValueOnce(notFoundErr);

    await expect(fileService.getMetadata('avatars/missing.png')).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  });

  it('deletes an existing file via DeleteObjectCommand', async () => {
    sendMock.mockResolvedValueOnce({}); // HeadObject
    sendMock.mockResolvedValueOnce({}); // DeleteObject

    const result = await fileService.deleteFile('avatars/test.png');
    expect(result).toEqual({ key: 'avatars/test.png', deleted: true });
    expect(sendMock).toHaveBeenCalledTimes(2);
  });

  it('returns NOT_FOUND when deleting non-existent file', async () => {
    const notFoundErr = Object.assign(new Error('Not Found'), {
      name: 'NotFound',
      $metadata: { httpStatusCode: 404 },
    });
    sendMock.mockRejectedValueOnce(notFoundErr);

    await expect(fileService.deleteFile('avatars/missing.png')).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  });

  it('generates presigned upload URL', async () => {
    getSignedUrlMock.mockResolvedValueOnce('https://signed.example.com/put');

    const presigned = await fileService.generatePresignedUploadUrl({
      filename: 'banner.png',
      contentType: 'image/png',
      folder: 'banners',
      expiresIn: 300,
    });

    expect(presigned.method).toBe('PUT');
    expect(presigned.uploadUrl).toBe('https://signed.example.com/put');
    expect(presigned.key).toMatch(/^banners\/[0-9a-f-]{36}\.png$/);
  });

  it('throws on invalid environment variables', async () => {
    delete process.env.R2_BUCKET_NAME;
    resetEnvCacheForTest();

    await expect(fileService.getMetadata('avatars/test.png')).rejects.toThrow(
      /Invalid environment configuration/,
    );
  });
});
