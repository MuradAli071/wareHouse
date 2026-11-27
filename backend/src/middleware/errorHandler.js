import { errorResponse } from '../utils/apiResponse.js';

export function errorHandler(error, _request, response, next) {
  const statusCode =
    error.type === 'entity.too.large' || error.code === 'LIMIT_FILE_SIZE'
      ? 413
      : error.type === 'entity.parse.failed' ||
          (error.name === 'Error' && error.message === 'Unexpected end of form')
        ? 400
      : error.name === 'MulterError'
        ? 400
        : Number.isInteger(error.statusCode)
          ? error.statusCode
          : Number.isInteger(error.status)
            ? error.status
            : 500;
  const message =
    error.type === 'entity.too.large'
      ? 'Request body is too large.'
      : error.type === 'entity.parse.failed' ||
          (error.name === 'Error' && error.message === 'Unexpected end of form')
        ? 'Malformed request body.'
        : typeof error.message === 'string'
          ? error.message
          : 'Request failed.';

  if (response.headersSent) {
    next(error);
    return;
  }

  if (statusCode >= 500) {
    console.error(error);
  }

  response
    .status(statusCode)
    .json(errorResponse(statusCode >= 500 ? 'Internal server error.' : message));
}
