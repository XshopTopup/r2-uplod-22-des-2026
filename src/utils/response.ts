import type { ServerResponse } from 'node:http';
import pino from 'pino';
import type { ApiErrorCode, ApiErrorResponse, ApiSuccessResponse } from '../types/file.types';

const logLevel = process.env.LOG_LEVEL || 'info';

export const logger = pino({
  level: logLevel,
  redact: {
    paths: [
      'R2_SECRET_ACCESS_KEY',
      'R2_ACCESS_KEY_ID',
      'authorization',
      'headers.authorization',
      'headers["x-api-key"]',
    ],
    remove: true,
  },
  base: {
    service: 'cloudflare-r2-api',
  },
});

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ApiErrorCode;
  public readonly details: string;

  constructor(statusCode: number, code: ApiErrorCode, message: string, details?: string) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details ?? message;
  }
}

export function sendSuccess<T>(
  res: ServerResponse,
  statusCode: number,
  message: string,
  data: T,
): void {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    message,
    data,
  };
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export function sendError(
  res: ServerResponse,
  statusCode: number,
  code: ApiErrorCode,
  message: string,
  details: string,
): void {
  const payload: ApiErrorResponse = {
    success: false,
    message,
    error: {
      code,
      details,
    },
  };
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export function handleApiError(res: ServerResponse, err: unknown, fallbackMessage: string): void {
  if (err instanceof AppError) {
    logger.warn({ code: err.code, statusCode: err.statusCode }, err.message);
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof Error && err.message.startsWith('Invalid environment configuration:')) {
    logger.error({ reason: 'env_validation_failed' }, 'Environment configuration invalid');
    sendError(res, 500, 'CONFIG_ERROR', 'Server configuration error', 'Invalid environment configuration');
    return;
  }

  logger.error({ errName: err instanceof Error ? err.name : 'UnknownError' }, fallbackMessage);
  sendError(res, 500, 'INTERNAL_ERROR', fallbackMessage, 'An unexpected error occurred');
}
