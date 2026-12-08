import 'server-only';
import { ApiError } from '../errors/api-errors';

interface RateBucket {
  count: number;
  resetAt: number;
}

/**
 * In-memory per-process sliding window limiter for development & single-instance
 * abuse protection. Production multi-instance deployments require an external store
 * (e.g. Redis / Edge rate limiter) as documented in the Phase 08 deployment gate.
 */
const devRateBuckets = new Map<string, RateBucket>();

export function enforceRateLimit(
  key: string,
  limit: number,
  windowMs: number
): void {
  const now = Date.now();
  if (devRateBuckets.size > 5000) {
    for (const [k, b] of devRateBuckets.entries()) {
      if (b.resetAt <= now) devRateBuckets.delete(k);
    }
  }
  const cur = devRateBuckets.get(key);
  if (!cur || cur.resetAt <= now) {
    devRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  cur.count += 1;
  if (cur.count > limit) {
    throw new ApiError('RATE_LIMITED', 'Too many requests. Please wait briefly and try again.', {
      retryable: true,
    });
  }
}

export function clearRateLimiterForTests(): void {
  devRateBuckets.clear();
}

export function assertSameOriginForMutation(request: Request): void {
  const origin = request.headers.get('origin');
  if (!origin) return;
  const host = request.headers.get('host');
  if (!host) return;
  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.host !== host) {
      throw new ApiError('FORBIDDEN', 'Cross-origin mutation requests are not permitted.');
    }
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('FORBIDDEN', 'Malformed Origin header.');
  }
}

export async function readJsonBodyBounded<T = unknown>(
  request: Request,
  maxBytes: number
): Promise<T> {
  const ct = (request.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json')) {
    throw new ApiError('INVALID_REQUEST', 'Content-Type must be application/json.');
  }

  const contentLength = request.headers.get('content-length');
  if (contentLength) {
    const declared = Number(contentLength);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new ApiError(
        'PAYLOAD_TOO_LARGE',
        `Request payload (${declared} bytes) exceeds limit (${maxBytes} bytes).`
      );
    }
  }

  const reader = request.body?.getReader();
  if (!reader) {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > maxBytes) {
      throw new ApiError('PAYLOAD_TOO_LARGE', 'Request payload exceeds size limit.');
    }
    try {
      return JSON.parse(raw) as T;
    } catch {
      throw new ApiError('INVALID_REQUEST', 'Malformed JSON body.');
    }
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          /* ignore */
        }
        throw new ApiError('PAYLOAD_TOO_LARGE', `Request payload exceeds ${maxBytes} byte limit.`);
      }
      chunks.push(value);
    }
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const ch of chunks) {
    merged.set(ch, offset);
    offset += ch.byteLength;
  }

  try {
    const decoded = new TextDecoder().decode(merged);
    return JSON.parse(decoded) as T;
  } catch {
    throw new ApiError('INVALID_REQUEST', 'Malformed JSON request body.');
  }
}

export async function readBinaryBodyBounded(
  request: Request,
  maxBytes: number
): Promise<Uint8Array> {
  const contentLength = request.headers.get('content-length');
  if (contentLength) {
    const declared = Number(contentLength);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new ApiError('PAYLOAD_TOO_LARGE', `Binary upload exceeds ${maxBytes} byte limit.`);
    }
  }

  const reader = request.body?.getReader();
  if (!reader) {
    const buf = new Uint8Array(await request.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw new ApiError('PAYLOAD_TOO_LARGE', `Binary upload exceeds ${maxBytes} byte limit.`);
    }
    return buf;
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          /* ignore */
        }
        throw new ApiError('PAYLOAD_TOO_LARGE', `Binary upload exceeds ${maxBytes} byte limit.`);
      }
      chunks.push(value);
    }
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const ch of chunks) {
    merged.set(ch, offset);
    offset += ch.byteLength;
  }
  return merged;
}

export function logBackendEvent(entry: {
  requestId: string;
  operation: string;
  outcome: 'ok' | 'error';
  code?: string;
  durationMs: number;
  resourceId?: string;
}): void {
  // Structured non-secret operational logging (never logs tokens, keys, emails, or project bodies)
  if (process.env.NODE_ENV === 'test') return;
  console.info(
    JSON.stringify({
      ts: new Date().toISOString(),
      req: entry.requestId,
      op: entry.operation,
      res: entry.outcome,
      ...(entry.code ? { code: entry.code } : {}),
      ms: entry.durationMs,
      ...(entry.resourceId ? { resource: entry.resourceId } : {}),
    })
  );
}
