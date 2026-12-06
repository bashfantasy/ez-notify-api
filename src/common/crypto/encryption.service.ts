import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';

const CIPHER_PREFIX = 'v1';
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

export const ENCRYPTION_KEY_TOKEN = Symbol('ENCRYPTION_KEY_TOKEN');

@Injectable()
export class EncryptionService {
  private readonly key: Buffer;

  constructor(
    @Optional() @Inject(ENCRYPTION_KEY_TOKEN) rawKey?: string,
  ) {
    const secret = rawKey ?? process.env['SETTINGS_ENCRYPTION_KEY'];
    if (!secret || secret.trim().length < 16) {
      throw new Error(
        'SETTINGS_ENCRYPTION_KEY must be configured with at least 16 characters',
      );
    }
    const decoded = Buffer.from(secret.trim(), 'base64');
    this.key =
      decoded.length === 32
        ? decoded
        : createHash('sha256').update(secret.trim()).digest();
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return `${CIPHER_PREFIX}:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
  }

  decrypt(payload: string): string {
    const parts = payload.split(':');
    if (parts.length !== 4 || parts[0] !== CIPHER_PREFIX) {
      throw new Error('Invalid encrypted payload format');
    }
    const iv = Buffer.from(parts[1], 'base64');
    const tag = Buffer.from(parts[2], 'base64');
    const ciphertext = Buffer.from(parts[3], 'base64');
    const decipher = createDecipheriv(ALGORITHM, this.key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }

  static maskSecret(value: string | null | undefined): string {
    if (!value) {
      return '';
    }
    if (value.length <= 4) {
      return '••••';
    }
    return `••••${value.slice(-4)}`;
  }
}
