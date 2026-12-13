import multer from 'multer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';
import { safeUnlink } from '../utils/fileCleanup.js';

function normalizeError(err) {
  if (err instanceof AppError) return err;

  // Mongoose CastError (invalid ObjectId)
  if (err.name === 'CastError') {
    return new AppError(`Invalid value for field '${err.path}': ${err.value}`, 400, 'CAST_ERROR');
  }

  // Mongoose ValidationError
  if (err.name === 'ValidationError' && err.errors) {
    const details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return new AppError('Database schema validation failed.', 422, 'SCHEMA_VALIDATION_ERROR', details);
  }

  // MongoDB Duplicate Key (11000)
  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    return new AppError(
      `Duplicate value for unique field(s): ${fields.join(', ') || 'record'}.`,
      409,
      'DUPLICATE_KEY',
      err.keyValue || null
    );
  }

  // MongoDB WriteConflict (112)
  if (err.code === 112 || err.codeName === 'WriteConflict') {
    return new AppError(
      'Concurrent write conflict occurred. Please retry your request.',
      409,
      'WRITE_CONFLICT'
    );
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return new AppError('Invalid authentication token.', 401, 'INVALID_TOKEN');
  }
  if (err.name === 'TokenExpiredError') {
    return new AppError('Authentication token expired.', 401, 'TOKEN_EXPIRED');
  }

  // Multer upload errors
  if (err instanceof multer.MulterError) {
    const map = {
      LIMIT_FILE_SIZE: 'Uploaded file exceeds the maximum allowed size limit.',
      LIMIT_UNEXPECTED_FILE: 'Unexpected file upload field name.',
      LIMIT_FILE_COUNT: 'Too many files uploaded in a single request.',
    };
    return new AppError(map[err.code] || err.message, 400, `UPLOAD_${err.code}`);
  }

  // Malformed JSON payload
  if (err.type === 'entity.parse.failed') {
    return new AppError('Malformed JSON request body.', 400, 'INVALID_JSON');
  }

  return new AppError(
    env.isProd ? 'An unexpected server error occurred.' : err.message || 'Internal server error',
    err.statusCode || 500,
    'INTERNAL_ERROR'
  );
}

export function notFoundHandler(req, _res, next) {
  next(new AppError(`Route ${req.method} ${req.originalUrl} not found.`, 404, 'ROUTE_NOT_FOUND'));
}

export async function globalErrorHandler(err, req, res, _next) {
  // Clean up any uploaded temp file if an error occurred before controller handoff
  if (req.file?.path && !req.fileRetainedByJob) {
    await safeUnlink(req.file.path);
  }

  const normalized = normalizeError(err);

  logger.error(normalized.message, {
    requestId: req.requestId,
    userId: req.user?.id || null,
    method: req.method,
    path: req.originalUrl,
    statusCode: normalized.statusCode,
    code: normalized.code,
    ...(env.isProd ? {} : { stack: err.stack }),
  });

  const payload = {
    success: false,
    statusCode: normalized.statusCode,
    message: normalized.message,
    data: {
      code: normalized.code,
      ...(normalized.details ? { errors: normalized.details } : {}),
    },
    meta: null,
    requestId: req.requestId || null,
    timestamp: new Date().toISOString(),
  };

  if (!env.isProd && normalized.statusCode >= 500) {
    payload.data.stack = err.stack;
  }

  return res.status(normalized.statusCode).json(payload);
}
