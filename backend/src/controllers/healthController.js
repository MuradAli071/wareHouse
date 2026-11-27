import { successResponse } from '../utils/apiResponse.js';

export function getHealth(_request, response) {
  response.json(successResponse('API is healthy.', { status: 'ok' }));
}
