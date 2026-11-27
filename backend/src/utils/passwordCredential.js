import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const deriveKey = promisify(scryptCallback);
const keyLength = 64;
const scryptOptions = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function createPasswordCredential(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 1024) {
    throw new TypeError('Passwords must contain between 12 and 1024 characters.');
  }

  const salt = randomBytes(16);
  const passwordHash = await deriveKey(password, salt, keyLength, scryptOptions);
  return {
    salt: salt.toString('base64url'),
    passwordHash: passwordHash.toString('base64url'),
  };
}

export function decodeCredentialPart(value, expectedLength, label) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new TypeError(`${label} must be a base64url string.`);
  }

  const decoded = Buffer.from(value, 'base64url');
  if (decoded.length !== expectedLength || decoded.toString('base64url') !== value) {
    throw new TypeError(`${label} has an invalid length or encoding.`);
  }
  return decoded;
}

export async function passwordMatches(password, salt, expectedHash) {
  const actualHash = await deriveKey(password, salt, keyLength, scryptOptions);
  return timingSafeEqual(actualHash, expectedHash);
}
