import { z } from 'zod';

export const verifyTicketSchema = {
  body: z.object({
    qrPayload: z.string().trim().min(20, 'Valid signed QR payload required'),
    gateName: z.string().trim().min(1).max(60).default('Gate A · North Turnstile'),
    commitCheckIn: z.boolean().default(true),
  }),
};
