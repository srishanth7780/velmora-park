import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid MongoDB ObjectId');

export const importManifestSchema = {
  body: z.object({
    eventId: objectId,
  }),
};

export const importJobParamSchema = {
  params: z.object({
    jobId: objectId,
  }),
};

export const exportSalesSchema = {
  params: z.object({
    eventId: objectId,
  }),
  query: z.object({
    format: z.enum(['csv', 'ndjson']).default('csv'),
  }),
};

export const auditLogsQuerySchema = {
  query: z.object({
    severity: z.enum(['info', 'warning', 'high', 'critical']).optional(),
    action: z.string().trim().max(80).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    cursor: objectId.optional(),
    sort: z.string().max(64).optional(),
  }),
};

export const assetStreamParamSchema = {
  params: z.object({
    filename: z.string().regex(/^[a-zA-Z0-9._-]+$/, 'Invalid asset filename'),
  }),
};
