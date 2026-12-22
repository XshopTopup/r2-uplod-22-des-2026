import type { IncomingMessage } from 'node:http';
import { AppError } from './response';

export function readJsonBody(req: IncomingMessage, maxBytes = 65_536): Promise<unknown> {
  const reqWithBody = req as IncomingMessage & { body?: unknown };
  if (reqWithBody.body !== undefined) {
    if (typeof reqWithBody.body === 'string') {
      if (!reqWithBody.body.trim()) return Promise.resolve({});
      try {
        return Promise.resolve(JSON.parse(reqWithBody.body));
      } catch {
        return Promise.reject(
          new AppError(400, 'VALIDATION_ERROR', 'Invalid JSON body', 'Request body is not valid JSON'),
        );
      }
    }
    return Promise.resolve(reqWithBody.body);
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;

    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new AppError(413, 'VALIDATION_ERROR', 'Payload too large', 'JSON body exceeds limit'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(
          new AppError(400, 'VALIDATION_ERROR', 'Invalid JSON body', 'Request body is not valid JSON'),
        );
      }
    });

    req.on('error', () => {
      reject(new AppError(400, 'VALIDATION_ERROR', 'Request stream error', 'Failed reading body'));
    });
  });
}
