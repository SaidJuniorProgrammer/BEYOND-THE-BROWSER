import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { AuthTokenPayload, UserPublic } from './types';

const DEV_FALLBACK_SECRET = crypto
  .createHash('sha256')
  .update('fieldops-local-dev-only-override-via-env')
  .digest('hex');

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret && secret.length >= 16) {
    return secret;
  }
  return DEV_FALLBACK_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuffer = Buffer.from(keyHex, 'hex');
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

export function issueToken(user: UserPublic): { token: string; expiresAt: string; jti: string } {
  const jti = crypto.randomUUID();
  const expiresInSeconds = 7 * 24 * 60 * 60; // 7 days for offline field resilience
  const expiresAt = new Date(Date.now() + expiresInSeconds * 1000).toISOString();

  const payload: AuthTokenPayload = {
    sub: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    unit: user.unit,
    jti,
  };

  const token = jwt.sign(payload, getJwtSecret(), {
    expiresIn: expiresInSeconds,
  });

  return { token, expiresAt, jti };
}

export function verifyToken(token: string): AuthTokenPayload {
  return jwt.verify(token, getJwtSecret()) as AuthTokenPayload;
}
