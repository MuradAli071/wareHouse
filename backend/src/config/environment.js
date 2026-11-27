import dotenv from 'dotenv';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const configDirectory = dirname(fileURLToPath(import.meta.url));
const backendDirectory = resolve(configDirectory, '../..');

dotenv.config({ path: resolve(backendDirectory, '.env') });

function positiveNumber(value, name, fallback) {
  const parsed = Number(value ?? fallback);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive number.`);
  }
  return parsed;
}

const port = Number(process.env.PORT ?? 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}

const configuredUploadDirectory = process.env.UPLOAD_DIR || './src/uploads';

export const HOST = process.env.HOST || '0.0.0.0';
export const PORT = port;
export const CLIENT_ORIGINS = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
export const DATABASE_PATH = process.env.DATABASE_PATH || './src/database/warehouse.sqlite';
export const WAREHOUSE_OPERATORS_JSON = process.env.WAREHOUSE_OPERATORS_JSON || '';
export const WAREHOUSE_TIME_ZONE = process.env.WAREHOUSE_TIME_ZONE || 'Asia/Karachi';
try {
  new Intl.DateTimeFormat('en-US', { timeZone: WAREHOUSE_TIME_ZONE });
} catch {
  throw new Error('WAREHOUSE_TIME_ZONE must be a valid IANA time zone.');
}
const secureCookieSetting = (process.env.SESSION_COOKIE_SECURE ?? 'true').toLowerCase();
if (secureCookieSetting !== 'true' && secureCookieSetting !== 'false') {
  throw new Error('SESSION_COOKIE_SECURE must be true or false.');
}
export const SESSION_COOKIE_SECURE = secureCookieSetting === 'true';
export const SESSION_COOKIE_SAME_SITE = (process.env.SESSION_COOKIE_SAME_SITE ?? 'strict').toLowerCase();
if (
  !['strict', 'lax', 'none'].includes(SESSION_COOKIE_SAME_SITE) ||
  (SESSION_COOKIE_SAME_SITE === 'none' && !SESSION_COOKIE_SECURE)
) {
  throw new Error('SESSION_COOKIE_SAME_SITE must be strict or lax, or none with Secure cookies.');
}
export const UPLOAD_DIRECTORY = isAbsolute(configuredUploadDirectory)
  ? configuredUploadDirectory
  : resolve(backendDirectory, configuredUploadDirectory);
export const FRONTEND_BUILD_DIRECTORY = resolve(backendDirectory, '../frontend/dist');
export const UPLOAD_MAX_SIZE_BYTES = Math.floor(
  positiveNumber(process.env.UPLOAD_MAX_SIZE_MB, 'UPLOAD_MAX_SIZE_MB', 5) * 1024 * 1024,
);
export const UPLOAD_MAX_SIZE_MB = UPLOAD_MAX_SIZE_BYTES / (1024 * 1024);

if (CLIENT_ORIGINS.length === 0) {
  throw new Error('CLIENT_ORIGIN must contain at least one allowed origin.');
}
