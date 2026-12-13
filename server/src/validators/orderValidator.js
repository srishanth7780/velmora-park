import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid MongoDB ObjectId');

export const createOrderSchema = {
  body: z.object({
    holdId: objectId,
    paymentMethod: z
      .object({
        brand: z.enum(['Visa', 'Mastercard', 'Amex', 'ApplePay', 'GooglePay']).default('Visa'),
        last4: z.string().regex(/^\d{4}$/, 'Card last 4 digits must be 4 numeric digits').default('4242'),
      })
      .default({ brand: 'Visa', last4: '4242' }),
  }),
};

export const orderIdParamSchema = {
  params: z.object({
    id: objectId,
  }),
};

export const refundOrderSchema = {
  params: z.object({
    id: objectId,
  }),
  body: z.object({
    reason: z.string().trim().min(3, 'Provide a brief refund reason').max(300).default('Customer requested refund'),
  }),
};

export const orderTicketPdfParamSchema = {
  params: z.object({
    id: objectId,
    ticketId: objectId,
  }),
};
