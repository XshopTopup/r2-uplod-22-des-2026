import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

const envPath = path.resolve('.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}

const outDir = path.resolve('.r2-api-test');
execSync(
  `npx tsc api/v1/**/*.ts src/**/*.ts --module CommonJS --moduleResolution Node --target ES2022 --esModuleInterop --strict --skipLibCheck --rootDir . --outDir "${outDir}"`,
  { stdio: 'inherit', shell: '/bin/bash' },
);

const require = createRequire(import.meta.url);
const routes = {
  '/api/v1/health': path.join(outDir, 'api/v1/health.js'),
  '/api/v1/openapi.json': path.join(outDir, 'api/v1/openapi.json.js'),
  '/api/v1/files/upload': path.join(outDir, 'api/v1/files/upload.js'),
  '/api/v1/files/upload-multiple': path.join(outDir, 'api/v1/files/upload-multiple.js'),
  '/api/v1/files/presigned-url': path.join(outDir, 'api/v1/files/presigned-url.js'),
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  let modulePath = routes[url.pathname];
  if (!modulePath && url.pathname.startsWith('/api/v1/files/')) {
    modulePath = path.join(outDir, 'api/v1/files/[key].js');
    req.query = { key: url.pathname.slice('/api/v1/files/'.length) };
  }
  if (!modulePath || !fs.existsSync(modulePath)) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ success: false, message: 'Not found' }));
    return;
  }
  const resolved = require.resolve(modulePath);
  delete require.cache[resolved];
  const mod = require(resolved);
  await mod.default(req, res);
});

const port = Number(process.env.DEV_SERVER_PORT || 3000);
server.listen(port, '127.0.0.1', () => {
  console.log(`R2 test runner listening on http://127.0.0.1:${port}`);
});
