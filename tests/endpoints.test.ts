import { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import healthHandler from '../api/v1/health';
import openApiHandler from '../api/v1/openapi.json';
import presignedHandler from '../api/v1/files/presigned-url';
import { resetEnvCacheForTest } from '../src/config/env';
import { resetR2ClientCacheForTest } from '../src/config/r2';
import { resetRateLimitForTest } from '../src/middlewares/security';

const getSignedUrlMock = vi.fn();

vi.mock('@aws-sdk/client-s3', () => {
  class S3Client {}
  class PutObjectCommand {
    public input: unknown;
    constructor(input: unknown) {
      this.input = input;
    }
  }
  return { S3Client, PutObjectCommand };
});

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: (...args: unknown[]) => getSignedUrlMock(...args),
}));

function createMockReq(method: string, url: string, body?: string): IncomingMessage {
  const req = new EventEmitter() as IncomingMessage;
  req.method = method;
  req.url = url;
  req.headers = {
    'content-type': 'application/json',
    'x-forwarded-for': '127.0.0.1',
  };

  if (body !== undefined) {
    queueMicrotask(() => {
      req.emit('data', Buffer.from(body, 'utf8'));
      req.emit('end');
    });
  }
  return req;
}

function createMockRes(): {
  res: ServerResponse;
  getStatus: () => number;
  getBody: () => string;
} {
  let statusCode = 200;
  let body = '';
  const headers = new Map<string, string>();

  const res = {
    set statusCode(val: number) {
      statusCode = val;
    },
    get statusCode() {
      return statusCode;
    },
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), value);
    },
    end(chunk?: string | Buffer) {
      if (chunk) {
        body += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : chunk;
      }
    },
  } as unknown as ServerResponse;

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body,
  };
}

describe('Serverless API Endpoints', () => {
  beforeEach(() => {
    resetRateLimitForTest();
    getSignedUrlMock.mockReset();
    process.env.R2_ACCOUNT_ID = 'acc123';
    process.env.R2_ACCESS_KEY_ID = 'key123';
    process.env.R2_SECRET_ACCESS_KEY = 'secret123';
    process.env.R2_BUCKET_NAME = 'test-bucket';
    process.env.LOG_LEVEL = 'silent';
    resetEnvCacheForTest();
    resetR2ClientCacheForTest();
  });

  it('GET /api/v1/health returns healthy status', async () => {
    const req = createMockReq('GET', '/api/v1/health');
    const { res, getStatus, getBody } = createMockRes();

    await healthHandler(req, res);

    expect(getStatus()).toBe(200);
    expect(JSON.parse(getBody())).toEqual({
      success: true,
      message: 'API is running',
      data: { status: 'healthy' },
    });
  });

  it('GET /api/v1/openapi.json returns OpenAPI 3.0.3 JSON', async () => {
    const req = createMockReq('GET', '/api/v1/openapi.json');
    const { res, getStatus, getBody } = createMockRes();

    await openApiHandler(req, res);

    expect(getStatus()).toBe(200);
    const parsed = JSON.parse(getBody()) as { openapi: string; paths: Record<string, unknown> };
    expect(parsed.openapi).toBe('3.0.3');
    expect(parsed.paths['/files/upload']).toBeDefined();
  });

  it('POST /api/v1/files/presigned-url handles multiple upload contract & validation', async () => {
    getSignedUrlMock.mockResolvedValueOnce('https://r2.example.com/signed');

    const req = createMockReq(
      'POST',
      '/api/v1/files/presigned-url',
      JSON.stringify({ filename: 'doc.pdf', contentType: 'application/pdf', folder: 'docs' }),
    );
    const { res, getStatus, getBody } = createMockRes();

    await presignedHandler(req, res);

    expect(getStatus()).toBe(200);
    const parsed = JSON.parse(getBody()) as { success: boolean; data: { method: string } };
    expect(parsed.success).toBe(true);
    expect(parsed.data.method).toBe('PUT');
  });
});
