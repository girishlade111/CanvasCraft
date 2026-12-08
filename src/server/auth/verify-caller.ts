import 'server-only';
import { getFirebaseAdmin } from '../database/firebase-admin-client';
import { ApiError } from '../errors/api-errors';
import type { VerifiedCaller } from '../repositories/contracts';

type TestTokenVerifier = (token: string) => Promise<VerifiedCaller | null>;
let activeTestVerifier: TestTokenVerifier | null = null;

/**
 * Allows Vitest contract tests ONLY (NODE_ENV === 'test' && VITEST) to inject a deterministic
 * synthetic multi-account token verifier without adding any bypass to production/dev runtime.
 */
export function setTestTokenVerifierForTests(verifier: TestTokenVerifier | null): void {
  if (process.env.NODE_ENV !== 'test' || !process.env.VITEST) {
    throw new Error('Test token verifier cannot be enabled outside Vitest test runtime.');
  }
  activeTestVerifier = verifier;
}

export function extractBearerToken(request: Request): string {
  // Explicitly reject query-string tokens to prevent credential leakage in server logs/referrers
  const url = new URL(request.url);
  if (url.searchParams.has('token') || url.searchParams.has('access_token') || url.searchParams.has('idToken')) {
    throw new ApiError('UNAUTHENTICATED', 'Authentication tokens must be sent in the Authorization header, never in query parameters.');
  }

  const rawHeader = request.headers.get('authorization') || request.headers.get('Authorization') || '';
  if (!rawHeader) {
    throw new ApiError('UNAUTHENTICATED', 'Missing Authorization: Bearer token.');
  }

  const parts = rawHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
    throw new ApiError('UNAUTHENTICATED', 'Malformed Authorization header. Expected "Bearer <token>".');
  }

  const token = parts[1].trim();
  if (token.length < 16 || token.length > 8192) {
    throw new ApiError('UNAUTHENTICATED', 'Invalid authentication token format.');
  }
  return token;
}

/**
 * Verifies the caller's Firebase ID token server-side via Firebase Admin SDK.
 * Never trusts client-supplied userId, ownerId, email, or role fields.
 */
export async function verifyAuthenticatedCaller(
  request: Request,
  opts: { checkRevoked?: boolean } = {}
): Promise<VerifiedCaller> {
  const token = extractBearerToken(request);

  if (process.env.NODE_ENV === 'test' && process.env.VITEST && activeTestVerifier) {
    const synthetic = await activeTestVerifier(token);
    if (!synthetic || !synthetic.uid) {
      throw new ApiError('UNAUTHENTICATED', 'Authentication token rejected or expired.');
    }
    return synthetic;
  }

  const admin = getFirebaseAdmin();
  try {
    const decoded = await admin.auth.verifyIdToken(token, Boolean(opts.checkRevoked));
    if (!decoded || !decoded.uid) {
      throw new ApiError('UNAUTHENTICATED', 'Verified token is missing user subject claim.');
    }
    if (decoded.aud && decoded.aud !== admin.projectId) {
      throw new ApiError('UNAUTHENTICATED', 'Token audience does not match configured Firebase project.');
    }
    if (opts.checkRevoked) {
      const userRecord = await admin.auth.getUser(decoded.uid);
      if (userRecord.disabled) {
        throw new ApiError('FORBIDDEN', 'Account is disabled.');
      }
    }
    const displayNameClaim =
      typeof decoded.name === 'string' && decoded.name.trim()
        ? decoded.name.trim()
        : typeof decoded.email === 'string'
          ? decoded.email.split('@')[0]
          : 'CanvasCraft User';

    return {
      uid: decoded.uid,
      email: typeof decoded.email === 'string' ? decoded.email : '',
      emailVerified: Boolean(decoded.email_verified),
      displayName: displayNameClaim,
    };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
    if (code === 'auth/id-token-expired') {
      throw new ApiError('UNAUTHENTICATED', 'Session expired. Sign in again to continue.');
    }
    if (code === 'auth/id-token-revoked') {
      throw new ApiError('UNAUTHENTICATED', 'Session was revoked. Sign in again to continue.');
    }
    throw new ApiError('UNAUTHENTICATED', 'Invalid authentication credentials.');
  }
}
