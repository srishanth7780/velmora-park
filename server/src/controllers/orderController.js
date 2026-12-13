import fs from 'node:fs';
import { Ticket } from '../models/index.js';
import * as checkoutService from '../services/checkoutService.js';
import * as ticketPdfService from '../services/ticketPdfService.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { AppError } from '../utils/AppError.js';

export async function createOrder(req, res) {
  const result = await checkoutService.executeAtomicCheckout({
    holdId: req.body.holdId,
    paymentMethod: req.body.paymentMethod,
    idempotencyKey: req.idempotencyKey,
    user: req.user,
    meta: {
      ip: req.ip,
      userAgent: req.get('user-agent') || '',
      requestId: req.requestId,
    },
  });

  return ApiResponse.send(res, {
    statusCode: 201,
    message: 'Checkout completed atomically. Signed QR e-tickets issued.',
    data: {
      ...result,
      idempotentReplay: false,
    },
  });
}

export async function listMyOrders(req, res) {
  const orders = await checkoutService.getUserOrders(req.user._id);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Orders retrieved.',
    data: { orders },
  });
}

export async function getOrder(req, res) {
  const order = await checkoutService.getOrderByIdForUser(req.params.id, req.user);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Order details retrieved.',
    data: { order },
  });
}

export async function refundOrder(req, res) {
  const order = await checkoutService.executeAtomicRefund({
    orderId: req.params.id,
    reason: req.body.reason,
    user: req.user,
    meta: {
      ip: req.ip,
      userAgent: req.get('user-agent') || '',
      requestId: req.requestId,
    },
  });

  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Order refunded atomically. Tickets voided and seats restored.',
    data: { order },
  });
}

export async function downloadOrderTicketPdf(req, res) {
  const { id: orderId, ticketId } = req.params;
  const isAdmin = req.user.role === 'admin' || req.user.role === 'venue_manager';
  const filter = isAdmin
    ? { _id: ticketId, orderId }
    : { _id: ticketId, orderId, userId: req.user._id };

  const ticket = await Ticket.findOne(filter).lean();
  if (!ticket) {
    throw new AppError('E-ticket not found for this order.', 404, 'TICKET_NOT_FOUND');
  }

  const ready = await ticketPdfService.ensureTicketPdfReady(ticket._id);
  if (!ready) {
    throw new AppError('Unable to prepare e-ticket PDF.', 500, 'PDF_GENERATION_FAILED');
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="Velmora-Ticket-${ready.ticket.seatKey}-${ready.ticket.ticketCode}.pdf"`
  );

  const stream = fs.createReadStream(ready.pdfPath);
  stream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
    else res.destroy();
  });
  stream.pipe(res);
}
