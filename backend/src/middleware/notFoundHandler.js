import { errorResponse } from '../utils/apiResponse.js';

export function notFoundHandler(request, response) {
  response.status(404).json(errorResponse('Route not found.'));
}
