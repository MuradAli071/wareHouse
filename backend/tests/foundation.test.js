import assert from 'node:assert/strict';
import { test } from 'node:test';
import Database from 'better-sqlite3';
import {
  createUploadFilename,
  imageFileFilter,
  upload,
  uploadLimits,
} from '../src/middleware/uploadMiddleware.js';
import { initializeDatabase } from '../src/database/initializeDatabase.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function createTemporaryDatabase(t) {
  const directory = mkdtempSync(join(tmpdir(), 'warehouse-foundation-'));
  const connection = new Database(join(directory, 'test.sqlite'));
  t.after(() => {
    if (connection.open) {
      connection.close();
    }
    rmSync(directory, { recursive: true, force: true });
  });
  return connection;
}

test('database initialization is repeatable and records the assets migration', (t) => {
  const connection = createTemporaryDatabase(t);

  initializeDatabase(connection);
  initializeDatabase(connection);

  const tables = connection
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all()
    .map(({ name }) => name);
  const migrations = connection
    .prepare('SELECT id FROM schema_migrations ORDER BY id')
    .all()
    .map(({ id }) => id);

  assert.deepEqual(tables, ['asset_movements', 'assets', 'schema_migrations', 'sqlite_sequence']);
  assert.deepEqual(migrations, [
    '001_create_assets.sql',
    '002_add_assets_created_at_index.sql',
    '003_add_assets_image_path_index.sql',
    '004_add_asset_locations_status_and_movements.sql',
  ]);
});

test('Multer is configured with the default 5 MB limit', () => {
  assert.ok(upload);
  assert.equal(uploadLimits.fileSize, 5 * 1024 * 1024);
});

test('image filter accepts supported matching MIME types and extensions', () => {
  const supportedImages = [
    { originalname: 'photo.jpg', mimetype: 'image/jpeg' },
    { originalname: 'photo.jpeg', mimetype: 'image/jpeg' },
    { originalname: 'photo.png', mimetype: 'image/png' },
    { originalname: 'photo.webp', mimetype: 'image/webp' },
  ];

  for (const file of supportedImages) {
    imageFileFilter({}, file, (error, accepted) => {
      assert.ifError(error);
      assert.equal(accepted, true);
    });
  }
});

test('image filter rejects mismatched or unsupported files', () => {
  imageFileFilter({}, { originalname: 'photo.png', mimetype: 'image/jpeg' }, (error) => {
    assert.equal(error.statusCode, 400);
  });
  imageFileFilter({}, { originalname: 'document.pdf', mimetype: 'application/pdf' }, (error) => {
    assert.equal(error.statusCode, 400);
  });
});

test('upload filenames are unique and retain only the normalized extension', () => {
  const firstFilename = createUploadFilename('my image.JPEG');
  const secondFilename = createUploadFilename('my image.JPEG');

  assert.notEqual(firstFilename, secondFilename);
  assert.match(firstFilename, /^[0-9a-f-]{36}\.jpeg$/);
});
