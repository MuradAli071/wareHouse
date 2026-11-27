import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const migrationsDirectory = join(dirname(fileURLToPath(import.meta.url)), 'migrations');

export function initializeDatabase(connection) {
  if (!connection || typeof connection.exec !== 'function') {
    throw new TypeError('A SQLite database connection is required to run migrations.');
  }

  connection.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const migrationFiles = readdirSync(migrationsDirectory)
    .filter((fileName) => /^\d+_.+\.sql$/i.test(fileName))
    .sort();

  for (const fileName of migrationFiles) {
    const alreadyApplied = connection
      .prepare('SELECT 1 FROM schema_migrations WHERE id = ?')
      .get(fileName);
    if (alreadyApplied) {
      continue;
    }

    const migrationSql = readFileSync(join(migrationsDirectory, fileName), 'utf8');
    const applyMigration = connection.transaction(() => {
      connection.exec(migrationSql);
      connection
        .prepare('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)')
        .run(fileName, new Date().toISOString());
    });

    applyMigration.immediate();
  }

  return connection;
}
