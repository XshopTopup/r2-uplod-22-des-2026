import type { IncomingMessage, ServerResponse } from 'node:http';
import { applyCorsHeaders } from '../../src/middlewares/cors';
import { applySecurityHeaders, enforceRateLimit } from '../../src/middlewares/security';
import { handleApiError, sendError } from '../../src/utils/response';

const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'File Storage REST API',
    version: '1.0.0',
    description:
      'REST API for uploading, inspecting, deleting, and generating presigned URLs.',
  },
  servers: [
    {
      url: 'https://8d1444f0af81.qd.je/api/v1',
      description: 'REST API Server',
    },
  ],
  paths: {
    '/health': {
      get: {
        summary: 'Health check',
        responses: {
          '200': {
            description: 'API is healthy',
            content: {
              'application/json': {
                example: {
                  success: true,
                  message: 'API is running',
                  data: { status: 'healthy' },
                },
              },
            },
          },
        },
      },
    },
    '/openapi.json': {
      get: {
        summary: 'OpenAPI 3.0.3 JSON specification',
        responses: {
          '200': { description: 'OpenAPI JSON document' },
        },
      },
    },
    '/files/upload': {
      post: {
        summary: 'Upload single file',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['file'],
                properties: {
                  file: { type: 'string', format: 'binary' },
                  folder: { type: 'string', example: 'uploads' },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'File uploaded successfully',
            content: {
              'application/json': {
                example: {
                  success: true,
                  message: 'File uploaded successfully',
                  data: {
                    id: '550e8400-e29b-41d4-a716-446655440000',
                    originalName: 'photo.jpg',
                    key: 'uploads/550e8400-e29b-41d4-a716-446655440000.jpg',
                    mimeType: 'image/jpeg',
                    size: 102400,
                    url: 'https://8d1444f0af81.qd.je/uploads/550e8400-e29b-41d4-a716-446655440000.jpg',
                  },
                },
              },
            },
          },
          '400': { description: 'Validation error' },
          '413': { description: 'File too large' },
          '415': { description: 'Unsupported MIME type or signature mismatch' },
        },
      },
    },
    '/files/upload-multiple': {
      post: {
        summary: 'Upload multiple files',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['files'],
                properties: {
                  files: {
                    type: 'array',
                    items: { type: 'string', format: 'binary' },
                  },
                  folder: { type: 'string', example: 'uploads' },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'All files uploaded' },
          '207': { description: 'Partial success; per-file results returned' },
          '400': { description: 'Validation or file count error' },
        },
      },
    },
    '/files/presigned-url': {
      post: {
        summary: 'Generate presigned PUT upload URL for direct client-to-upload',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['filename', 'contentType'],
                properties: {
                  filename: { type: 'string', example: 'banner.webp' },
                  contentType: { type: 'string', example: 'image/webp' },
                  folder: { type: 'string', example: 'banners' },
                  expiresIn: { type: 'integer', minimum: 30, maximum: 3600, default: 300 },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Presigned URL generated' },
          '400': { description: 'Validation error' },
          '415': { description: 'Unsupported contentType' },
        },
      },
    },
    '/files/{key}': {
      get: {
        summary: 'Get file metadata from via HeadObjectCommand',
        parameters: [
          {
            name: 'key',
            in: 'path',
            required: true,
            schema: { type: 'string', example: 'uploads/550e8400-e29b-41d4-a716-446655440000.jpg' },
          },
        ],
        responses: {
          '200': { description: 'Metadata returned' },
          '404': { description: 'Object not found' },
        },
      },
      delete: {
        summary: 'Delete file from via DeleteObjectCommand',
        parameters: [
          {
            name: 'key',
            in: 'path',
            required: true,
            schema: { type: 'string', example: 'uploads/550e8400-e29b-41d4-a716-446655440000.jpg' },
          },
        ],
        responses: {
          '200': { description: 'Object deleted' },
          '404': { description: 'Object not found' },
        },
      },
    },
  },
  components: {
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'File upload failed' },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'UPLOAD_ERROR' },
              details: { type: 'string', example: 'Unable to upload file' },
            },
          },
        },
      },
    },
  },
};

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (applyCorsHeaders(req, res)) return;

  try {
    enforceRateLimit(req);

    if (req.method !== 'GET') {
      sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed', 'Only GET is supported');
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(openApiSpec, null, 2));
  } catch (err) {
    handleApiError(res, err, 'Failed to serve OpenAPI specification');
  }
}
