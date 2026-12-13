import morgan from 'morgan';
import { logger } from '../config/logger.js';

morgan.token('request-id', (req) => req.requestId || '-');
morgan.token('user-id', (req) => req.user?.id || 'anon');

const stream = {
  write(message) {
    const trimmed = message.trim();
    if (!trimmed) return;
    try {
      const parsed = JSON.parse(trimmed);
      logger.http('HTTP request completed', parsed);
    } catch {
      logger.http(trimmed);
    }
  },
};

export const requestLogger = morgan(
  (tokens, req, res) =>
    JSON.stringify({
      method: tokens.method(req, res),
      path: tokens.url(req, res),
      status: Number(tokens.status(req, res)),
      latencyMs: Number(tokens['response-time'](req, res)),
      contentLength: tokens.res(req, res, 'content-length') || '0',
      requestId: tokens['request-id'](req, res),
      userId: tokens['user-id'](req, res),
      ip: req.ip,
    }),
  { stream }
);
