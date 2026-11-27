import { Router } from 'express';
import { HttpError } from '../utils/httpError.js';
import {
  createStoredImagePath,
  getUploadFilePath,
  isGeneratedImageFilename,
} from '../utils/assetImagePath.js';

export function createImageRoutes({ assetRepository, uploadDirectory }) {
  const router = Router();

  router.get('/:filename', (request, response, next) => {
    const { filename } = request.params;
    if (!isGeneratedImageFilename(filename)) {
      next(new HttpError(404, 'Image not found.'));
      return;
    }

    try {
      const asset = assetRepository.getAssetByImagePath(createStoredImagePath(filename));
      if (!asset) {
        next(new HttpError(404, 'Image not found.'));
        return;
      }

      response.sendFile(
        getUploadFilePath(filename, uploadDirectory),
        { dotfiles: 'deny' },
        (error) => {
          if (error?.code === 'ENOENT') {
            next(new HttpError(404, 'Image not found.'));
          } else if (error) {
            next(error);
          }
        },
      );
    } catch (error) {
      next(error);
    }
  });

  return router;
}
