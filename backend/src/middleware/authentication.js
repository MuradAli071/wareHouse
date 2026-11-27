import { HttpError } from '../utils/httpError.js';

export function requireAuthenticated(authService) {
  return (request, _response, next) => {
    const operator = authService.authenticate(request.headers.cookie);
    if (!operator) {
      next(new HttpError(401, 'Authentication required.'));
      return;
    }

    request.operator = operator;
    next();
  };
}

export function requireAllowedOrigin(allowedOrigins) {
  const originSet = new Set(allowedOrigins);
  return (request, _response, next) => {
    const origin = request.get('origin');
    if (origin && !originSet.has(origin)) {
      next(new HttpError(403, 'Request origin is not allowed.'));
      return;
    }
    next();
  };
}
