import { describe, expect, it } from 'vitest';
import { hashPassword, isHashedPassword, needsRehash, verifyPassword } from '@/lib/member-auth';

describe('member password hashing', () => {
  it('hashes with PBKDF2 and verifies the same password', async () => {
    const stored = await hashPassword('correct horse battery staple');
    expect(isHashedPassword(stored)).toBe(true);
    expect(stored.startsWith('pbkdf2$sha256$120000$')).toBe(true);
    expect(stored).not.toContain('correct horse battery staple');

    const good = await verifyPassword('correct horse battery staple', stored);
    expect(good.ok).toBe(true);
    expect(good.legacy).toBe(false);

    const bad = await verifyPassword('wrong password', stored);
    expect(bad.ok).toBe(false);
  });

  it('uses a fresh salt for every hash', async () => {
    const a = await hashPassword('same-password');
    const b = await hashPassword('same-password');
    expect(a).not.toBe(b);
    expect((await verifyPassword('same-password', a)).ok).toBe(true);
    expect((await verifyPassword('same-password', b)).ok).toBe(true);
  });

  it('accepts a legacy plaintext record once and flags it for rehash', async () => {
    const result = await verifyPassword('legacy-password', 'legacy-password');
    expect(result).toEqual({ ok: true, legacy: true });
    expect(needsRehash('legacy-password')).toBe(true);
  });

  it('rejects malformed stored hashes without throwing', async () => {
    expect(await verifyPassword('x', 'pbkdf2$sha256$120000$onlythreeparts')).toEqual({ ok: false, legacy: false });
    expect(await verifyPassword('x', 'pbkdf2$sha256$1000$c2FsdA==$aGFzaA==')).toEqual({ ok: false, legacy: false });
    expect(await verifyPassword('x', null)).toEqual({ ok: false, legacy: false });
  });

  it('does not need a rehash for the current iteration count', async () => {
    const stored = await hashPassword('current');
    expect(needsRehash(stored)).toBe(false);
  });
});
