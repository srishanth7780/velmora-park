import mongoose from 'mongoose';
import { Event, Section, Seat, Venue } from '../models/index.js';
import { ApiFeatures } from '../utils/ApiFeatures.js';
import { AppError } from '../utils/AppError.js';
import { VELMORA_SECTIONS, computeSectionMeta } from '../utils/stadiumGeometry.js';

function slugify(text) {
  return `${String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')}-${Date.now().toString(36)}`;
}

export async function listEvents(queryParams) {
  const features = new ApiFeatures(Event, queryParams, {}, {
    allowedFilters: ['status', 'category', 'currency'],
    allowedSortFields: ['kickoffAt', 'createdAt', 'soldCount', 'totalSeats', 'title'],
    defaultSort: { kickoffAt: 1 },
    defaultLimit: 20,
    maxLimit: 100,
  })
    .filter()
    .search()
    .sort()
    .selectFields()
    .paginate();

  return features.execute({ populate: { path: 'venueId', select: 'name city country capacity model3dAssetPath' } });
}

export async function getEventById(eventId) {
  const event = await Event.findById(eventId)
    .populate('venueId', 'name city country capacity pitchDimensions model3dAssetPath')
    .lean();
  if (!event) {
    throw new AppError('Event not found.', 404, 'EVENT_NOT_FOUND');
  }
  return event;
}

export async function createEvent(payload, actorId) {
  let venue;
  if (payload.venueId) {
    venue = await Venue.findById(payload.venueId);
  } else {
    venue = await Venue.findOne({ slug: 'velmora-park' });
  }
  if (!venue) {
    throw new AppError('Venue not found. Seed Velmora Park or supply a valid venueId.', 404, 'VENUE_NOT_FOUND');
  }

  const kickoffAt = new Date(payload.kickoffAt);
  const gatesOpenAt = payload.gatesOpenAt
    ? new Date(payload.gatesOpenAt)
    : new Date(kickoffAt.getTime() - 2 * 60 * 60 * 1000);

  const event = await Event.create({
    ...payload,
    venueId: venue._id,
    venueName: venue.name,
    slug: slugify(payload.title),
    kickoffAt,
    gatesOpenAt,
    createdBy: actorId,
  });

  // Provision default 24 Velmora Park 3D section shells for the new event
  const sectionDocs = VELMORA_SECTIONS.map((spec) => ({
    ...computeSectionMeta(spec),
    eventId: event._id,
    venueId: venue._id,
  }));
  await Section.insertMany(sectionDocs);

  return event;
}

export async function updateEvent(eventId, updates) {
  const event = await Event.findByIdAndUpdate(eventId, { $set: updates }, { new: true, runValidators: true });
  if (!event) {
    throw new AppError('Event not found.', 404, 'EVENT_NOT_FOUND');
  }
  return event;
}

export async function deleteEvent(eventId) {
  const event = await Event.findById(eventId);
  if (!event) {
    throw new AppError('Event not found.', 404, 'EVENT_NOT_FOUND');
  }
  if (event.soldCount > 0) {
    throw new AppError(
      'Cannot delete an event with sold tickets. Cancel the event and refund orders first.',
      409,
      'EVENT_HAS_SOLD_TICKETS'
    );
  }
  await Promise.all([
    Seat.deleteMany({ eventId: event._id }),
    Section.deleteMany({ eventId: event._id }),
    event.deleteOne(),
  ]);
  return { deletedId: String(eventId) };
}

export async function getSectionSeats(eventId, sectionCode, queryParams, currentUserId = null) {
  const code = sectionCode.toUpperCase();
  const [event, section] = await Promise.all([
    Event.findById(eventId).select('_id title kickoffAt venueName currency').lean(),
    Section.findOne({ eventId, code }).lean(),
  ]);

  if (!event) throw new AppError('Event not found.', 404, 'EVENT_NOT_FOUND');
  if (!section) throw new AppError(`Section ${code} not found for this event.`, 404, 'SECTION_NOT_FOUND');

  // Auto-treat expired holds as visually available in real-time reads
  const now = new Date();
  const baseFilter = {
    eventId: new mongoose.Types.ObjectId(eventId),
    sectionCode: code,
  };

  const features = new ApiFeatures(Seat, queryParams, baseFilter, {
    allowedFilters: ['tier', 'status', 'aisle', 'accessible', 'row', 'price', 'sightlineScore'],
    allowedSortFields: ['rowIndex', 'seatNumber', 'price', 'sightlineScore', 'status'],
    defaultSort: { rowIndex: 1, seatNumber: 1 },
    defaultLimit: 400,
    maxLimit: 500,
  })
    .filter()
    .sort()
    .selectFields()
    .paginate();

  const { items, meta } = await features.execute();

  const normalizedSeats = items.map((seat) => {
    const expired = seat.status === 'held' && seat.holdExpiresAt && new Date(seat.holdExpiresAt) <= now;
    const effectiveStatus = expired ? 'available' : seat.status;
    return {
      ...seat,
      status: effectiveStatus,
      isHeldByCurrentUser:
        effectiveStatus === 'held' &&
        currentUserId !== null &&
        seat.heldBy &&
        String(seat.heldBy) === String(currentUserId),
    };
  });

  return {
    event,
    section,
    seats: normalizedSeats,
    meta,
  };
}

export async function getSeatPov(eventId, seatId) {
  const seat = await Seat.findOne({ _id: seatId, eventId }).lean();
  if (!seat) {
    throw new AppError('Seat not found for this event.', 404, 'SEAT_NOT_FOUND');
  }

  const section = await Section.findOne({ eventId, code: seat.sectionCode })
    .select('code name stand tier geometry')
    .lean();

  const now = new Date();
  const effectiveStatus =
    seat.status === 'held' && seat.holdExpiresAt && new Date(seat.holdExpiresAt) <= now
      ? 'available'
      : seat.status;

  return {
    seatId: String(seat._id),
    seatKey: seat.seatKey,
    sectionCode: seat.sectionCode,
    sectionName: seat.sectionName || section?.name || `Section ${seat.sectionCode}`,
    stand: seat.stand || section?.stand || '',
    tier: seat.tier,
    row: seat.row,
    seatNumber: seat.seatNumber,
    price: seat.price,
    status: effectiveStatus,
    aisle: seat.aisle,
    accessible: seat.accessible,
    sightlineScore: seat.sightlineScore,
    rowElevationMeters: Number(seat.coords3D.y.toFixed(2)),
    coords3D: [seat.coords3D.x, seat.coords3D.y, seat.coords3D.z],
    cameraPosition: [seat.povCamera.x, seat.povCamera.y, seat.povCamera.z],
    lookAt: [seat.lookAt.x, seat.lookAt.y, seat.lookAt.z],
    fov: 62,
    sectionCameraPreset: section?.geometry?.sectionCameraPos || null,
  };
}
