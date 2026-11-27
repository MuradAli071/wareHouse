import assert from 'node:assert/strict';
import { test } from 'node:test';
import Database from 'better-sqlite3';
import { createServer } from 'node:http';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/app.js';
import { initializeDatabase } from '../src/database/initializeDatabase.js';
import { createImageUpload, uploadLimits } from '../src/middleware/uploadMiddleware.js';
import { createAssetRepository } from '../src/repositories/assetRepository.js';
import { createAuthService } from '../src/services/authService.js';
import { createAssetService } from '../src/services/assetService.js';
import { createPasswordCredential } from '../src/utils/passwordCredential.js';

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const length = Buffer.alloc(4);
  const checksum = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  checksum.writeUInt32BE(crc32(typeAndData));
  return Buffer.concat([length, typeAndData, checksum]);
}

function createTestPng() {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 6;

  const pixels = Buffer.from([0, 40, 100, 220, 255]);
  const compressedPixels = deflateSync(pixels);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', header),
    pngChunk('IDAT', compressedPixels),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const TEST_PNG = createTestPng();
const TEST_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAH/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAEFAqf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/AYf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/AYf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAY/Al//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/IT//2Q==',
  'base64',
);
const TEST_WEBP = Buffer.from(
  'UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAdQoIIUrP+BiOh/AAA=',
  'base64',
);
const TEST_OPERATOR = {
  username: 'test-operator',
  ...await createPasswordCredential('warehouse-test-password'),
};

function listen(app) {
  const server = createServer(app);
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function closeServer(server) {
  if (!server.listening) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

async function createTestApi(t) {
  const directory = mkdtempSync(join(tmpdir(), 'warehouse-assets-api-'));
  const databasePath = join(directory, 'test.sqlite');
  const uploadDirectory = join(directory, 'uploads');
  const servers = new Set();
  let connection = new Database(databasePath);
  initializeDatabase(connection);

  t.after(async () => {
    try {
      await Promise.all([...servers].map(closeServer));
    } finally {
      if (connection.open) {
        connection.close();
      }
      rmSync(directory, { recursive: true, force: true });
    }
  });

  async function start({ serviceOptions = {}, appOptions = {} } = {}) {
    const repository = createAssetRepository(connection);
    const imageUpload = createImageUpload({ uploadDirectory });
    const service = createAssetService(repository, { uploadDirectory, ...serviceOptions });
    const authService = createAuthService({
      operators: [TEST_OPERATOR],
      secureCookies: false,
    });
    const server = await listen(
      createApp({
        authService,
        assetService: service,
        assetRepository: repository,
        imageUpload,
        uploadDirectory,
        clientOrigins: ['http://warehouse.test'],
        ...appOptions,
      }),
    );
    servers.add(server);
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;
    let sessionCookie;

    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: TEST_OPERATOR.username,
        password: 'warehouse-test-password',
      }),
    });
    assert.equal(login.status, 200);
    sessionCookie = login.headers.get('set-cookie')?.split(';', 1)[0];
    assert.ok(sessionCookie);

    return {
      repository,
      async request(path, options = {}) {
        const headers = new Headers(options.headers);
        if (sessionCookie) {
          headers.set('Cookie', sessionCookie);
        }
        const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
        if (path === '/api/auth/logout' && response.ok) {
          sessionCookie = undefined;
        }
        return response;
      },
      async unauthenticatedRequest(path, options = {}) {
        return fetch(`${baseUrl}${path}`, options);
      },
      async close() {
        servers.delete(server);
        await closeServer(server);
      },
    };
  }

  return {
    start,
    directory,
    uploadDirectory,
    setAssetCreatedAt(id, createdAt) {
      return connection
        .prepare('UPDATE assets SET created_at = ? WHERE id = ?')
        .run(createdAt, id).changes;
    },
    closeDatabase() {
      if (connection.open) {
        connection.close();
      }
    },
    reopen() {
      if (connection.open) {
        connection.close();
      }
      connection = new Database(databasePath);
      initializeDatabase(connection);
    },
  };
}

async function submitAsset(api, fields = {}) {
  const form = new FormData();
  if (Object.hasOwn(fields, 'assetId')) {
    form.set('assetId', fields.assetId);
  }
  if (Object.hasOwn(fields, 'category')) {
    form.set('category', fields.category);
  }
  for (const field of ['zone', 'aisle', 'rack', 'shelfBin', 'status']) {
    if (Object.hasOwn(fields, field)) {
      form.set(field, fields[field]);
    }
  }
  const image = Object.hasOwn(fields, 'image') ? fields.image : TEST_PNG;
  if (image !== null) {
    form.set(
      'image',
      new Blob([image], { type: fields.mimeType || 'image/png' }),
      fields.imageName || 'warehouse.png',
    );
  }
  return api.request('/api/assets', { method: 'POST', body: form });
}

function createAsset(api, assetId, category = 'Forklift', options = {}) {
  return submitAsset(api, { assetId, category, ...options });
}

function updateAsset(api, id, fields = {}) {
  const form = new FormData();
  for (const field of ['assetId', 'category', 'zone', 'aisle', 'rack', 'shelfBin', 'status']) {
    if (Object.hasOwn(fields, field)) {
      form.set(field, fields[field]);
    }
  }
  if (Object.hasOwn(fields, 'image') && fields.image !== null) {
    form.set(
      'image',
      new Blob([fields.image], { type: fields.mimeType || 'image/png' }),
      fields.imageName || 'replacement.png',
    );
  }
  return api.request(`/api/assets/${id}`, { method: 'PATCH', body: form });
}

test('POST /api/assets creates a trimmed record with a server timestamp', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();

  const response = await createAsset(api, '  WH-101  ', '  Forklift  ');
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(body.success, true);
  assert.equal(body.data.asset_id, 'WH-101');
  assert.equal(body.data.category, 'Forklift');
  assert.equal(body.data.status, 'Available');
  assert.equal(body.data.updated_at, body.data.created_at);
  assert.equal(new Date(body.data.created_at).toISOString(), body.data.created_at);
  assert.match(body.data.image_path, /^\/uploads\/[0-9a-f-]{36}\.png$/);

  const storedPath = join(context.uploadDirectory, basename(body.data.image_path));
  assert.equal(existsSync(storedPath), true);

  const imageResponse = await api.request(body.data.image_path);
  assert.equal(imageResponse.status, 200);
  assert.match(imageResponse.headers.get('content-type'), /^image\/png/);
  assert.deepEqual(Buffer.from(await imageResponse.arrayBuffer()), TEST_PNG);
});

test('POST /api/assets stores structured location, status, and initial movement history', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const response = await createAsset(api, 'WH-LOCATION', 'Forklift', {
    zone: 'A',
    aisle: '03',
    rack: 'R-2',
    shelfBin: 'B-12',
    status: 'In use',
  });
  const created = (await response.json()).data;
  const historyResponse = await api.request(`/api/assets/${created.id}/movements`);
  const history = (await historyResponse.json()).data;

  assert.equal(response.status, 201);
  assert.equal(created.zone, 'A');
  assert.equal(created.shelf_bin, 'B-12');
  assert.equal(created.status, 'In use');
  assert.equal(historyResponse.status, 200);
  assert.equal(history.length, 1);
  assert.equal(history[0].moved_by, TEST_OPERATOR.username);
  assert.equal(history[0].to_zone, 'A');
});

test('POST /api/assets accepts valid JPG, JPEG, PNG, and WEBP image files', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const images = [
    { extension: 'jpg', mimeType: 'image/jpeg', contents: TEST_JPEG },
    { extension: 'jpeg', mimeType: 'image/jpeg', contents: TEST_JPEG },
    { extension: 'png', mimeType: 'image/png', contents: TEST_PNG },
    { extension: 'webp', mimeType: 'image/webp', contents: TEST_WEBP },
  ];

  for (const [index, image] of images.entries()) {
    const response = await createAsset(api, `WH-FORMAT-${index}`, 'Equipment', {
      image: image.contents,
      imageName: `warehouse.${image.extension}`,
      mimeType: image.mimeType,
    });
    const body = await response.json();

    assert.equal(response.status, 201, `${image.extension}: ${body.message}`);
    const retrievedImage = await api.request(body.data.image_path);
    assert.equal(retrievedImage.status, 200);
    assert.deepEqual(Buffer.from(await retrievedImage.arrayBuffer()), image.contents);
  }
});

test('POST /api/assets rejects a duplicate Asset ID with 409', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();

  assert.equal((await createAsset(api, 'WH-DUP')).status, 201);
  const duplicate = await createAsset(api, 'WH-DUP');
  const body = await duplicate.json();

  assert.equal(duplicate.status, 409);
  assert.equal(body.success, false);
  assert.match(body.message, /already exists/);
  assert.equal(readdirSync(context.uploadDirectory).length, 1);
});

test('POST /api/assets rejects a missing Asset ID and missing category', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();

  const missingAssetId = await submitAsset(api, { category: 'Forklift' });
  const missingAssetIdBody = await missingAssetId.json();
  const missingCategory = await submitAsset(api, { assetId: 'WH-102' });
  const missingCategoryBody = await missingCategory.json();

  assert.equal(missingAssetId.status, 400);
  assert.match(missingAssetIdBody.message, /Asset ID/);
  assert.equal(missingCategory.status, 400);
  assert.match(missingCategoryBody.message, /Category/);
  assert.deepEqual(readdirSync(context.uploadDirectory), []);
});

test('POST /api/assets rejects whitespace-only Asset IDs and categories without leaving images', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();

  const blankAssetId = await createAsset(api, '   ');
  const blankCategory = await createAsset(api, 'WH-BLANK-CATEGORY', ' \t ');

  assert.equal(blankAssetId.status, 400);
  assert.equal(blankCategory.status, 400);
  assert.deepEqual(readdirSync(context.uploadDirectory), []);
  const list = await api.request('/api/assets');
  assert.equal((await list.json()).data.pagination.total, 0);
});

test('POST /api/assets requires an image and rejects unsupported image metadata', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();

  const missingImage = await submitAsset(api, {
    assetId: 'WH-NO-IMAGE',
    category: 'Forklift',
    image: null,
  });
  const missingImageBody = await missingImage.json();
  const unsupportedImage = await createAsset(api, 'WH-BAD-IMAGE', 'Forklift', {
    imageName: 'photo.png',
    mimeType: 'image/jpeg',
  });
  const unsupportedImageBody = await unsupportedImage.json();

  assert.equal(missingImage.status, 400);
  assert.match(missingImageBody.message, /image file is required/i);
  assert.equal(unsupportedImage.status, 400);
  assert.match(unsupportedImageBody.message, /only JPG, JPEG, PNG, and WEBP/i);
  assert.deepEqual(readdirSync(context.uploadDirectory), []);
});

test('POST /api/assets rejects empty and unsupported image contents without orphan files', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const truncatedPng = Buffer.alloc(16);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(truncatedPng);
  truncatedPng.write('IHDR', 12, 'ascii');

  const emptyImage = await createAsset(api, 'WH-EMPTY-IMAGE', 'Equipment', {
    image: Buffer.alloc(0),
    imageName: 'empty.png',
  });
  const invalidContents = await createAsset(api, 'WH-INVALID-CONTENT', 'Equipment', {
    image: Buffer.from('not an image'),
    imageName: 'invalid.png',
  });
  const truncatedImage = await createAsset(api, 'WH-TRUNCATED-PNG', 'Equipment', {
    image: truncatedPng,
    imageName: 'truncated.png',
  });
  const emptyBody = await emptyImage.json();
  const invalidBody = await invalidContents.json();
  const truncatedBody = await truncatedImage.json();

  assert.equal(emptyImage.status, 400);
  assert.match(emptyBody.message, /file is empty/i);
  assert.equal(invalidContents.status, 400);
  assert.match(invalidBody.message, /does not match/i);
  assert.equal(truncatedImage.status, 400);
  assert.match(truncatedBody.message, /does not match/i);
  assert.deepEqual(readdirSync(context.uploadDirectory), []);
  const list = await api.request('/api/assets');
  assert.equal((await list.json()).data.pagination.total, 0);
});

test('POST /api/assets reports malformed multipart bodies as a client error', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const response = await api.request('/api/assets', {
    method: 'POST',
    headers: { 'Content-Type': 'multipart/form-data; boundary=phase8' },
    body: '--phase8\r\nContent-Disposition: form-data; name="assetId"\r\n\r\nWH-BROKEN',
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.message, 'Malformed request body.');
  assert.deepEqual(readdirSync(context.uploadDirectory), []);
});

test('POST /api/assets rejects files larger than the configured upload limit', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();

  const oversized = await createAsset(api, 'WH-OVERSIZED', 'Forklift', {
    image: Buffer.alloc(uploadLimits.fileSize + 1),
  });
  const body = await oversized.json();

  assert.equal(oversized.status, 413);
  assert.equal(body.success, false);
  assert.deepEqual(readdirSync(context.uploadDirectory), []);
});

test('GET /api/assets lists stored records newest-first with pagination metadata', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();

  await createAsset(api, 'WH-PAGE-1');
  await createAsset(api, 'WH-PAGE-2');
  await createAsset(api, 'WH-PAGE-3');

  const firstPageResponse = await api.request('/api/assets?page=1&limit=2');
  const firstPage = await firstPageResponse.json();
  const secondPageResponse = await api.request('/api/assets?page=2&limit=2');
  const secondPage = await secondPageResponse.json();

  assert.equal(firstPageResponse.status, 200);
  assert.deepEqual(firstPage.data.assets.map(({ asset_id }) => asset_id), [
    'WH-PAGE-3',
    'WH-PAGE-2',
  ]);
  assert.deepEqual(firstPage.data.pagination, {
    page: 1,
    limit: 2,
    total: 3,
    totalPages: 2,
  });
  assert.deepEqual(secondPage.data.assets.map(({ asset_id }) => asset_id), ['WH-PAGE-1']);
});

test('GET /api/dashboard/summary reports global counts using the Asia/Karachi day', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start({
    serviceOptions: {
      clock: () => new Date('2026-11-28T01:00:00.000Z'),
      timeZone: 'Asia/Karachi',
    },
  });

  const emptyResponse = await api.request('/api/dashboard/summary');
  const emptySummary = (await emptyResponse.json()).data;
  assert.deepEqual(emptySummary, {
    totalAssets: 0,
    assetsAddedToday: 0,
    categoryCount: 0,
    timeZone: 'Asia/Karachi',
  });

  const createdAssets = await Promise.all([
    createAsset(api, 'WH-SUMMARY-BEFORE', 'Forklift'),
    createAsset(api, 'WH-SUMMARY-START', 'Forklift'),
    createAsset(api, 'WH-SUMMARY-TODAY', 'Pallet Jack'),
    createAsset(api, 'WH-SUMMARY-END', 'Crane'),
  ]);
  const bodies = await Promise.all(createdAssets.map((response) => response.json()));
  const timestamps = [
    '2026-11-27T18:59:59.999Z',
    '2026-11-27T19:00:00.000Z',
    '2026-11-28T06:00:00.000Z',
    '2026-11-28T19:00:00.000Z',
  ];
  for (const [index, body] of bodies.entries()) {
    assert.equal(context.setAssetCreatedAt(body.data.id, timestamps[index]), 1);
  }

  const response = await api.request('/api/dashboard/summary');
  const summary = (await response.json()).data;
  const unauthenticatedResponse = await api.unauthenticatedRequest('/api/dashboard/summary');

  assert.equal(response.status, 200);
  assert.deepEqual(summary, {
    totalAssets: 4,
    assetsAddedToday: 2,
    categoryCount: 3,
    timeZone: 'Asia/Karachi',
  });
  assert.equal(unauthenticatedResponse.status, 401);
});

test('production frontend serves static assets and supports direct React Router refreshes', async (t) => {
  const context = await createTestApi(t);
  const frontendBuildDirectory = join(context.directory, 'frontend-dist');
  const assetsDirectory = join(frontendBuildDirectory, 'assets');
  mkdirSync(assetsDirectory, { recursive: true });
  writeFileSync(join(frontendBuildDirectory, 'index.html'), '<!doctype html><main>warehouse app</main>');
  writeFileSync(join(assetsDirectory, 'app.js'), 'window.warehouseApp = true;');
  const api = await context.start({
    appOptions: { frontendBuildDirectory, serveFrontend: true },
  });

  const directRoute = await api.request('/assets/WH-LAN-REFRESH', {
    headers: { Accept: 'text/html' },
  });
  const staticAsset = await api.request('/assets/app.js');
  const unknownApi = await api.request('/api/not-a-route');
  const privateFile = await api.request('/package.json', {
    headers: { Accept: 'application/json' },
  });

  assert.equal(directRoute.status, 200);
  assert.match(await directRoute.text(), /warehouse app/);
  const frontendPolicy = directRoute.headers.get('content-security-policy');
  assert.match(frontendPolicy, /script-src 'self'/);
  assert.match(frontendPolicy, /style-src 'self'/);
  assert.match(frontendPolicy, /connect-src 'self'/);
  assert.match(frontendPolicy, /object-src 'none'/);
  assert.equal(staticAsset.status, 200);
  assert.equal(await staticAsset.text(), 'window.warehouseApp = true;');
  assert.equal(unknownApi.status, 404);
  assert.equal(privateFile.status, 404);
});

test('GET /api/assets rejects invalid pagination parameters', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();

  const response = await api.request('/api/assets?page=0&limit=2');
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.success, false);
});

test('simultaneous duplicate registrations produce one record and one conflict', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();

  const responses = await Promise.all([
    createAsset(api, 'WH-CONCURRENT'),
    createAsset(api, 'WH-CONCURRENT'),
  ]);
  const statuses = responses.map(({ status }) => status).sort();
  const list = await api.request('/api/assets');
  const body = await list.json();

  assert.deepEqual(statuses, [201, 409]);
  assert.equal(body.data.pagination.total, 1);
  assert.equal(readdirSync(context.uploadDirectory).length, 1);
});

test('asset endpoints require an operator session and support login and logout', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();

  const unauthenticatedAssets = await api.unauthenticatedRequest('/api/assets');
  const unauthenticatedImage = await api.unauthenticatedRequest(
    '/uploads/00000000-0000-4000-8000-000000000000.png',
  );
  const session = await api.request('/api/auth/session');
  const logout = await api.request('/api/auth/logout', { method: 'POST' });
  const sessionAfterLogout = await api.request('/api/auth/session');

  assert.equal(unauthenticatedAssets.status, 401);
  assert.equal(unauthenticatedImage.status, 401);
  assert.equal(session.status, 200);
  assert.equal((await session.json()).data.operator.username, TEST_OPERATOR.username);
  assert.match(logout.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(logout.headers.get('set-cookie'), /SameSite=Strict/i);
  assert.equal((await logout.json()).data.signedOut, true);
  assert.equal(sessionAfterLogout.status, 401);
});

test('login rejects invalid credentials and disallowed browser origins', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();

  const invalidCredentials = await api.unauthenticatedRequest('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: TEST_OPERATOR.username, password: 'wrong-password' }),
  });
  const disallowedOrigin = await api.unauthenticatedRequest('/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://untrusted.example',
    },
    body: JSON.stringify({ username: TEST_OPERATOR.username, password: 'warehouse-test-password' }),
  });

  assert.equal(invalidCredentials.status, 401);
  assert.equal((await invalidCredentials.json()).message, 'Invalid username or password.');
  assert.equal(disallowedOrigin.status, 403);
});

test('login limits repeated attempts from the same client address', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();

  for (let attempt = 0; attempt < 9; attempt += 1) {
    const response = await api.unauthenticatedRequest('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: TEST_OPERATOR.username, password: 'wrong-password' }),
    });
    assert.equal(response.status, 401);
  }

  const limited = await api.unauthenticatedRequest('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: TEST_OPERATOR.username, password: 'wrong-password' }),
  });

  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
});

test('expired operator sessions are rejected', async () => {
  let currentTime = 1000;
  const authService = createAuthService({
    operators: [TEST_OPERATOR],
    secureCookies: false,
    sessionTtlSeconds: 60,
    now: () => currentTime,
  });
  const login = await authService.login(TEST_OPERATOR.username, 'warehouse-test-password');
  const cookie = login.cookie.split(';', 1)[0];

  assert.equal(authService.authenticate(cookie).username, TEST_OPERATOR.username);
  currentTime += 60 * 1000;
  assert.equal(authService.authenticate(cookie), null);
});

test('cross-site cookies require HTTPS while allowing explicit Secure SameSite=None', async () => {
  assert.throws(
    () => createAuthService({
      operators: [TEST_OPERATOR],
      secureCookies: false,
      sameSite: 'none',
    }),
    /none with Secure cookies/,
  );

  const authService = createAuthService({
    operators: [TEST_OPERATOR],
    secureCookies: true,
    sameSite: 'none',
  });
  const login = await authService.login(TEST_OPERATOR.username, 'warehouse-test-password');

  assert.match(login.cookie, /SameSite=None/);
  assert.match(login.cookie, /Secure/);
});

test('oversized JSON requests are rejected and internal files are not served', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const oversized = await api.unauthenticatedRequest('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value: 'x'.repeat(40 * 1024) }),
  });
  const databaseFile = await api.unauthenticatedRequest('/src/database/test.sqlite');
  const packageFile = await api.unauthenticatedRequest('/package.json');

  assert.equal(oversized.status, 413);
  assert.equal((await oversized.json()).message, 'Request body is too large.');
  assert.equal(databaseFile.status, 404);
  assert.equal(packageFile.status, 404);
});

test('API responses include security headers and do not echo unknown request URLs', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const response = await api.request('/api/unknown?secret=do-not-reflect');
  const body = await response.json();

  assert.equal(response.status, 404);
  assert.equal(body.message, 'Route not found.');
  assert.doesNotMatch(JSON.stringify(body), /do-not-reflect/);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.match(response.headers.get('content-security-policy'), /default-src 'none'/);
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
});

test('GET /api/assets/:id retrieves a record and handles invalid or missing IDs', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const created = await createAsset(api, 'WH-GET');
  const createdBody = await created.json();

  const found = await api.request(`/api/assets/${createdBody.data.id}`);
  const foundBody = await found.json();
  const missing = await api.request('/api/assets/999');
  const missingBody = await missing.json();
  const invalid = await api.request('/api/assets/not-an-id');

  assert.equal(found.status, 200);
  assert.equal(foundBody.data.asset_id, 'WH-GET');
  assert.equal(missing.status, 404);
  assert.equal(missingBody.success, false);
  assert.equal(invalid.status, 400);
});

test('GET /api/assets/search supports complete, partial, case-insensitive, and empty results', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  await createAsset(api, 'Asset-001');
  await createAsset(api, 'WH-ASSET-002');

  const completeResponse = await api.request('/api/assets/search?assetId=ASSET-001');
  const complete = await completeResponse.json();
  const partialResponse = await api.request('/api/assets/search?assetId=asset-00');
  const partial = await partialResponse.json();
  const noMatchResponse = await api.request('/api/assets/search?assetId=missing');
  const noMatch = await noMatchResponse.json();
  const empty = await api.request('/api/assets/search?assetId=%20%20');

  assert.equal(completeResponse.status, 200);
  assert.deepEqual(complete.data.assets.map(({ asset_id }) => asset_id), ['Asset-001']);
  assert.deepEqual(partial.data.assets.map(({ asset_id }) => asset_id), [
    'WH-ASSET-002',
    'Asset-001',
  ]);
  assert.equal(noMatchResponse.status, 200);
  assert.deepEqual(noMatch.data, { assets: [], total: 0 });
  assert.equal(empty.status, 400);
});

test('PATCH /api/assets/:id updates fields, keeps its photograph, and logs location changes', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const createdResponse = await createAsset(api, 'WH-EDIT', 'Forklift', {
    zone: 'A',
    shelfBin: 'B-1',
  });
  const created = (await createdResponse.json()).data;
  const updateResponse = await updateAsset(api, created.id, {
    category: 'Pallet Jack',
    zone: 'C',
    shelfBin: 'D-4',
    status: 'Under repair',
  });
  const updated = (await updateResponse.json()).data;
  const historyResponse = await api.request(`/api/assets/${created.id}/movements`);
  const history = (await historyResponse.json()).data;

  assert.equal(updateResponse.status, 200);
  assert.equal(updated.category, 'Pallet Jack');
  assert.equal(updated.zone, 'C');
  assert.equal(updated.shelf_bin, 'D-4');
  assert.equal(updated.status, 'Under repair');
  assert.equal(updated.image_path, created.image_path);
  assert.ok(Date.parse(updated.updated_at) >= Date.parse(created.updated_at));
  assert.equal(history.length, 2);
  assert.equal(history[0].moved_by, TEST_OPERATOR.username);
  assert.equal(history[0].from_zone, 'A');
  assert.equal(history[0].to_zone, 'C');
  assert.equal(existsSync(join(context.uploadDirectory, basename(created.image_path))), true);
});

test('CORS preflight permits authenticated PATCH requests from the configured frontend', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const response = await api.unauthenticatedRequest('/api/assets/1', {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://warehouse.test',
      'Access-Control-Request-Method': 'PATCH',
      'Access-Control-Request-Headers': 'content-type',
    },
  });

  assert.equal(response.status, 204);
  assert.match(response.headers.get('access-control-allow-methods'), /PATCH/);
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://warehouse.test');
});

test('PATCH rejects invalid fields and duplicate Asset IDs without changing the record', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const first = (await (await createAsset(api, 'WH-EDIT-1')).json()).data;
  await createAsset(api, 'WH-EDIT-2');

  const invalid = await updateAsset(api, first.id, {
    status: 'Broken',
    image: TEST_PNG,
    imageName: 'invalid-update.png',
  });
  const duplicate = await updateAsset(api, first.id, { assetId: 'WH-EDIT-2' });
  const fetched = (await (await api.request(`/api/assets/${first.id}`)).json()).data;

  assert.equal(invalid.status, 400);
  assert.equal(duplicate.status, 409);
  assert.equal(fetched.asset_id, 'WH-EDIT-1');
  assert.equal(readdirSync(context.uploadDirectory).length, 2);
});

test('PATCH safely replaces the image and removes the previous stored file', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const created = (await (await createAsset(api, 'WH-IMAGE-EDIT')).json()).data;
  const oldImagePath = join(context.uploadDirectory, basename(created.image_path));

  const response = await updateAsset(api, created.id, {
    image: TEST_JPEG,
    imageName: 'new.jpg',
    mimeType: 'image/jpeg',
  });
  const updated = (await response.json()).data;
  const newImagePath = join(context.uploadDirectory, basename(updated.image_path));
  const previousImage = await api.request(created.image_path);
  const replacementImage = await api.request(updated.image_path);

  assert.equal(response.status, 200);
  assert.notEqual(updated.image_path, created.image_path);
  assert.equal(existsSync(oldImagePath), false);
  assert.equal(existsSync(newImagePath), true);
  assert.equal(previousImage.status, 404);
  assert.equal(replacementImage.status, 200);
  assert.deepEqual(Buffer.from(await replacementImage.arrayBuffer()), TEST_JPEG);
});

test('PATCH restores the prior record, movement history, and image if image cleanup fails', async (t) => {
  const context = await createTestApi(t);
  const initialApi = await context.start();
  const created = (await (await createAsset(initialApi, 'WH-IMAGE-ROLLBACK', 'Forklift', {
    zone: 'A',
  })).json()).data;
  await initialApi.close();
  const failingApi = await context.start({
    serviceOptions: {
      unlinkStagedImage() {
        const error = new Error('simulated staged image cleanup failure');
        error.code = 'EACCES';
        throw error;
      },
    },
  });
  const originalImagePath = join(context.uploadDirectory, basename(created.image_path));
  const originalConsoleError = console.error;
  console.error = () => {};

  try {
    const response = await updateAsset(failingApi, created.id, {
      zone: 'B',
      image: TEST_JPEG,
      imageName: 'replacement.jpg',
      mimeType: 'image/jpeg',
    });
    const body = await response.json();
    const restored = (await (await failingApi.request(`/api/assets/${created.id}`)).json()).data;
    const history = (await (await failingApi.request(`/api/assets/${created.id}/movements`)).json()).data;

    assert.equal(response.status, 500);
    assert.equal(body.message, 'Internal server error.');
    assert.equal(restored.zone, 'A');
    assert.equal(restored.image_path, created.image_path);
    assert.equal(history.length, 1);
    assert.equal(existsSync(originalImagePath), true);
    assert.deepEqual(readdirSync(context.uploadDirectory), [basename(created.image_path)]);
  } finally {
    console.error = originalConsoleError;
  }
});

test('GET /api/assets/export returns authenticated, formula-safe CSV without image paths', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  await createAsset(api, '=1+1', 'Equipment', { zone: '@A' });

  const response = await api.request('/api/assets/export');
  const csv = await response.text();
  const unauthenticated = await api.unauthenticatedRequest('/api/assets/export');

  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/csv/);
  assert.match(csv, /"'=1\+1"/);
  assert.match(csv, /"'@A"/);
  assert.doesNotMatch(csv, /\/uploads\/|warehouse-assets-api-/);
  assert.equal(unauthenticated.status, 401);
});

test('DELETE /api/assets/:id deletes only the selected database record', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const created = await createAsset(api, 'WH-DELETE');
  const createdBody = await created.json();
  const keepResponse = await createAsset(api, 'WH-KEEP');
  const keepBody = await keepResponse.json();
  const keepPath = join(context.uploadDirectory, basename(keepBody.data.image_path));

  const deleted = await api.request(`/api/assets/${createdBody.data.id}`, { method: 'DELETE' });
  const deletedBody = await deleted.json();
  const subsequentGet = await api.request(`/api/assets/${createdBody.data.id}`);
  const missingDelete = await api.request('/api/assets/999', { method: 'DELETE' });

  assert.equal(deleted.status, 200);
  assert.equal(deletedBody.data.asset_id, 'WH-DELETE');
  assert.equal(existsSync(join(context.uploadDirectory, basename(deletedBody.data.image_path))), false);
  assert.equal(existsSync(keepPath), true);
  assert.equal(subsequentGet.status, 404);
  assert.equal(missingDelete.status, 404);

  const remainingResponse = await api.request('/api/assets');
  const remaining = await remainingResponse.json();
  assert.deepEqual(remaining.data.assets.map(({ asset_id }) => asset_id), ['WH-KEEP']);
});

test('DELETE tolerates records without an associated image', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const asset = api.repository.createAsset({
    assetId: 'WH-NO-STORED-IMAGE',
    category: 'Pallet Jack',
    imagePath: null,
  });

  const deleted = await api.request(`/api/assets/${asset.id}`, { method: 'DELETE' });
  const body = await deleted.json();
  const fetched = await api.request(`/api/assets/${asset.id}`);

  assert.equal(deleted.status, 200);
  assert.equal(body.data.image_path, null);
  assert.equal(fetched.status, 404);
  assert.deepEqual(readdirSync(context.uploadDirectory), []);
});

test('DELETE tolerates a missing associated image and image access returns 404', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const created = await createAsset(api, 'WH-MISSING-IMAGE');
  const createdBody = await created.json();
  const storedPath = join(context.uploadDirectory, basename(createdBody.data.image_path));
  unlinkSync(storedPath);

  const missingImage = await api.request(createdBody.data.image_path);
  const deleted = await api.request(`/api/assets/${createdBody.data.id}`, { method: 'DELETE' });

  assert.equal(missingImage.status, 404);
  assert.equal(deleted.status, 200);
  assert.equal(readdirSync(context.uploadDirectory).length, 0);
});

test('DELETE restores the associated image when database deletion fails', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const created = await createAsset(api, 'WH-DELETE-DB-FAIL');
  const createdBody = await created.json();
  const imagePath = join(context.uploadDirectory, basename(createdBody.data.image_path));
  api.repository.deleteAssetById = () => {
    throw new Error('simulated database deletion failure');
  };
  const originalConsoleError = console.error;
  console.error = () => {};

  try {
    const response = await api.request(`/api/assets/${createdBody.data.id}`, { method: 'DELETE' });
    const body = await response.json();
    const record = await api.request(`/api/assets/${createdBody.data.id}`);
    const image = await api.request(createdBody.data.image_path);

    assert.equal(response.status, 500);
    assert.deepEqual(body, { success: false, message: 'Internal server error.' });
    assert.equal(record.status, 200);
    assert.equal(image.status, 200);
    assert.equal(existsSync(imagePath), true);
    assert.deepEqual(readdirSync(context.uploadDirectory), [basename(imagePath)]);
  } finally {
    console.error = originalConsoleError;
  }
});

test('DELETE restores the record and image and reports staged-image cleanup failure', async (t) => {
  const context = await createTestApi(t);
  const createdApi = await context.start();
  const created = await createAsset(createdApi, 'WH-DELETE-FILE-FAIL');
  const createdBody = await created.json();
  await createdApi.close();
  const failingApi = await context.start({
    serviceOptions: {
      unlinkStagedImage() {
        const error = new Error('simulated staged image cleanup failure');
        error.code = 'EACCES';
        throw error;
      },
    },
  });
  const imagePath = join(context.uploadDirectory, basename(createdBody.data.image_path));
  const originalConsoleError = console.error;
  const loggedErrors = [];
  console.error = (error) => loggedErrors.push(error);

  try {
    const response = await failingApi.request(`/api/assets/${createdBody.data.id}`, {
      method: 'DELETE',
    });
    const body = await response.json();
    const record = await failingApi.request(`/api/assets/${createdBody.data.id}`);
    const image = await failingApi.request(createdBody.data.image_path);

    assert.equal(response.status, 500);
    assert.deepEqual(body, { success: false, message: 'Internal server error.' });
    assert.equal(record.status, 200);
    assert.equal(image.status, 200);
    assert.equal(existsSync(imagePath), true);
    assert.deepEqual(readdirSync(context.uploadDirectory), [basename(imagePath)]);
    assert.equal(loggedErrors.length, 1);
    assert.match(loggedErrors[0].message, /Could not remove image for assetId=WH-DELETE-FILE-FAIL/);
    assert.match(loggedErrors[0].message, /the asset was restored/);
  } finally {
    console.error = originalConsoleError;
  }
});

test('DELETE logs asset and path diagnostics if image and database compensation fails', async (t) => {
  const context = await createTestApi(t);
  const createdApi = await context.start();
  const created = await createAsset(createdApi, 'WH-DELETE-RESTORE-FAIL');
  const createdBody = await created.json();
  await createdApi.close();

  let renameCount = 0;
  const failingApi = await context.start({
    serviceOptions: {
      unlinkStagedImage() {
        const error = new Error('simulated staged image cleanup failure');
        error.code = 'EACCES';
        throw error;
      },
      renameStagedImage(source, destination) {
        renameCount += 1;
        if (renameCount === 2) {
          const error = new Error('simulated image restoration failure');
          error.code = 'EACCES';
          throw error;
        }
        renameSync(source, destination);
      },
    },
  });
  const originalImagePath = join(context.uploadDirectory, basename(createdBody.data.image_path));
  const originalConsoleError = console.error;
  const loggedErrors = [];
  console.error = (error) => loggedErrors.push(error);

  try {
    const response = await failingApi.request(`/api/assets/${createdBody.data.id}`, {
      method: 'DELETE',
    });
    const record = await failingApi.request(`/api/assets/${createdBody.data.id}`);
    const body = await response.json();
    const remainingFiles = readdirSync(context.uploadDirectory);

    assert.equal(response.status, 500);
    assert.deepEqual(body, { success: false, message: 'Internal server error.' });
    assert.equal(record.status, 200);
    assert.equal(existsSync(originalImagePath), false);
    assert.equal(remainingFiles.length, 1);
    assert.match(remainingFiles[0], /\.deleting$/);
    assert.equal(loggedErrors.length, 1);
    assert.match(loggedErrors[0].message, /Image deletion compensation failed/);
    assert.match(loggedErrors[0].message, /assetId=WH-DELETE-RESTORE-FAIL/);
    assert.match(loggedErrors[0].message, /imagePath=\/uploads\//);
    assert.match(loggedErrors[0].message, /stagedPath=/);
  } finally {
    console.error = originalConsoleError;
  }
});

test('image route rejects traversal and files not associated with an asset', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  const secretPath = join(context.directory, 'secret.txt');
  writeFileSync(secretPath, 'must not be served');

  const traversal = await api.request('/uploads/%2e%2e%2fsecret.txt');
  const arbitraryFilename = await api.request(
    '/uploads/00000000-0000-4000-8000-000000000000.png',
  );

  assert.notEqual(traversal.status, 200);
  assert.notEqual(arbitraryFilename.status, 200);
  assert.doesNotMatch(await traversal.text(), /must not be served/);
});

test('asset records survive an API/database close and reopen', async (t) => {
  const context = await createTestApi(t);
  const firstApi = await context.start();
  const created = await createAsset(firstApi, 'WH-PERSIST-API', 'Generator');
  const createdBody = await created.json();

  await firstApi.close();
  context.reopen();
  const restartedApi = await context.start();
  const fetched = await restartedApi.request(`/api/assets/${createdBody.data.id}`);
  const fetchedBody = await fetched.json();

  assert.equal(fetched.status, 200);
  assert.equal(fetchedBody.data.asset_id, 'WH-PERSIST-API');
  assert.equal(fetchedBody.data.category, 'Generator');
  assert.equal(existsSync(join(context.uploadDirectory, basename(fetchedBody.data.image_path))), true);

  const image = await restartedApi.request(fetchedBody.data.image_path);
  assert.equal(image.status, 200);
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), TEST_PNG);
});

test('database failures return a consistent internal error response', async (t) => {
  const context = await createTestApi(t);
  const api = await context.start();
  context.closeDatabase();
  const originalConsoleError = console.error;
  console.error = () => {};

  try {
    const response = await createAsset(api, 'WH-DB-FAIL');
    const body = await response.json();

    assert.equal(response.status, 500);
    assert.deepEqual(body, { success: false, message: 'Internal server error.' });
    assert.deepEqual(readdirSync(context.uploadDirectory), []);
  } finally {
    console.error = originalConsoleError;
  }
});
