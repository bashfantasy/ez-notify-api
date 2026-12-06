import { randomBytes } from 'node:crypto';
import { EncryptionService } from './encryption.service.js';

describe('EncryptionService', () => {
  const keyA = randomBytes(32).toString('base64');
  const keyB = randomBytes(32).toString('base64');

  it('encrypts and decrypts UTF-8 secrets cleanly with random IV', () => {
    const svc = new EncryptionService(keyA);
    const c1 = svc.encrypt('my-secret-token-數位蜂鳥');
    const c2 = svc.encrypt('my-secret-token-數位蜂鳥');

    expect(c1).toMatch(/^v1:/);
    expect(c1).not.toEqual(c2);
    expect(svc.decrypt(c1)).toBe('my-secret-token-數位蜂鳥');
    expect(svc.decrypt(c2)).toBe('my-secret-token-數位蜂鳥');
  });

  it('rejects decryption with a different key or tampered ciphertext', () => {
    const svcA = new EncryptionService(keyA);
    const svcB = new EncryptionService(keyB);
    const cipher = svcA.encrypt('top-secret');

    const parts = cipher.split(':');
    const tamperedBuf = Buffer.from(parts[3], 'base64');
    tamperedBuf[0] ^= 0xff;
    parts[3] = tamperedBuf.toString('base64');
    const tampered = parts.join(':');

    expect(() => svcB.decrypt(cipher)).toThrow();
    expect(() => svcA.decrypt(tampered)).toThrow();
    expect(() => svcA.decrypt('invalid')).toThrow();
  });

  it('masks secret values exposing at most the last 4 characters', () => {
    expect(
      EncryptionService.maskSecret('e0be9688e688f2af910714b68edb592d'),
    ).toBe('••••592d');
    expect(EncryptionService.maskSecret('abc')).toBe('••••');
    expect(EncryptionService.maskSecret('')).toBe('');
    expect(EncryptionService.maskSecret(null)).toBe('');
  });
});
