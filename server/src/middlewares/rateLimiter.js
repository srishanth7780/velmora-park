import rateLimit from 'express-rate-limit';
import { ApiResponse } from '../utils/ApiResponse.js';

function createHandler(code, message) {
  return (req, res) => {
    return ApiResponse.send(res, {
      statusCode: 429,
      message,
      data: { code },
    });
  };
}

// Strict brute-force limit on /auth login/register/reset routes: 10 requests per 15 min
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => `${req.ip}:${req.path}`,
  handler: createHandler('AUTH_RATE_LIMITED', 'Too many authentication requests. Please wait 15 minutes.'),
});

// Anti-scalper bot limit on /holds and /orders mutations: 15 requests per minute per IP/user
export const antiScalperRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => `${req.user?.id || req.ip}:${req.baseUrl}`,
  handler: createHandler(
    'ANTI_SCALPER_RATE_LIMITED',
    'High-velocity booking activity detected. Please slow down and try again in a minute.'
  ),
});

// Standard limit on public/read endpoints: 240 requests per minute
export const standardReadRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 240,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: createHandler('RATE_LIMITED', 'Too many requests. Please try again shortly.'),
});
