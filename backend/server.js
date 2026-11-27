import { createApp } from './src/app.js';
import { closeDatabase, database } from './src/database/connection.js';
import { initializeDatabase } from './src/database/initializeDatabase.js';
import {
  HOST,
  PORT,
  SESSION_COOKIE_SECURE,
  SESSION_COOKIE_SAME_SITE,
  WAREHOUSE_OPERATORS_JSON,
} from './src/config/environment.js';
import { createAssetRepository } from './src/repositories/assetRepository.js';
import { createAuthService } from './src/services/authService.js';
import { createAssetService } from './src/services/assetService.js';

let operators;
try {
  if (!WAREHOUSE_OPERATORS_JSON.trim()) {
    throw new Error('Operator configuration is empty.');
  }
  operators = JSON.parse(WAREHOUSE_OPERATORS_JSON);
} catch {
  throw new Error('Configure WAREHOUSE_OPERATORS_JSON with operator password hashes before starting the API.');
}

const authService = createAuthService({
  operators,
  secureCookies: SESSION_COOKIE_SECURE,
  sameSite: SESSION_COOKIE_SAME_SITE,
});
initializeDatabase(database);

const assetRepository = createAssetRepository(database);
const assetService = createAssetService(assetRepository);
const app = createApp({ authService, assetService, assetRepository });
const server = app.listen(PORT, HOST, () => {
  console.log(`Warehouse API listening on http://${HOST}:${PORT}`);
});

function shutdown() {
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
