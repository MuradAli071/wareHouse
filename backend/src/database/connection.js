import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATABASE_PATH } from '../config/environment.js';

const moduleDirectory = dirname(fileURLToPath(import.meta.url));
const backendDirectory = resolve(moduleDirectory, '../..');
const databasePath = isAbsolute(DATABASE_PATH)
  ? DATABASE_PATH
  : resolve(backendDirectory, DATABASE_PATH);

mkdirSync(dirname(databasePath), { recursive: true });

export const database = new Database(databasePath);
database.pragma('foreign_keys = ON');
database.pragma('journal_mode = WAL');
database.pragma('busy_timeout = 5000');

export function closeDatabase() {
  if (database.open) {
    database.close();
  }
}
