import { describe, expect, it } from 'vitest';
import {
  CURRENT_PBKDF2_ITERATIONS,
  hashPassword,
  isHashedPassword,
  needsRehash,
  verifyPassword,
} from '@/lib/member-auth';

describe('member password hashing', () => {
  it('hashes with PBKDF2 at the current iteration count and verifies the same password', async () => {
    const stored = await hashPassword('correct horse battery staple');
    expect(isHashedPassword(stored)).toBe(true);
    expect(stored.startsWith(`pbkdf2$sha256$${CURRENT_PBKDF2_ITERATIONS}$`)).toBe(true);
    expect(stored).not.toContain('correct horse battery staple');

    const good = await verifyPassword('correct horse battery staple', stored);
    expect(good).toEqual({ ok: true, legacy: false });

    const bad = await verifyPassword('wrong password', stored);
    expect(bad).toEqual({ ok: false, legacy: false });
  });

  it('uses a fresh salt for every hash', async () => {
    const a = await hashPassword('same-password');
    const b = await hashPassword('same-password');
    expect(a).not.toBe(b);
    expect((await verifyPassword('same-password', a)).ok).toBe(true);
    expect((await verifyPassword('same-password', b)).ok).toBe(true);
  });

  it('remains compatible with Phase 00 120,000-iteration hashes and flags them for rehash', async () => {
    const salt = new Uint8Array(16).fill(7);
    const key = await globalThis.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode('legacy-120k-pass'),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await globalThis.crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations: 120_000, hash: 'SHA-256' },
      key,
      256
    );
    const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
    const oldHash = `pbkdf2$sha256$120000$${b64(salt)}$${b64(new Uint8Array(bits))}`;

    expect(await verifyPassword('legacy-120k-pass', oldHash)).toEqual({ ok: true, legacy: false });
    expect(needsRehash(oldHash)).toBe(true);
  });

  it('accepts a legacy plaintext record once and flags it for rehash', async () => {
    const result = await verifyPassword('legacy-password', 'legacy-password');
    expect(result).toEqual({ ok: true, legacy: true });
    expect(needsRehash('legacy-password')).toBe(true);
  });

  it('rejects malformed, invalid base64, unsupported version, and unbounded iteration counts without throwing', async () => {
    expect(await verifyPassword('x', 'pbkdf2$sha256$120000$onlythreeparts')).toEqual({ ok: false, legacy: false });
    expect(await verifyPassword('x', 'pbkdf2$sha256$1000$c2FsdA==$aGFzaA==')).toEqual({ ok: false, legacy: false });
    expect(await verifyPassword('x', 'pbkdf2$sha256$999999999$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=')).toEqual({ ok: false, legacy: false });
    expect(await verifyPassword('x', 'pbkdf2$sha256$120000.5$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=')).toEqual({ ok: false, legacy: false });
    expect(await verifyPassword('x', 'pbkdf2$sha256$310000$!!!badbase64!!!$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=')).toEqual({ ok: false, legacy: false });
    expect(await verifyPassword('x', 'pbkdf2$sha512$310000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=')).toEqual({ ok: false, legacy: false });
    expect(await verifyPassword('x', null)).toEqual({ ok: false, legacy: false });
  });

  it('does not need a rehash for the current iteration count', async () => {
    const stored = await hashPassword('current');
    expect(needsRehash(stored)).toBe(false);
  });
});
