import 'server-only';
import { NextResponse } from 'next/server';
import type { ApiErrorCode, ApiErrorResponse } from '@/lib/cloud-types';

const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INVALID_REQUEST: 400,
  REVISION_CONFLICT: 409,
  QUOTA_EXCEEDED: 413,
  PAYLOAD_TOO_LARGE: 413,
  INVALID_ASSET: 422,
  STORAGE_UNAVAILABLE: 503,
  PROVIDER_UNAVAILABLE: 503,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly retryable: boolean;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    code: ApiErrorCode,
    message: string,
    opts: { status?: number; retryable?: boolean; fieldErrors?: Record<string, string> } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = opts.status ?? STATUS_BY_CODE[code] ?? 500;
    this.retryable =
      opts.retryable ??
      (code === 'RATE_LIMITED' || code === 'PROVIDER_UNAVAILABLE' || code === 'STORAGE_UNAVAILABLE');
    this.fieldErrors = opts.fieldErrors;
  }
}

export function createRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `req_${globalThis.crypto.randomUUID().slice(0, 12)}`;
  }
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export const PRIVATE_SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, private',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
};

export function jsonOk<T>(payload: T, status = 200, requestId?: string): NextResponse {
  const headers: Record<string, string> = { ...PRIVATE_SECURITY_HEADERS };
  if (requestId) headers['X-Request-Id'] = requestId;
  return NextResponse.json(payload, { status, headers });
}

export function jsonError(err: unknown, requestId = createRequestId()): NextResponse<ApiErrorResponse> {
  if (err instanceof ApiError) {
    const body: ApiErrorResponse = {
      error: {
        code: err.code,
        message: err.message,
        requestId,
        retryable: err.retryable,
        ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
      },
    };
    return NextResponse.json(body, {
      status: err.status,
      headers: { ...PRIVATE_SECURITY_HEADERS, 'X-Request-Id': requestId },
    });
  }

  const body: ApiErrorResponse = {
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred while processing your request.',
      requestId,
      retryable: false,
    },
  };
  return NextResponse.json(body, {
    status: 500,
    headers: { ...PRIVATE_SECURITY_HEADERS, 'X-Request-Id': requestId },
  });
}
