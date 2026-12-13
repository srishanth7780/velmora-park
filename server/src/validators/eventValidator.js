import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid MongoDB ObjectId');

const rangeFilter = z
  .union([
    z.coerce.number(),
    z.object({
      gte: z.coerce.number().optional(),
      gt: z.coerce.number().optional(),
      lte: z.coerce.number().optional(),
      lt: z.coerce.number().optional(),
    }),
  ])
  .optional();

export const eventIdParamSchema = {
  params: z.object({
    eventId: objectId,
  }),
};

export const createEventSchema = {
  body: z.object({
    venueId: objectId.optional(),
    title: z.string().trim().min(3).max(160),
    category: z.enum(['football', 'concert', 'rugby', 'esports', 'special']).default('football'),
    homeTeam: z.string().trim().max(80).optional(),
    awayTeam: z.string().trim().max(80).optional(),
    competition: z.string().trim().max(100).optional(),
    kickoffAt: z.coerce.date(),
    gatesOpenAt: z.coerce.date().optional(),
    refundCutoffHours: z.coerce.number().int().min(0).max(720).default(24),
    status: z.enum(['draft', 'on_sale', 'sold_out', 'completed', 'cancelled']).default('on_sale'),
    currency: z.string().trim().length(3).default('INR'),
    tags: z.array(z.string().trim().max(40)).max(15).optional(),
  }),
};

export const updateEventSchema = {
  params: z.object({ eventId: objectId }),
  body: z
    .object({
      title: z.string().trim().min(3).max(160).optional(),
      category: z.enum(['football', 'concert', 'rugby', 'esports', 'special']).optional(),
      homeTeam: z.string().trim().max(80).optional(),
      awayTeam: z.string().trim().max(80).optional(),
      competition: z.string().trim().max(100).optional(),
      kickoffAt: z.coerce.date().optional(),
      gatesOpenAt: z.coerce.date().optional(),
      refundCutoffHours: z.coerce.number().int().min(0).max(720).optional(),
      status: z.enum(['draft', 'on_sale', 'sold_out', 'completed', 'cancelled']).optional(),
      tags: z.array(z.string().trim().max(40)).max(15).optional(),
    })
    .refine((d) => Object.keys(d).length > 0, { message: 'At least one update field is required' }),
};

export const listEventsQuerySchema = {
  query: z.object({
    status: z.enum(['draft', 'on_sale', 'sold_out', 'completed', 'cancelled']).optional(),
    category: z.enum(['football', 'concert', 'rugby', 'esports', 'special']).optional(),
    search: z.string().trim().max(100).optional(),
    sort: z.string().max(64).optional(),
    fields: z.string().max(160).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    cursor: objectId.optional(),
  }),
};

export const sectionSeatsSchema = {
  params: z.object({
    eventId: objectId,
    sectionCode: z.string().trim().min(1).max(16).toUpperCase(),
  }),
  query: z.object({
    tier: z.enum(['Lower', 'Club', 'Upper']).optional(),
    status: z.enum(['available', 'held', 'sold', 'blocked']).optional(),
    aisle: z.enum(['true', 'false']).optional(),
    accessible: z.enum(['true', 'false']).optional(),
    row: z.string().trim().max(4).optional(),
    price: rangeFilter,
    sightlineScore: rangeFilter,
    sort: z.string().max(64).optional(),
    fields: z.string().max(200).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(500).optional(),
    cursor: objectId.optional(),
  }),
};

export const seatPovSchema = {
  params: z.object({
    eventId: objectId,
    seatId: objectId,
  }),
};
