import * as seatLockService from '../services/seatLockService.js';
import { ApiResponse } from '../utils/ApiResponse.js';

export async function createHold(req, res) {
  const result = await seatLockService.createAtomicSeatHold({
    eventId: req.body.eventId,
    seatIds: req.body.seatIds,
    user: req.user,
    meta: { ip: req.ip, requestId: req.requestId },
  });

  return ApiResponse.send(res, {
    statusCode: 201,
    message: 'Seats atomically reserved for 10 minutes.',
    data: result,
  });
}

export async function listActiveHolds(req, res) {
  const result = await seatLockService.getActiveUserHolds(req.user._id);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Active seat holds retrieved.',
    data: result,
  });
}

export async function extendHold(req, res) {
  const result = await seatLockService.extendSeatHold({
    holdId: req.params.id,
    userId: req.user._id,
    extraMinutes: req.body.extraMinutes,
  });

  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Seat hold extended.',
    data: result,
  });
}

export async function releaseHold(req, res) {
  const result = await seatLockService.releaseSeatHold({
    holdId: req.params.id,
    userId: req.user._id,
    isAdmin: req.user.role === 'admin' || req.user.role === 'venue_manager',
  });

  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Seat hold released and seats returned to available inventory.',
    data: result,
  });
}
