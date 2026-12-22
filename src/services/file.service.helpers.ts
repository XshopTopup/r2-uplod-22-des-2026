import { presignedUrlSchema, type PresignedUrlInput } from '../validators/file.validator';
import { AppError } from '../utils/response';

export { validatePresignedContentType } from '../validators/file.validator';

export function validatePresignedUrlInput(rawInput: unknown): PresignedUrlInput {
  const parsed = presignedUrlSchema.safeParse(rawInput);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
      .join('; ');
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid presigned URL request', details);
  }
  return parsed.data;
}
