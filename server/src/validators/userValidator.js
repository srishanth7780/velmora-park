import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid MongoDB ObjectId');

export const updateProfileSchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      phone: z.string().trim().max(30).optional(),
    })
    .refine((d) => Object.keys(d).length > 0, {
      message: 'At least one field (name or phone) must be provided',
    }),
};

export const updateUserRoleSchema = {
  params: z.object({
    userId: objectId,
  }),
  body: z.object({
    role: z.enum(['fan', 'gate_staff', 'venue_manager', 'admin']),
    isActive: z.boolean().optional(),
  }),
};

export const listUsersQuerySchema = {
  query: z.object({
    role: z.enum(['fan', 'gate_staff', 'venue_manager', 'admin']).optional(),
    isActive: z.enum(['true', 'false']).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    cursor: objectId.optional(),
    sort: z.string().max(64).optional(),
    fields: z.string().max(120).optional(),
  }),
};
