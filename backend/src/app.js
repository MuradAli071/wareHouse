import cors from 'cors';
import express from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  CLIENT_ORIGINS,
  FRONTEND_BUILD_DIRECTORY,
  UPLOAD_DIRECTORY,
} from './config/environment.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFoundHandler.js';
import { requireAllowedOrigin, requireAuthenticated } from './middleware/authentication.js';
import { securityHeaders } from './middleware/securityHeaders.js';
import { createApiRoutes } from './routes/index.js';
import { createImageRoutes } from './routes/imageRoutes.js';
import { upload } from './middleware/uploadMiddleware.js';

const frontendContentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self'",
].join('; ');

export function createApp({
  authService,
  assetService,
  assetRepository,
  imageUpload = upload,
  uploadDirectory = UPLOAD_DIRECTORY,
  clientOrigins = CLIENT_ORIGINS,
  frontendBuildDirectory = FRONTEND_BUILD_DIRECTORY,
  serveFrontend = process.env.NODE_ENV === 'production',
}) {
  if (!authService) {
    throw new TypeError('An authentication service is required to configure the API.');
  }
  if (serveFrontend && !existsSync(join(frontendBuildDirectory, 'index.html'))) {
    throw new Error(
      `Production frontend build not found at ${frontendBuildDirectory}. Build the frontend before starting the server.`,
    );
  }

  const app = express();
  const authenticate = requireAuthenticated(authService);
  const verifyOrigin = requireAllowedOrigin(clientOrigins);

  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(cors({
    origin: clientOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
    maxAge: 600,
  }));
  app.use(express.json({ limit: '32kb' }));
  app.use(express.urlencoded({ extended: false, limit: '16kb', parameterLimit: 50 }));
  app.use('/uploads', authenticate, createImageRoutes({ assetRepository, uploadDirectory }));
  app.use('/api', createApiRoutes({
    assetService,
    imageUpload,
    authService,
    authenticate,
    verifyOrigin,
  }));
  if (serveFrontend) {
    app.use(express.static(frontendBuildDirectory, {
      dotfiles: 'deny',
      index: false,
    }));
    app.get('/{*path}', (request, response, next) => {
      if (
        request.path === '/api' ||
        request.path.startsWith('/api/') ||
        request.path === '/uploads' ||
        request.path.startsWith('/uploads/')
      ) {
        next();
        return;
      }
      if (!request.accepts('html')) {
        next();
        return;
      }
      response.setHeader('Content-Security-Policy', frontendContentSecurityPolicy);
      response.sendFile(join(frontendBuildDirectory, 'index.html'), (error) => {
        if (error) {
          next(error);
        }
      });
    });
  }
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
