/**
 * Local member credential hashing for CanvasCraft's browser-only member portal.
 *
 * NOTE: Client-side IndexedDB credential storage is a local demonstration
 * feature only and must not be treated as production authentication.
 *
 * Credential format:
 *   pbkdf2$sha256$<iterations>$<base64 salt>$<base64 derived key>
 *
 * Legacy records (v0.1.0) stored the raw password in `passwordHash`; those are
 * accepted once and should be upgraded by the caller after a successful login.
 * Older 120,000-iteration PBKDF2 hashes remain verifiable and are flagged by
 * `needsRehash` for transparent upgrade to the current work factor.
 */

const PREFIX = 'pbkdf2$sha256$';
export const CURRENT_PBKDF2_ITERATIONS = 310_000;
export const MIN_PBKDF2_ITERATIONS = 10_000;
export const MAX_PBKDF2_ITERATIONS = 2_000_000;
const SALT_MIN_BYTES = 16;
const SALT_MAX_BYTES = 64;
const KEY_BITS = 256;
const KEY_BYTES = KEY_BITS / 8;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

function fromBase64Strict(value: string): Uint8Array | null {
  if (!value || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    return null;
  }
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function getCrypto(): Crypto {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle || !cryptoObj?.getRandomValues) {
    throw new Error('Web Crypto is unavailable in this browser context.');
  }
  return cryptoObj;
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const cryptoObj = getCrypto();
  const key = await cryptoObj.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await cryptoObj.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations, hash: 'SHA-256' },
    key,
    KEY_BITS
  );
  return new Uint8Array(bits);
}

export function isHashedPassword(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(PREFIX);
}

interface ParsedCredential {
  iterations: number;
  salt: Uint8Array;
  expected: Uint8Array;
}

function parseStoredCredential(stored: string): ParsedCredential | null {
  if (!isHashedPassword(stored)) return null;
  const parts = stored.split('$');
  // pbkdf2 $ sha256 $ iterations $ salt $ hash
  if (parts.length !== 5 || parts[0] !== 'pbkdf2' || parts[1] !== 'sha256') return null;
  if (!/^\d+$/.test(parts[2])) return null;
  const iterations = Number(parts[2]);
  if (
    !Number.isSafeInteger(iterations) ||
    iterations < MIN_PBKDF2_ITERATIONS ||
    iterations > MAX_PBKDF2_ITERATIONS
  ) {
    return null;
  }
  const salt = fromBase64Strict(parts[3]);
  const expected = fromBase64Strict(parts[4]);
  if (!salt || !expected) return null;
  if (salt.length < SALT_MIN_BYTES || salt.length > SALT_MAX_BYTES) return null;
  if (expected.length !== KEY_BYTES) return null;

  return { iterations, salt, expected };
}

export async function hashPassword(password: string): Promise<string> {
  if (!password) throw new Error('Password is required.');
  const salt = getCrypto().getRandomValues(new Uint8Array(SALT_MIN_BYTES));
  const derived = await derive(password, salt, CURRENT_PBKDF2_ITERATIONS);
  return `${PREFIX}${CURRENT_PBKDF2_ITERATIONS}$${toBase64(salt)}$${toBase64(derived)}`;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    const byteA = i < a.length ? a[i] : 0;
    const byteB = i < b.length ? b[i] : 0;
    diff |= byteA ^ byteB;
  }
  return diff === 0;
}

export async function verifyPassword(
  password: string,
  stored: string | undefined | null
): Promise<{ ok: boolean; legacy: boolean }> {
  if (!stored || typeof password !== 'string') return { ok: false, legacy: false };

  if (!isHashedPassword(stored)) {
    // Reject obvious malformed hashed-like strings such as "pbkdf2$..." or empty values.
    if (stored.startsWith('pbkdf2$')) {
      return { ok: false, legacy: false };
    }
    const encoder = new TextEncoder();
    return { ok: timingSafeEqual(encoder.encode(password), encoder.encode(stored)), legacy: true };
  }

  const parsed = parseStoredCredential(stored);
  if (!parsed) return { ok: false, legacy: false };

  try {
    const actual = await derive(password, parsed.salt, parsed.iterations);
    return { ok: timingSafeEqual(actual, parsed.expected), legacy: false };
  } catch {
    return { ok: false, legacy: false };
  }
}

/** True when the stored credential should be upgraded to the current format. */
export function needsRehash(stored: string | undefined | null): boolean {
  if (!stored) return true;
  const parsed = parseStoredCredential(stored);
  if (!parsed) return true;
  return parsed.iterations < CURRENT_PBKDF2_ITERATIONS;
}
