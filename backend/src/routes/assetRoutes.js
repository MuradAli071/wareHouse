import { Router } from 'express';
import { createAssetController } from '../controllers/assetController.js';
import { upload } from '../middleware/uploadMiddleware.js';

export function createAssetRoutes(
  assetService,
  imageUpload = upload,
  requireAllowedOrigin = (_request, _response, next) => next(),
) {
  const router = Router();
  const controller = createAssetController(assetService);

  router.get('/search', controller.searchAssets);
  router.get('/export', controller.exportAssetsCsv);
  router.post('/', requireAllowedOrigin, imageUpload.single('image'), controller.createAsset);
  router.get('/', controller.listAssets);
  router.patch('/:id', requireAllowedOrigin, imageUpload.single('image'), controller.updateAsset);
  router.get('/:id/movements', controller.getAssetMovementHistory);
  router.get('/:id', controller.getAsset);
  router.delete('/:id', requireAllowedOrigin, controller.deleteAsset);

  return router;
}
