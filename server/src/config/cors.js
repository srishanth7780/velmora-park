import cors from 'cors';
import { env } from './env.js';
import { AppError } from '../utils/AppError.js';

export const corsMiddleware = cors({
  origin(origin, callback) {
    // Allow non-browser clients (curl, Postman, server-to-server)
    if (!origin) return callback(null, true);
    if (env.corsOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new AppError(`Origin ${origin} is not allowed by CORS policy`, 403, 'CORS_FORBIDDEN'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id', 'Range'],
  exposedHeaders: ['X-Request-Id', 'Content-Range', 'Accept-Ranges', 'Content-Disposition'],
  maxAge: 600,
});
