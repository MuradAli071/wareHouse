import { successResponse } from '../utils/apiResponse.js';

export function createAssetController(assetService) {
  return {
    async createAsset(request, response) {
      const asset = await assetService.createAsset(
        request.body,
        request.file,
        request.operator.username,
      );
      response
        .status(201)
        .json(successResponse('Asset created successfully.', asset));
    },

    async updateAsset(request, response) {
      const asset = await assetService.updateAsset(
        request.params.id,
        request.body,
        request.file,
        request.operator.username,
      );
      response.json(successResponse('Asset updated successfully.', asset));
    },

    listAssets(request, response) {
      response.json(
        successResponse('Assets retrieved successfully.', assetService.listAssets(request.query)),
      );
    },

    getAsset(request, response) {
      response.json(
        successResponse('Asset retrieved successfully.', assetService.getAsset(request.params.id)),
      );
    },

    getAssetMovementHistory(request, response) {
      response.json(
        successResponse(
          'Asset movement history retrieved successfully.',
          assetService.getAssetMovementHistory(request.params.id),
        ),
      );
    },

    exportAssetsCsv(_request, response) {
      response
        .type('text/csv')
        .set('Content-Disposition', `attachment; filename="warehouse-assets-${new Date().toISOString().slice(0, 10)}.csv"`)
        .send(assetService.exportAssetsCsv());
    },

    searchAssets(request, response) {
      response.json(
        successResponse('Asset search completed.', assetService.searchAssets(request.query)),
      );
    },

    getDashboardSummary(_request, response) {
      response.json(
        successResponse('Dashboard summary retrieved successfully.', assetService.getDashboardSummary()),
      );
    },

    deleteAsset(request, response) {
      const asset = assetService.deleteAsset(request.params.id);
      response.json(successResponse('Asset deleted successfully.', asset));
    },
  };
}
