import mongoose from 'mongoose';
import { Event, Seat, SeatHold, AuditLog } from '../models/index.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { runWithTransaction } from '../utils/transactionHelper.js';

function availabilityFilter(seatObjectIds, eventObjectId, now) {
  return {
    _id: { $in: seatObjectIds },
    eventId: eventObjectId,
    $or: [
      { status: 'available' },
      { status: 'held', holdExpiresAt: { $lte: now } },
    ],
  };
}

/**
 * ACID Atomic Seat Hold Transaction:
 * - Verifies event is `on_sale` and total active held seats for this user <= 6
 * - Atomically verifies ALL requested seats are `available` (or expired hold)
 * - Transitions all seats to `held` with `heldBy` and `holdExpiresAt = now + 10 min`
 * - If even 1 seat is already taken, rolls back the entire hold and throws 409 Conflict
 *   with the exact conflicting seat IDs.
 */
export async function createAtomicSeatHold({ eventId, seatIds, user, meta = {} }) {
  const eventObjectId = new mongoose.Types.ObjectId(eventId);
  const seatObjectIds = seatIds.map((id) => new mongoose.Types.ObjectId(id));
  const now = new Date();
  const expiresAt = new Date(now.getTime() + env.HOLD_DURATION_MINUTES * 60 * 1000);

  const event = await Event.findById(eventObjectId).lean();
  if (!event) throw new AppError('Event not found.', 404, 'EVENT_NOT_FOUND');
  if (event.status !== 'on_sale') {
    throw new AppError(`Event is currently '${event.status}' and not open for seat holds.`, 409, 'EVENT_NOT_ON_SALE');
  }

  // Enforce per-user seat hold cap (max 6 active held seats per event)
  const existingActiveHolds = await SeatHold.find({
    eventId: eventObjectId,
    userId: user._id,
    status: 'active',
    expiresAt: { $gt: now },
  }).lean();

  const existingHeldCount = existingActiveHolds.reduce((sum, h) => sum + h.seatIds.length, 0);
  if (existingHeldCount + seatObjectIds.length > env.MAX_SEATS_PER_HOLD) {
    throw new AppError(
      `Hold limit exceeded. You already hold ${existingHeldCount} seat(s); maximum allowed per fan is ${env.MAX_SEATS_PER_HOLD}.`,
      400,
      'MAX_SEATS_EXCEEDED'
    );
  }

  const executeCore = async (session = null) => {
    const opt = session ? { session } : {};

    const candidateSeats = await Seat.find({
      _id: { $in: seatObjectIds },
      eventId: eventObjectId,
    })
      .session(session)
      .lean();

    if (candidateSeats.length !== seatObjectIds.length) {
      const foundSet = new Set(candidateSeats.map((s) => String(s._id)));
      const missingIds = seatIds.filter((id) => !foundSet.has(String(id)));
      throw new AppError('One or more requested seats do not exist for this event.', 404, 'SEATS_NOT_FOUND', {
        missingSeatIds: missingIds,
      });
    }

    const conflicting = candidateSeats.filter((s) => {
      const expired = s.status === 'held' && s.holdExpiresAt && new Date(s.holdExpiresAt) <= now;
      return s.status !== 'available' && !expired;
    });

    if (conflicting.length > 0) {
      throw new AppError(
        'One or more selected seats are no longer available.',
        409,
        'SEAT_CONFLICT',
        {
          conflictingSeatIds: conflicting.map((s) => String(s._id)),
          conflictingSeatKeys: conflicting.map((s) => s.seatKey),
        }
      );
    }

    const holdId = new mongoose.Types.ObjectId();
    const updateRes = await Seat.updateMany(
      availabilityFilter(seatObjectIds, eventObjectId, now),
      {
        $set: {
          status: 'held',
          heldBy: user._id,
          holdId,
          holdExpiresAt: expiresAt,
        },
        $inc: { __v: 1 },
      },
      opt
    );

    if (updateRes.modifiedCount !== seatObjectIds.length) {
      // Concurrent race caught mid-flight!
      if (!session) {
        // Standalone fallback compensation rollback
        await Seat.updateMany(
          { _id: { $in: seatObjectIds }, holdId },
          { $set: { status: 'available', heldBy: null, holdId: null, holdExpiresAt: null } }
        );
      }
      const freshSeats = await Seat.find({ _id: { $in: seatObjectIds } }).session(session).lean();
      const taken = freshSeats.filter((s) => String(s.holdId) !== String(holdId));
      throw new AppError(
        'Race condition detected: at least one seat was just claimed by another fan.',
        409,
        'SEAT_RACE_CONFLICT',
        {
          conflictingSeatIds: taken.map((s) => String(s._id)),
          conflictingSeatKeys: taken.map((s) => s.seatKey),
        }
      );
    }

    const totalAmount = candidateSeats.reduce((sum, s) => sum + s.price, 0);
    const [holdDoc] = await SeatHold.create(
      [
        {
          _id: holdId,
          eventId: eventObjectId,
          userId: user._id,
          seatIds: seatObjectIds,
          seatKeys: candidateSeats.map((s) => s.seatKey),
          totalAmount,
          status: 'active',
          expiresAt,
        },
      ],
      opt
    );

    return { hold: holdDoc.toObject(), seats: candidateSeats };
  };

  const result = await runWithTransaction(
    (session) => executeCore(session),
    { fallbackFn: () => executeCore(null) }
  );

  await AuditLog.create({
    action: 'SEAT_HOLD_CREATED',
    severity: 'info',
    actorId: user._id,
    actorRole: user.role,
    actorEmail: user.email,
    resourceType: 'SeatHold',
    resourceId: String(result.hold._id),
    ip: meta.ip || '',
    requestId: meta.requestId || '',
    metadata: {
      eventId,
      seatKeys: result.hold.seatKeys,
      expiresAt: expiresAt.toISOString(),
    },
  });

  return {
    ...result,
    serverNow: new Date().toISOString(),
    remainingSeconds: Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000)),
  };
}

export async function getActiveUserHolds(userId) {
  const now = new Date();
  const holds = await SeatHold.find({
    userId,
    status: 'active',
    expiresAt: { $gt: now },
  })
    .populate('eventId', 'title kickoffAt venueName homeTeam awayTeam currency')
    .populate('seatIds', 'sectionCode sectionName stand tier row seatNumber seatKey price sightlineScore coords3D povCamera lookAt')
    .sort({ expiresAt: 1 })
    .lean();

  return {
    holds: holds.map((h) => ({
      ...h,
      remainingSeconds: Math.max(0, Math.floor((new Date(h.expiresAt).getTime() - Date.now()) / 1000)),
    })),
    serverNow: now.toISOString(),
  };
}

export async function extendSeatHold({ holdId, userId, extraMinutes = 3 }) {
  const now = new Date();
  const hold = await SeatHold.findOne({ _id: holdId, userId, status: 'active' });
  if (!hold) {
    throw new AppError('Active seat hold not found for your account.', 404, 'HOLD_NOT_FOUND');
  }
  if (hold.expiresAt <= now) {
    throw new AppError('Cannot extend an expired seat hold.', 410, 'HOLD_EXPIRED');
  }
  if (hold.extensionsUsed >= 2) {
    throw new AppError('Maximum hold extensions (2) already used.', 400, 'MAX_EXTENSIONS_REACHED');
  }

  const newExpiry = new Date(hold.expiresAt.getTime() + extraMinutes * 60 * 1000);
  hold.expiresAt = newExpiry;
  hold.extensionsUsed += 1;

  await Promise.all([
    hold.save(),
    Seat.updateMany(
      { _id: { $in: hold.seatIds }, holdId: hold._id, heldBy: userId, status: 'held' },
      { $set: { holdExpiresAt: newExpiry } }
    ),
  ]);

  return {
    hold: hold.toObject(),
    serverNow: new Date().toISOString(),
    remainingSeconds: Math.max(0, Math.floor((newExpiry.getTime() - Date.now()) / 1000)),
  };
}

export async function releaseSeatHold({ holdId, userId, isAdmin = false }) {
  const filter = isAdmin ? { _id: holdId } : { _id: holdId, userId };
  const hold = await SeatHold.findOne(filter);
  if (!hold) {
    throw new AppError('Seat hold not found.', 404, 'HOLD_NOT_FOUND');
  }

  if (hold.status === 'converted') {
    throw new AppError('Cannot release a hold that has already been converted into an order.', 409, 'HOLD_CONVERTED');
  }

  const releaseCore = async (session = null) => {
    const opt = session ? { session } : {};
    await Seat.updateMany(
      { _id: { $in: hold.seatIds }, holdId: hold._id, status: 'held' },
      {
        $set: { status: 'available', heldBy: null, holdId: null, holdExpiresAt: null },
        $inc: { __v: 1 },
      },
      opt
    );
    await SeatHold.updateOne({ _id: hold._id }, { $set: { status: 'released' } }, opt);
  };

  await runWithTransaction(
    (session) => releaseCore(session),
    { fallbackFn: () => releaseCore(null) }
  );

  return { holdId: String(hold._id), releasedSeats: hold.seatKeys, status: 'released' };
}
