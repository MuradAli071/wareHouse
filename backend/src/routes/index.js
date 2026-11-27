import { Router } from 'express';
import healthRoutes from './healthRoutes.js';
import { createAssetRoutes } from './assetRoutes.js';
import { createAuthRoutes } from './authRoutes.js';
import { createAssetController } from '../controllers/assetController.js';

export function createApiRoutes({
  assetService,
  imageUpload,
  authService,
  authenticate,
  verifyOrigin,
}) {
  if (!assetService || !authService || !authenticate || !verifyOrigin) {
    throw new TypeError('Asset and authentication services are required to configure API routes.');
  }

  const apiRoutes = Router();
  const assetController = createAssetController(assetService);
  apiRoutes.use('/auth', createAuthRoutes({
    authService,
    requireAuthenticated: authenticate,
    requireAllowedOrigin: verifyOrigin,
  }));
  apiRoutes.get('/dashboard/summary', authenticate, assetController.getDashboardSummary);
  apiRoutes.use('/assets', authenticate, createAssetRoutes(assetService, imageUpload, verifyOrigin));
  apiRoutes.use(healthRoutes);

  return apiRoutes;
}
