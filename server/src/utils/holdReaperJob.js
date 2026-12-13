import { Seat, SeatHold, AuditLog } from '../models/index.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

let timer = null;
let isRunning = false;
let isStopped = false;

/**
 * Non-overlapping async background reaper that sweeps expired 10-minute seat holds,
 * restores Seat documents back to `available`, and logs released inventory without
 * blocking the Node.js event loop.
 */
export async function reapExpiredHoldsOnce() {
  const now = new Date();

  // 1. Find expired SeatHold docs (MongoDB TTL monitor runs every ~60s; this ensures sub-30s inventory accuracy)
  const expiredHolds = await SeatHold.find({
    status: 'active',
    expiresAt: { $lte: now },
  })
    .select('_id eventId userId seatIds')
    .limit(200)
    .lean();

  let releasedSeatCount = 0;

  if (expiredHolds.length > 0) {
    const holdIds = expiredHolds.map((h) => h._id);
    const seatIds = expiredHolds.flatMap((h) => h.seatIds);

    const seatRes = await Seat.updateMany(
      {
        _id: { $in: seatIds },
        status: 'held',
        holdExpiresAt: { $lte: now },
      },
      {
        $set: { status: 'available', heldBy: null, holdId: null, holdExpiresAt: null },
        $inc: { __v: 1 },
      }
    );

    await SeatHold.updateMany(
      { _id: { $in: holdIds }, status: 'active' },
      { $set: { status: 'expired' } }
    );

    releasedSeatCount += seatRes.modifiedCount || 0;
  }

  // 2. Orphan sweep: seats whose SeatHold TTL already removed the hold doc before the reaper ticked
  const orphanRes = await Seat.updateMany(
    {
      status: 'held',
      holdExpiresAt: { $ne: null, $lte: now },
    },
    {
      $set: { status: 'available', heldBy: null, holdId: null, holdExpiresAt: null },
      $inc: { __v: 1 },
    }
  );
  releasedSeatCount += orphanRes.modifiedCount || 0;

  if (releasedSeatCount > 0 || expiredHolds.length > 0) {
    logger.info('Hold reaper released expired stadium inventory', {
      expiredHolds: expiredHolds.length,
      releasedSeats: releasedSeatCount,
    });

    await AuditLog.create({
      action: 'HOLD_REAPER_RELEASE',
      severity: 'info',
      resourceType: 'SeatHold',
      metadata: {
        expiredHolds: expiredHolds.length,
        releasedSeats: releasedSeatCount,
      },
    }).catch((err) => logger.warn('AuditLog write failed in hold reaper', { message: err.message }));
  }

  return { expiredHolds: expiredHolds.length, releasedSeats: releasedSeatCount };
}

async function tick() {
  if (isStopped || isRunning) return;
  isRunning = true;
  try {
    await reapExpiredHoldsOnce();
  } catch (err) {
    logger.error('Hold reaper cycle error', { message: err.message });
  } finally {
    isRunning = false;
    if (!isStopped) {
      timer = setTimeout(tick, env.HOLD_REAPER_INTERVAL_MS);
      if (typeof timer.unref === 'function') timer.unref();
    }
  }
}

export function startHoldReaper() {
  isStopped = false;
  if (timer) clearTimeout(timer);
  timer = setTimeout(tick, env.HOLD_REAPER_INTERVAL_MS);
  if (typeof timer.unref === 'function') timer.unref();
  logger.info('Background hold reaper scheduled', { intervalMs: env.HOLD_REAPER_INTERVAL_MS });
}

export function stopHoldReaper() {
  isStopped = true;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}
