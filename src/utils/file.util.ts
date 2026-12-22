import crypto from 'node:crypto';
import path from 'node:path';
import { AppError } from './response';

export const ALLOWED_MIME_TO_EXTENSIONS: Record<string, readonly string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'image/gif': ['.gif'],
  'application/pdf': ['.pdf'],
  'text/plain': ['.txt'],
  'application/json': ['.json'],
};

export function sanitizeFilename(originalName: string): string {
  const base = path.basename(originalName || 'file');
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 120);
  return cleaned || 'file';
}

export function extractExtension(filename: string): string {
  const ext = path.extname(filename || '').toLowerCase();
  return /^\.[a-z0-9]{1,10}$/.test(ext) ? ext : '';
}

export function validateObjectKey(rawKey: string): string {
  const decoded = decodeURIComponent(rawKey || '').trim();

  if (!decoded || decoded.length > 512) {
    throw new AppError(400, 'INVALID_KEY', 'Invalid object key', 'Object key is empty or too long');
  }

  if (
    decoded.includes('..') ||
    decoded.includes('\\') ||
    decoded.includes('\u0000') ||
    decoded.startsWith('/') ||
    /^[a-zA-Z]+:\/\//.test(decoded)
  ) {
    throw new AppError(
      400,
      'INVALID_KEY',
      'Invalid object key',
      'Path traversal or invalid characters are not allowed',
    );
  }

  if (!/^[a-zA-Z0-9._/-]+$/.test(decoded)) {
    throw new AppError(
      400,
      'INVALID_KEY',
      'Invalid object key',
      'Object key contains disallowed characters',
    );
  }

  return decoded;
}

export function generateObjectKey(folder: string, extension: string): { id: string; key: string } {
  const safeFolder =
    folder
      .replace(/[^a-zA-Z0-9/_-]/g, '')
      .replace(/^\/+|\/+$/g, '')
      .replace(/\.{2,}/g, '') || 'uploads';

  const id = crypto.randomUUID();
  const normalizedExt = extension.startsWith('.') ? extension.toLowerCase() : `.${extension.toLowerCase()}`;
  return {
    id,
    key: `${safeFolder}/${id}${normalizedExt}`,
  };
}

export function detectMagicBytesMime(buffer: Buffer): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  if (
    buffer.length >= 6 &&
    (buffer.toString('ascii', 0, 6) === 'GIF87a' || buffer.toString('ascii', 0, 6) === 'GIF89a')
  ) {
    return 'image/gif';
  }

  if (buffer.length >= 5 && buffer.toString('ascii', 0, 5) === '%PDF-') {
    return 'application/pdf';
  }

  return null;
}

export function buildPublicUrl(publicBaseUrl: string | null, key: string): string | null {
  if (!publicBaseUrl) {
    return null;
  }
  const cleanBase = publicBaseUrl.replace(/\/+$/, '');
  const cleanKey = key.replace(/^\/+/, '');
  return `${cleanBase}/${cleanKey}`;
}
