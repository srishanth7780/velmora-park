import compression from 'compression';
import cookieParser from 'cookie-parser';
import express from 'express';
import path from 'node:path';
import { existsSync } from 'node:fs';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { corsMiddleware } from './config/cors.js';
import { env } from './config/env.js';
import { swaggerSpec } from './config/swagger.js';
import { requestIdMiddleware } from './middlewares/requestId.js';
import { requestLogger } from './middlewares/requestLogger.js';
import { sanitizeAndHppMiddleware } from './middlewares/security.js';
import { notFoundHandler, globalErrorHandler } from './middlewares/errorHandler.js';
import v1Routes from './routes/v1/index.js';

export function createApp() {
  const app = express();
  const clientDistPath = path.resolve(env.paths.root, '..', 'client', 'dist');
  const clientIndexPath = path.join(clientDistPath, 'index.html');

  app.set('trust proxy', 1);

  // 1. Request correlation ID
  app.use(requestIdMiddleware);

  // 2. Security headers, strict CORS whitelist, compression
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(corsMiddleware);
  app.use(compression());

  // 3. Body & Cookie parsers
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(cookieParser());

  // 4. Express 5-safe NoSQL sanitization & HTTP Parameter Pollution guard
  app.use(sanitizeAndHppMiddleware);

  // 5. Structured HTTP logging (Morgan -> Winston)
  app.use(requestLogger);

  // 6. OpenAPI Swagger documentation
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, { customSiteTitle: 'Velmora Park API Docs' }));
  app.get('/api/docs.json', (_req, res) => res.json(swaggerSpec));

  // 7. Versioned REST API
  app.use('/api/v1', v1Routes);

  if (existsSync(clientIndexPath)) {
    app.use(express.static(clientDistPath));
    app.get('/{*path}', (req, res, next) => {
      if (req.path === '/api' || req.path.startsWith('/api/')) return next();
      res.sendFile(clientIndexPath, (err) => {
        if (err) next(err);
      });
    });
  } else {
    app.get('/', (req, res) => {
      res.json({
        success: true,
        statusCode: 200,
        message: 'Velmora Park — 3D Interactive Stadium Ticketing Engine API',
        data: {
          version: 'v1',
          docs: '/api/docs',
          health: '/api/v1/health',
        },
        meta: null,
        requestId: req.requestId,
        timestamp: new Date().toISOString(),
      });
    });
  }

  // 8. Express 5 404 & global error handling middleware
  app.use(notFoundHandler);
  app.use(globalErrorHandler);

  return app;
}
