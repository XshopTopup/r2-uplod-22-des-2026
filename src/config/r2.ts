import { S3Client } from '@aws-sdk/client-s3';
import { getEnv } from './env';

let cachedR2Client: S3Client | null = null;
let cachedEndpoint: string | null = null;
let cachedAccessKeyId: string | null = null;

export function getR2Client(): S3Client {
  const env = getEnv();

  if (
    cachedR2Client &&
    cachedEndpoint === env.resolvedEndpoint &&
    cachedAccessKeyId === env.R2_ACCESS_KEY_ID
  ) {
    return cachedR2Client;
  }

  cachedR2Client = new S3Client({
    region: 'auto',
    endpoint: env.resolvedEndpoint,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    },
    maxAttempts: 3,
  });

  cachedEndpoint = env.resolvedEndpoint;
  cachedAccessKeyId = env.R2_ACCESS_KEY_ID;

  return cachedR2Client;
}

export function resetR2ClientCacheForTest(): void {
  cachedR2Client = null;
  cachedEndpoint = null;
  cachedAccessKeyId = null;
}
