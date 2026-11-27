import assert from 'node:assert/strict';
import { test } from 'node:test';
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initializeDatabase } from '../src/database/initializeDatabase.js';
import { createAssetRepository } from '../src/repositories/assetRepository.js';

function createTemporaryDatabase(t) {
  const directory = mkdtempSync(join(tmpdir(), 'warehouse-assets-test-'));
  const databasePath = join(directory, 'test.sqlite');
  let connection = new Database(databasePath);

  t.after(() => {
    if (connection.open) {
      connection.close();
    }
    rmSync(directory, { recursive: true, force: true });
  });

  initializeDatabase(connection);
  return {
    databasePath,
    get connection() {
      return connection;
    },
    reopen() {
      connection = new Database(databasePath);
      initializeDatabase(connection);
      return connection;
    },
  };
}

test('asset migration preserves existing ledger entries and runs once', (t) => {
  const temporary = createTemporaryDatabase(t);
  const { connection } = temporary;

  connection
    .prepare('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)')
    .run('000_previous_migration.sql', '2026-01-01T00:00:00.000Z');
  initializeDatabase(connection);
  initializeDatabase(connection);

  const migrationIds = connection
    .prepare('SELECT id FROM schema_migrations ORDER BY id')
    .all()
    .map(({ id }) => id);

  assert.deepEqual(migrationIds, [
    '000_previous_migration.sql',
    '001_create_assets.sql',
    '002_add_assets_created_at_index.sql',
    '003_add_assets_image_path_index.sql',
    '004_add_asset_locations_status_and_movements.sql',
  ]);
  const appliedAt = connection
    .prepare('SELECT applied_at FROM schema_migrations WHERE id = ?')
    .get('001_create_assets.sql').applied_at;
  assert.match(appliedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.equal(
    connection.prepare('SELECT COUNT(*) AS count FROM assets').get().count,
    0,
  );
});

test('creates an asset with trimmed fields and a backend-generated UTC timestamp', (t) => {
  const { connection } = createTemporaryDatabase(t);
  const assets = createAssetRepository(connection);
  const before = Date.now();

  const asset = assets.createAsset({
    assetId: '  WH-001  ',
    category: '  Forklift  ',
    imagePath: '  /uploads/forklift.jpg  ',
  });

  assert.equal(asset.asset_id, 'WH-001');
  assert.equal(asset.category, 'Forklift');
  assert.equal(asset.image_path, '/uploads/forklift.jpg');
  assert.equal(asset.status, 'Available');
  assert.equal(asset.updated_at, asset.created_at);
  assert.match(asset.created_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.equal(new Date(asset.created_at).toISOString(), asset.created_at);
  assert.ok(Date.parse(asset.created_at) >= before);
});

test('migration adds location and status fields without changing existing asset records', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'warehouse-assets-legacy-'));
  const connection = new Database(join(directory, 'legacy.sqlite'));
  t.after(() => {
    if (connection.open) {
      connection.close();
    }
    rmSync(directory, { recursive: true, force: true });
  });
  connection.exec(`
    CREATE TABLE schema_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL);
    CREATE TABLE assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_id TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      image_path TEXT,
      created_at TEXT NOT NULL
    );
    INSERT INTO assets (asset_id, category, image_path, created_at)
    VALUES ('WH-LEGACY', 'Forklift', '/uploads/legacy.png', '2025-01-02T03:04:05.000Z');
    INSERT INTO schema_migrations (id, applied_at) VALUES
      ('001_create_assets.sql', '2025-01-02T03:04:05.000Z'),
      ('002_add_assets_created_at_index.sql', '2025-01-02T03:04:05.000Z'),
      ('003_add_assets_image_path_index.sql', '2025-01-02T03:04:05.000Z');
  `);

  initializeDatabase(connection);
  const asset = connection.prepare('SELECT * FROM assets WHERE asset_id = ?').get('WH-LEGACY');

  assert.equal(asset.image_path, '/uploads/legacy.png');
  assert.equal(asset.zone, null);
  assert.equal(asset.status, 'Available');
  assert.equal(asset.updated_at, asset.created_at);
  assert.equal(connection.prepare('SELECT COUNT(*) AS count FROM asset_movements').get().count, 0);
});

test('rejects duplicate asset IDs', (t) => {
  const { connection } = createTemporaryDatabase(t);
  const assets = createAssetRepository(connection);
  const input = { assetId: 'WH-001', category: 'Forklift' };

  assets.createAsset(input);
  assert.throws(() => assets.createAsset(input), { code: 'SQLITE_CONSTRAINT_UNIQUE' });
});

test('rejects empty or whitespace-only asset IDs and categories', (t) => {
  const { connection } = createTemporaryDatabase(t);
  const assets = createAssetRepository(connection);

  assert.throws(() => assets.createAsset({ assetId: '  ', category: 'Forklift' }), /Asset ID/);
  assert.throws(() => assets.createAsset({ assetId: 'WH-001', category: ' \t ' }), /Category/);
});

test('does not accept a client-supplied creation timestamp', (t) => {
  const { connection } = createTemporaryDatabase(t);
  const assets = createAssetRepository(connection);

  assert.throws(
    () => assets.createAsset({ assetId: 'WH-001', category: 'Forklift', created_at: 'yesterday' }),
    /generated by the server/,
  );
});

test('retrieves all assets and retrieves an individual asset by database ID', (t) => {
  const { connection } = createTemporaryDatabase(t);
  const assets = createAssetRepository(connection);
  const first = assets.createAsset({ assetId: 'WH-001', category: 'Forklift' });
  assets.createAsset({ assetId: 'WH-002', category: 'Pallet jack' });

  assert.deepEqual(assets.getAllAssets().map(({ asset_id }) => asset_id), ['WH-002', 'WH-001']);
  assert.equal(assets.getAssetById(first.id).asset_id, 'WH-001');
  assert.equal(assets.getAssetById(999), undefined);
});

test('creates initial location history and records location updates with the operator', (t) => {
  const { connection } = createTemporaryDatabase(t);
  const assets = createAssetRepository(connection);
  const created = assets.createAsset({
    assetId: 'WH-MOVED',
    category: 'Forklift',
    zone: '  A  ',
    aisle: '  03 ',
    shelfBin: '  B-12 ',
    changedBy: 'test-operator',
  });
  const initialHistory = assets.getAssetMovementHistory(created.id);

  assert.equal(created.zone, 'A');
  assert.equal(created.aisle, '03');
  assert.equal(created.shelf_bin, 'B-12');
  assert.equal(initialHistory.length, 1);
  assert.equal(initialHistory[0].moved_by, 'test-operator');
  assert.equal(initialHistory[0].from_zone, null);
  assert.equal(initialHistory[0].to_zone, 'A');

  const updated = assets.updateAsset(created.id, {
    zone: 'B',
    shelfBin: 'C-04',
    status: 'Under repair',
    changedBy: 'another-operator',
  });
  const history = assets.getAssetMovementHistory(created.id);

  assert.equal(updated.zone, 'B');
  assert.equal(updated.shelf_bin, 'C-04');
  assert.equal(updated.status, 'Under repair');
  assert.equal(history.length, 2);
  assert.equal(history[0].moved_by, 'another-operator');
  assert.equal(history[0].from_zone, 'A');
  assert.equal(history[0].to_zone, 'B');
});

test('restores an asset and its movement history after deletion compensation', (t) => {
  const { connection } = createTemporaryDatabase(t);
  const assets = createAssetRepository(connection);
  const created = assets.createAsset({
    assetId: 'WH-RESTORE',
    category: 'Forklift',
    zone: 'A',
    changedBy: 'test-operator',
  });
  const history = assets.getAssetMovementHistory(created.id);

  assert.equal(assets.deleteAssetById(created.id), true);
  assert.equal(assets.restoreAsset(created, history), true);
  assert.equal(assets.getAssetMovementHistory(created.id).length, 1);
});

test('searches by partial asset ID with LIKE metacharacters treated literally', (t) => {
  const { connection } = createTemporaryDatabase(t);
  const assets = createAssetRepository(connection);
  assets.createAsset({ assetId: 'WH-10%_A', category: 'Forklift' });
  assets.createAsset({ assetId: 'WH-100-A', category: 'Pallet jack' });

  assert.deepEqual(
    assets.searchAssetsByAssetId('10%_').map(({ asset_id }) => asset_id),
    ['WH-10%_A'],
  );
  assert.deepEqual(assets.searchAssetsByAssetId('missing'), []);
});

test('deletes an asset by database ID', (t) => {
  const { connection } = createTemporaryDatabase(t);
  const assets = createAssetRepository(connection);
  const asset = assets.createAsset({ assetId: 'WH-001', category: 'Forklift' });

  assert.equal(assets.deleteAssetById(asset.id), true);
  assert.equal(assets.deleteAssetById(asset.id), false);
  assert.deepEqual(assets.getAllAssets(), []);
});

test('asset and migration data persist after closing and reopening the database', (t) => {
  const temporary = createTemporaryDatabase(t);
  const initialRepository = createAssetRepository(temporary.connection);
  const inserted = initialRepository.createAsset({
    assetId: 'WH-PERSIST',
    category: 'Generator',
  });

  temporary.connection.close();
  const reopenedConnection = temporary.reopen();
  const reopenedRepository = createAssetRepository(reopenedConnection);

  assert.equal(reopenedRepository.getAssetById(inserted.id).asset_id, 'WH-PERSIST');
  assert.deepEqual(
    reopenedConnection.prepare('SELECT id FROM schema_migrations ORDER BY id').all(),
    [
      { id: '001_create_assets.sql' },
      { id: '002_add_assets_created_at_index.sql' },
      { id: '003_add_assets_image_path_index.sql' },
      { id: '004_add_asset_locations_status_and_movements.sql' },
    ],
  );
});
