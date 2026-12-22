import { describe, expect, it } from 'vitest';
import { validateUploadedFile } from '../src/validators/file.validator';
import { validateObjectKey } from '../src/utils/file.util';
import { AppError } from '../src/utils/response';

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

describe('file.validator & file.util', () => {
  it('validates a legitimate PNG file', () => {
    const result = validateUploadedFile(
      {
        fieldName: 'file',
        originalName: 'photo.png',
        mimeType: 'image/png',
        buffer: PNG_HEADER,
        size: PNG_HEADER.length,
      },
      10_485_760,
    );

    expect(result.mimeType).toBe('image/png');
    expect(result.extension).toBe('.png');
    expect(result.originalName).toBe('photo.png');
  });

  it('rejects invalid MIME type', () => {
    expect(() =>
      validateUploadedFile(
        {
          fieldName: 'file',
          originalName: 'shell.exe',
          mimeType: 'application/x-msdownload',
          buffer: Buffer.from('MZ'),
          size: 2,
        },
        10_485_760,
      ),
    ).toThrowError(AppError);
  });

  it('rejects mismatched extension vs MIME type', () => {
    expect(() =>
      validateUploadedFile(
        {
          fieldName: 'file',
          originalName: 'photo.pdf',
          mimeType: 'image/png',
          buffer: PNG_HEADER,
          size: PNG_HEADER.length,
        },
        10_485_760,
      ),
    ).toThrowError(AppError);
  });

  it('rejects file signature mismatch', () => {
    expect(() =>
      validateUploadedFile(
        {
          fieldName: 'file',
          originalName: 'fake.png',
          mimeType: 'image/png',
          buffer: Buffer.from('not-a-png-at-all'),
          size: 18,
        },
        10_485_760,
      ),
    ).toThrowError(AppError);
  });

  it('rejects files exceeding MAX_FILE_SIZE', () => {
    expect(() =>
      validateUploadedFile(
        {
          fieldName: 'file',
          originalName: 'big.png',
          mimeType: 'image/png',
          buffer: PNG_HEADER,
          size: 1024,
        },
        100,
      ),
    ).toThrowError(AppError);
  });

  it('prevents path traversal in object keys', () => {
    expect(() => validateObjectKey('../etc/passwd')).toThrowError(AppError);
    expect(() => validateObjectKey('uploads\\..\\secret.png')).toThrowError(AppError);
    expect(validateObjectKey('uploads/123e4567-e89b-12d3-a456-426614174000.png')).toBe(
      'uploads/123e4567-e89b-12d3-a456-426614174000.png',
    );
  });
});
