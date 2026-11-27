import { createHash, randomBytes } from 'node:crypto';
import { HttpError } from '../utils/httpError.js';
import { decodeCredentialPart, passwordMatches } from '../utils/passwordCredential.js';

const cookieName = 'warehouse_session';
const defaultSessionTtlSeconds = 8 * 60 * 60;
const sessionTokenPattern = /^[A-Za-z0-9_-]{43}$/;

function sessionKey(token) {
  return createHash('sha256').update(token).digest('hex');
}

function readCookie(cookieHeader) {
  if (typeof cookieHeader !== 'string') {
    return null;
  }

  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== cookieName) {
      continue;
    }

    const value = part.slice(separator + 1).trim();
    return sessionTokenPattern.test(value) ? value : null;
  }
  return null;
}

function createCookie(token, maxAge, secure, sameSite) {
  const attributes = [
    `${cookieName}=${token}`,
    'Path=/',
    'HttpOnly',
    `SameSite=${sameSite[0].toUpperCase()}${sameSite.slice(1)}`,
    `Max-Age=${maxAge}`,
  ];
  if (secure) {
    attributes.push('Secure');
  }
  return attributes.join('; ');
}

export function createAuthService({
  operators,
  secureCookies = true,
  sameSite = 'strict',
  sessionTtlSeconds = defaultSessionTtlSeconds,
  now = Date.now,
} = {}) {
  if (!Array.isArray(operators) || operators.length === 0) {
    throw new TypeError('Configure at least one warehouse operator before starting the API.');
  }
  if (!Number.isSafeInteger(sessionTtlSeconds) || sessionTtlSeconds < 60) {
    throw new TypeError('Session lifetime must be at least 60 seconds.');
  }
  if (!['strict', 'lax', 'none'].includes(sameSite) || (sameSite === 'none' && !secureCookies)) {
    throw new TypeError('Cookie SameSite must be strict or lax, or none with Secure cookies.');
  }

  const operatorByUsername = new Map();
  for (const operator of operators) {
    if (!operator || typeof operator !== 'object' || Array.isArray(operator)) {
      throw new TypeError('Each configured operator must be an object.');
    }

    const username = typeof operator.username === 'string' ? operator.username.trim() : '';
    if (!/^[A-Za-z0-9._-]{1,64}$/.test(username)) {
      throw new TypeError('Operator usernames may contain letters, numbers, periods, underscores, and hyphens.');
    }

    const normalizedUsername = username.toLowerCase();
    if (operatorByUsername.has(normalizedUsername)) {
      throw new TypeError('Configured operator usernames must be unique.');
    }
    operatorByUsername.set(normalizedUsername, {
      username,
      salt: decodeCredentialPart(operator.salt, 16, 'Operator salt'),
      passwordHash: decodeCredentialPart(operator.passwordHash, 64, 'Operator password hash'),
    });
  }

  const sessions = new Map();
  const dummySalt = randomBytes(16);
  const dummyHash = randomBytes(64);

  return {
    async login(usernameInput, passwordInput) {
      if (
        typeof usernameInput !== 'string' ||
        typeof passwordInput !== 'string' ||
        passwordInput.length > 1024
      ) {
        throw new HttpError(400, 'Username and password are required.');
      }

      const usernameKey = usernameInput.trim().toLowerCase();
      const operator = operatorByUsername.get(usernameKey);
      const matched = await passwordMatches(
        passwordInput,
        operator?.salt ?? dummySalt,
        operator?.passwordHash ?? dummyHash,
      );
      if (!operator || !matched) {
        throw new HttpError(401, 'Invalid username or password.');
      }

      const token = randomBytes(32).toString('base64url');
      const expiresAt = now() + sessionTtlSeconds * 1000;
      sessions.set(sessionKey(token), { username: operator.username, expiresAt });
      return {
        operator: { username: operator.username },
        cookie: createCookie(token, sessionTtlSeconds, secureCookies, sameSite),
      };
    },

    authenticate(cookieHeader) {
      const token = readCookie(cookieHeader);
      if (!token) {
        return null;
      }

      const key = sessionKey(token);
      const session = sessions.get(key);
      if (!session) {
        return null;
      }
      if (session.expiresAt <= now()) {
        sessions.delete(key);
        return null;
      }
      if (!operatorByUsername.has(session.username.toLowerCase())) {
        sessions.delete(key);
        return null;
      }

      return { username: session.username };
    },

    logout(cookieHeader) {
      const token = readCookie(cookieHeader);
      if (token) {
        sessions.delete(sessionKey(token));
      }
      return createCookie('', 0, secureCookies, sameSite);
    },
  };
}
