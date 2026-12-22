# Cloudflare R2 File Storage REST API (Vercel Serverless)

Backend-only REST API built with **Node.js**, **TypeScript (strict mode)**, **Vercel Serverless Functions**, and **Cloudflare R2** (S3-compatible API). No frontend, HTML, dashboard, or `app.listen()`.

## Tech Stack

- Runtime: Node.js (>= 20)
- Language: TypeScript (strict mode)
- Platform: Vercel Serverless Functions
- Object Storage: Cloudflare R2 (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`)
- Validation: Zod
- Logging: Pino
- Multipart Parser: Busboy (in-memory stream with strict size limits)
- Testing: Vitest

## Project Structure

```text
cloudflare-r2-api/
├── api/v1/
│   ├── health.ts
│   ├── openapi.json.ts
│   └── files/
│       ├── upload.ts
│       ├── upload-multiple.ts
│       ├── presigned-url.ts
│       └── [key].ts
├── src/
│   ├── config/ (env.ts, r2.ts)
│   ├── middlewares/ (cors.ts, security.ts)
│   ├── services/ (file.service.ts, file.service.helpers.ts)
│   ├── types/file.types.ts
│   ├── utils/ (file.util.ts, json-body.util.ts, multipart.util.ts, response.ts)
│   └── validators/file.validator.ts
├── tests/
│   ├── endpoints.test.ts
│   ├── file.service.test.ts
│   └── file.validator.test.ts
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
└── vercel.json
```

## Setup & Commands

```bash
npm install
cp .env.example .env
npm run typecheck
npm run build
npm test
```

## Environment Variables

| Variable | Required | Description |
| :--- | :--- | :--- |
| `R2_ACCOUNT_ID` | Yes | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | Yes | R2 API token access key |
| `R2_SECRET_ACCESS_KEY` | Yes | R2 API token secret key |
| `R2_BUCKET_NAME` | Yes | Target R2 bucket name |
| `R2_ENDPOINT` | No | S3 endpoint; defaults to `https://<account>.r2.cloudflarestorage.com` |
| `R2_PUBLIC_URL` | No | Public custom domain base URL for returned file URLs |
| `MAX_FILE_SIZE` | No | Max bytes per file (default `10485760`) |
| `MAX_FILES` | No | Max files in multiple upload (default `10`) |
| `CORS_ALLOWED_ORIGINS` | No | Comma-separated origins or `*` |
| `RATE_LIMIT_MAX_REQUESTS` | No | Max requests per window (default `60`) |
| `RATE_LIMIT_WINDOW_MS` | No | Window duration in ms (default `60000`) |
| `LOG_LEVEL` | No | Pino log level (`info`, `warn`, `error`, `silent`) |

## Supported File Types & Validation

- **Images:** `image/jpeg` (`.jpg`, `.jpeg`), `image/png` (`.png`), `image/webp` (`.webp`), `image/gif` (`.gif`) — verified with magic bytes.
- **Documents & Data:** `application/pdf` (`.pdf`), `text/plain` (`.txt`), `application/json` (`.json`, validated via `JSON.parse`).
- **Key Format:** `<folder>/<uuid>.<ext>` (prevents overwrites and path traversal).

## API Reference (`/api/v1`)

| Method | Endpoint | Content-Type | Success Status | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | — | `200` | Health check without exposing secrets |
| `GET` | `/api/v1/openapi.json` | — | `200` | OpenAPI 3.0.3 JSON specification |
| `POST` | `/api/v1/files/upload` | `multipart/form-data` | `201` | Upload single file (`file`, optional `folder`) |
| `POST` | `/api/v1/files/upload-multiple` | `multipart/form-data` | `201` / `207` | Upload multiple files (`files`, max `MAX_FILES`, per-file result) |
| `POST` | `/api/v1/files/presigned-url` | `application/json` | `200` | Generate presigned `PUT` URL for direct-to-R2 upload |
| `GET` | `/api/v1/files/:key` | — | `200` | Fetch object metadata via `HeadObjectCommand` |
| `DELETE` | `/api/v1/files/:key` | — | `200` | Delete object via `DeleteObjectCommand` |

### Endpoint Details

1. **`GET /api/v1/health`**
   - Query/Body: none.
   - Response `200`: `{ "success": true, "message": "API is running", "data": { "status": "healthy" } }`.

2. **`GET /api/v1/openapi.json`**
   - Returns raw OpenAPI 3.0.3 JSON (no Swagger HTML UI).

3. **`POST /api/v1/files/upload`**
   - Form fields: `file` (required binary), `folder` (optional string, default `uploads`).
   - Notes: Subject to Vercel serverless request size limits; for large binaries prefer `POST /api/v1/files/presigned-url`.

4. **`POST /api/v1/files/upload-multiple`**
   - Form fields: `files` (required one or more binaries, up to `MAX_FILES`), `folder` (optional string).
   - Notes: Returns `201` when all succeed, `207` (Multi-Status) on partial failure while preserving successful file items, or `400` when all fail.

5. **`POST /api/v1/files/presigned-url`**
   - JSON body:
     ```json
     {
       "filename": "banner.png",
       "contentType": "image/png",
       "folder": "banners",
       "expiresIn": 300
     }
     ```
   - Notes: `expiresIn` controls only the temporary `uploadUrl` TTL (30–3600s). Once uploaded, the object in R2 remains until deleted.

6. **`GET /api/v1/files/:key`**
   - Path param: URL-encoded object key (e.g. `products%2F<uuid>.png`).
   - Errors: `400` (`INVALID_KEY`), `404` (`NOT_FOUND`).

7. **`DELETE /api/v1/files/:key`**
   - Path param: URL-encoded object key (e.g. `products%2F<uuid>.png`).
   - Errors: `400` (`INVALID_KEY`), `404` (`NOT_FOUND`).

## cURL Examples

```bash
BASE_URL="https://nama-project.vercel.app/api/v1"

# 1. Health check
curl -i -s "$BASE_URL/health"

# 2. OpenAPI JSON
curl -s "$BASE_URL/openapi.json" | head -n 40

# 3. Single upload (multipart/form-data)
curl -i -s -X POST "$BASE_URL/files/upload" \
  -F "folder=products" \
  -F "file=@./sample.png;type=image/png"

# 4. Multiple upload (partial failure still returns per-file results)
curl -i -s -X POST "$BASE_URL/files/upload-multiple" \
  -F "folder=products" \
  -F "files=@./a.png;type=image/png" \
  -F "files=@./b.jpg;type=image/jpeg"

# 5. Request presigned PUT URL + direct upload to Cloudflare R2
PRESIGN_JSON=$(curl -s -X POST "$BASE_URL/files/presigned-url" \
  -H "Content-Type: application/json" \
  -d '{
    "filename": "banner.png",
    "contentType": "image/png",
    "folder": "banners",
    "expiresIn": 300
  }')
echo "$PRESIGN_JSON"

UPLOAD_URL=$(echo "$PRESIGN_JSON" | node -e "const d = JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.uploadUrl);")
OBJECT_KEY=$(echo "$PRESIGN_JSON" | node -e "const d = JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.key);")

curl -i -s -X PUT "$UPLOAD_URL" \
  -H "Content-Type: image/png" \
  --data-binary @./banner.png

# 6. Get file metadata (URL-encode slashes in key)
ENCODED_KEY=$(node -e "console.log(encodeURIComponent(process.argv[1]))" "$OBJECT_KEY")
curl -i -s "$BASE_URL/files/$ENCODED_KEY"

# 7. Delete file
curl -i -s -X DELETE "$BASE_URL/files/$ENCODED_KEY"

# 8. Error cases (invalid MIME / path traversal / 404)
curl -i -s -X POST "$BASE_URL/files/upload" \
  -F "file=@./payload.exe;type=application/x-msdownload"

curl -i -s "$BASE_URL/files/..%2F..%2Fetc%2Fpasswd"
curl -i -s "$BASE_URL/files/uploads%2F00000000-0000-0000-0000-000000000000.png"
```

## Response Examples

### Single Upload (`201 Created`)

```json
{
  "success": true,
  "message": "File uploaded successfully",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "originalName": "photo.jpg",
    "key": "uploads/550e8400-e29b-41d4-a716-446655440000.jpg",
    "mimeType": "image/jpeg",
    "size": 102400,
    "url": "https://cdn.example.com/uploads/550e8400-e29b-41d4-a716-446655440000.jpg"
  }
}
```

### Multiple Upload (`207 Multi-Status` on Partial Failure)

```json
{
  "success": true,
  "message": "Multiple upload processed",
  "data": {
    "total": 2,
    "succeeded": 1,
    "failed": 1,
    "results": [
      {
        "index": 0,
        "originalName": "a.png",
        "success": true,
        "data": {
          "id": "550e8400-e29b-41d4-a716-446655440001",
          "originalName": "a.png",
          "key": "products/550e8400-e29b-41d4-a716-446655440001.png",
          "mimeType": "image/png",
          "size": 4096,
          "url": "https://cdn.example.com/products/550e8400-e29b-41d4-a716-446655440001.png"
        }
      },
      {
        "index": 1,
        "originalName": "fake.png",
        "success": false,
        "error": {
          "code": "INVALID_FILE_TYPE",
          "details": "File signature could not be verified"
        }
      }
    ]
  }
}
```

### Presigned URL (`200 OK`)

```json
{
  "success": true,
  "message": "Presigned upload URL generated",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440002",
    "key": "banners/550e8400-e29b-41d4-a716-446655440002.png",
    "uploadUrl": "https://<account>.r2.cloudflarestorage.com/...",
    "method": "PUT",
    "expiresIn": 300,
    "contentType": "image/png",
    "publicUrl": "https://cdn.example.com/banners/550e8400-e29b-41d4-a716-446655440002.png"
  }
}
```

### Metadata (`200 OK`)

```json
{
  "success": true,
  "message": "File metadata retrieved",
  "data": {
    "key": "products/550e8400-e29b-41d4-a716-446655440001.png",
    "contentType": "image/png",
    "contentLength": 4096,
    "lastModified": "2026-12-21T15:00:00.000Z",
    "etag": "\"d41d8cd98f00b204e9800998ecf8427e\"",
    "url": "https://cdn.example.com/products/550e8400-e29b-41d4-a716-446655440001.png"
  }
}
```

### Error (`404 Not Found` / `415 Unsupported Media Type`)

```json
{
  "success": false,
  "message": "File not found",
  "error": {
    "code": "NOT_FOUND",
    "details": "Object 'uploads/missing.png' does not exist"
  }
}
```

## Security & Serverless Notes

- No stack traces or R2 credentials are returned in responses or logs.
- In-memory rate limiting is best-effort per warm Vercel instance; for strict global rate limiting across regions, pair with an external store (e.g., Redis/Upstash).
- Enable CORS `PUT` rules on the Cloudflare R2 bucket if browsers upload directly to `uploadUrl`.