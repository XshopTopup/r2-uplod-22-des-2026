import { z } from 'zod';

const envSchema = z.object({
  R2_ACCOUNT_ID: z.string().trim().min(1, 'R2_ACCOUNT_ID is required'),
  R2_ACCESS_KEY_ID: z.string().trim().min(1, 'R2_ACCESS_KEY_ID is required'),
  R2_SECRET_ACCESS_KEY: z.string().trim().min(1, 'R2_SECRET_ACCESS_KEY is required'),
  R2_BUCKET_NAME: z.string().trim().min(1, 'R2_BUCKET_NAME is required'),
  R2_ENDPOINT: z.string().trim().url('R2_ENDPOINT must be a valid URL').optional(),
  R2_PUBLIC_URL: z.string().trim().url('R2_PUBLIC_URL must be a valid URL').optional(),
  MAX_FILE_SIZE: z.coerce.number().int().positive().max(104_857_600).default(10_485_760),
  MAX_FILES: z.coerce.number().int().min(1).max(50).default(10),
  CORS_ALLOWED_ORIGINS: z.string().trim().default('*'),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(60),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export type AppEnv = z.infer<typeof envSchema> & {
  resolvedEndpoint: string;
  resolvedPublicUrl: string | null;
};

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const raw = parsed.data;
  const resolvedEndpoint = (
    raw.R2_ENDPOINT ?? `https://${raw.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
  ).replace(/\/+$/, '');

  const resolvedPublicUrl = raw.R2_PUBLIC_URL ? raw.R2_PUBLIC_URL.replace(/\/+$/, '') : null;

  cachedEnv = {
    ...raw,
    resolvedEndpoint,
    resolvedPublicUrl,
  };

  return cachedEnv;
}

export function resetEnvCacheForTest(): void {
  cachedEnv = null;
}
