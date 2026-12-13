import { Order } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ApiResponse } from '../utils/ApiResponse.js';

const inFlightKeys = new Map();

/**
 * Enforces `Idempotency-Key` header on POST /api/v1/orders to guarantee zero duplicate charges
 * on client retries or concurrent double-clicks.
 */
export async function requireIdempotencyKey(req, res, next) {
  const rawKey = req.headers['idempotency-key'];
  const key = typeof rawKey === 'string' ? rawKey.trim() : '';

  if (!key || key.length < 8 || key.length > 128) {
    throw new AppError(
      'Missing or invalid Idempotency-Key header (must be 8–128 characters).',
      400,
      'IDEMPOTENCY_KEY_REQUIRED'
    );
  }

  const scopedKey = `${req.user.id}:${key}`;
  req.idempotencyKey = key;

  // 1. Check persisted MongoDB order for replay
  const existingOrder = await Order.findOne({
    userId: req.user._id,
    idempotencyKey: key,
  })
    .populate('ticketIds')
    .populate('eventId', 'title kickoffAt venueName homeTeam awayTeam')
    .lean();

  if (existingOrder) {
    res.setHeader('Idempotency-Replayed', 'true');
    return ApiResponse.send(res, {
      statusCode: 200,
      message: 'Idempotent replay: existing order returned without duplicate charge.',
      data: {
        order: existingOrder,
        tickets: existingOrder.ticketIds || [],
        idempotentReplay: true,
      },
    });
  }

  // 2. Reject simultaneous identical in-flight checkout attempt
  if (inFlightKeys.has(scopedKey)) {
    throw new AppError(
      'An identical checkout request with this Idempotency-Key is already in progress.',
      409,
      'IDEMPOTENCY_IN_FLIGHT'
    );
  }

  inFlightKeys.set(scopedKey, Date.now());
  const cleanup = () => inFlightKeys.delete(scopedKey);
  res.on('finish', cleanup);
  res.on('close', cleanup);

  next();
}
