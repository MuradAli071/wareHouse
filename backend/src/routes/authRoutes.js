import { Router } from 'express';
import { createLoginRateLimit } from '../middleware/loginRateLimit.js';
import { successResponse } from '../utils/apiResponse.js';

export function createAuthRoutes({
  authService,
  requireAuthenticated,
  requireAllowedOrigin,
}) {
  const router = Router();
  const loginRateLimit = createLoginRateLimit();

  router.post('/login', requireAllowedOrigin, loginRateLimit, async (request, response, next) => {
    try {
      const result = await authService.login(request.body?.username, request.body?.password);
      response.setHeader('Set-Cookie', result.cookie);
      response.json(successResponse('Signed in successfully.', { operator: result.operator }));
    } catch (error) {
      next(error);
    }
  });

  router.post('/logout', requireAllowedOrigin, (request, response) => {
    response.setHeader('Set-Cookie', authService.logout(request.headers.cookie));
    response.json(successResponse('Signed out successfully.', { signedOut: true }));
  });

  router.get('/session', requireAuthenticated, (request, response) => {
    response.json(successResponse('Session is active.', { operator: request.operator }));
  });

  return router;
}
