import { z } from 'zod';
import { env } from '../config/env.js';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid MongoDB ObjectId');

export const createHoldSchema = {
  body: z.object({
    eventId: objectId,
    seatIds: z
      .array(objectId)
      .min(1, 'Select at least 1 seat to hold')
      .max(env.MAX_SEATS_PER_HOLD, `Maximum ${env.MAX_SEATS_PER_HOLD} seats can be held at once`)
      .refine((arr) => new Set(arr).size === arr.length, {
        message: 'Duplicate seat IDs are not permitted',
      }),
  }),
};

export const holdIdParamSchema = {
  params: z.object({
    id: objectId,
  }),
};

export const extendHoldSchema = {
  params: z.object({
    id: objectId,
  }),
  body: z.object({
    extraMinutes: z.coerce.number().int().min(1).max(5).default(3),
  }),
};
