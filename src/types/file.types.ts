export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_FILE_TYPE'
  | 'FILE_TOO_LARGE'
  | 'TOO_MANY_FILES'
  | 'INVALID_KEY'
  | 'NOT_FOUND'
  | 'UNAUTHORIZED'
  | 'RATE_LIMIT_EXCEEDED'
  | 'UPLOAD_ERROR'
  | 'STORAGE_ERROR'
  | 'PRESIGN_ERROR'
  | 'CONFIG_ERROR'
  | 'METHOD_NOT_ALLOWED'
  | 'INTERNAL_ERROR';

export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  error: {
    code: ApiErrorCode;
    details: string;
  };
}

export interface UploadedFileData {
  id: string;
  originalName: string;
  key: string;
  mimeType: string;
  size: number;
  url: string | null;
}

export interface MultipleUploadItemResult {
  index: number;
  originalName: string;
  success: boolean;
  data?: UploadedFileData;
  error?: {
    code: ApiErrorCode;
    details: string;
  };
}

export interface MultipleUploadResponseData {
  total: number;
  succeeded: number;
  failed: number;
  results: MultipleUploadItemResult[];
}

export interface FileMetadataData {
  key: string;
  contentType: string;
  contentLength: number;
  lastModified: string | null;
  etag: string | null;
  url: string | null;
}

export interface PresignedUploadData {
  id: string;
  key: string;
  uploadUrl: string;
  method: 'PUT';
  expiresIn: number;
  contentType: string;
  publicUrl: string | null;
}

export interface ParsedMultipartFile {
  fieldName: string;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
  size: number;
}
