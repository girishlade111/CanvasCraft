/**
 * Local member credential hashing for CanvasCraft's browser-only member portal.
 *
 * Passwords are never stored in plaintext. Format:
 *   pbkdf2$sha256$<iterations>$<base64 salt>$<base64 derived key>
 *
 * Legacy records (v0.1.0) stored the raw password in `passwordHash`; those are
 * still accepted once and should be upgraded by the caller after a successful
 * login (`needsRehash` returns true).
 */

const PREFIX = 'pbkdf2$sha256$';
const ITERATIONS = 120_000;
const KEY_BITS = 256;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function getCrypto(): Crypto {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle) {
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

export async function hashPassword(password: string): Promise<string> {
  if (!password) throw new Error('Password is required.');
  const salt = getCrypto().getRandomValues(new Uint8Array(16));
  const derived = await derive(password, salt, ITERATIONS);
  return `${PREFIX}${ITERATIONS}$${toBase64(salt)}$${toBase64(derived)}`;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function verifyPassword(
  password: string,
  stored: string | undefined | null
): Promise<{ ok: boolean; legacy: boolean }> {
  if (!stored) return { ok: false, legacy: false };

  if (!isHashedPassword(stored)) {
    // Legacy plaintext record: constant-time compare on encoded bytes.
    const encoder = new TextEncoder();
    return { ok: timingSafeEqual(encoder.encode(password), encoder.encode(stored)), legacy: true };
  }

  const parts = stored.split('$');
  // pbkdf2 $ sha256 $ iterations $ salt $ hash
  if (parts.length !== 5) return { ok: false, legacy: false };
  const iterations = Number(parts[2]);
  if (!Number.isFinite(iterations) || iterations < 10_000) return { ok: false, legacy: false };
  try {
    const salt = fromBase64(parts[3]);
    const expected = fromBase64(parts[4]);
    const actual = await derive(password, salt, iterations);
    return { ok: timingSafeEqual(actual, expected), legacy: false };
  } catch {
    return { ok: false, legacy: false };
  }
}

/** True when the stored credential should be upgraded to the current format. */
export function needsRehash(stored: string | undefined | null): boolean {
  if (!stored || !isHashedPassword(stored)) return true;
  const parts = stored.split('$');
  return parts.length !== 5 || Number(parts[2]) < ITERATIONS;
}
