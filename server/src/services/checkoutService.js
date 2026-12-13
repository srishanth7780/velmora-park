import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Event, Seat, SeatHold, Order, Ticket, AuditLog } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { signTicketQrPayload } from '../utils/qrSigner.js';
import { runWithTransaction } from '../utils/transactionHelper.js';
import { queueTicketPdfGeneration } from './ticketPdfService.js';

const SERVICE_FEE_RATE = 0.08;

function generateOrderNumber() {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `VLM-${stamp}-${rand}`;
}

function generateTicketCode(sectionCode, row, seatNumber) {
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `VP-${sectionCode}-${row}${seatNumber}-${rand}`;
}

/**
 * ACID Atomic Checkout Transaction:
 * 1. Verify active SeatHold ownership (`_id` + `userId`) and non-expiration
 * 2. Verify all held seats still match `holdId` & `heldBy`
 * 3. Mark seats `status: 'sold'`
 * 4. Create `Order` (with unique `idempotencyKey`) and individual HMAC-SHA256 QR `Ticket` docs
 * 5. Delete `SeatHold`
 * 6. Increment `Event.soldCount`
 * 7. Write immutable `AuditLog`
 * 8. Trigger async PDF QR e-ticket generation in background
 */
export async function executeAtomicCheckout({ holdId, paymentMethod, idempotencyKey, user, meta = {} }) {
  const now = new Date();

  const checkoutCore = async (session = null) => {
    const opt = session ? { session } : {};

    // Dual-layer ownership binding directly in the Mongoose query
    const hold = await SeatHold.findOne({
      _id: holdId,
      userId: user._id,
      status: 'active',
    }).session(session);

    if (!hold) {
      throw new AppError('Active seat hold not found or does not belong to your account.', 404, 'HOLD_NOT_FOUND');
    }

    if (hold.expiresAt <= now) {
      throw new AppError('Your 10-minute seat reservation has expired. Please re-select seats.', 410, 'HOLD_EXPIRED');
    }

    const event = await Event.findById(hold.eventId).session(session);
    if (!event || event.status !== 'on_sale') {
      throw new AppError('Event is no longer open for checkout.', 409, 'EVENT_NOT_ON_SALE');
    }

    const heldSeats = await Seat.find({
      _id: { $in: hold.seatIds },
      eventId: hold.eventId,
      status: 'held',
      heldBy: user._id,
      holdId: hold._id,
    })
      .session(session)
      .lean();

    if (heldSeats.length !== hold.seatIds.length) {
      throw new AppError(
        'Seat lock integrity check failed: one or more seats are no longer held by this session.',
        409,
        'HOLD_INTEGRITY_CONFLICT'
      );
    }

    const orderId = new mongoose.Types.ObjectId();
    const orderNumber = generateOrderNumber();

    // Mark all seats sold atomically
    const soldRes = await Seat.updateMany(
      {
        _id: { $in: hold.seatIds },
        status: 'held',
        heldBy: user._id,
        holdId: hold._id,
      },
      {
        $set: {
          status: 'sold',
          orderId,
          holdId: null,
          holdExpiresAt: null,
        },
        $inc: { __v: 1 },
      },
      opt
    );

    if (soldRes.modifiedCount !== hold.seatIds.length) {
      throw new AppError('Concurrent checkout conflict detected. Please retry.', 409, 'CHECKOUT_CONFLICT');
    }

    const items = heldSeats.map((s) => ({
      seatId: s._id,
      seatKey: s.seatKey,
      sectionCode: s.sectionCode,
      sectionName: s.sectionName || `Section ${s.sectionCode}`,
      tier: s.tier,
      row: s.row,
      seatNumber: s.seatNumber,
      price: s.price,
    }));

    const subtotal = items.reduce((sum, i) => sum + i.price, 0);
    const serviceFee = Number((subtotal * SERVICE_FEE_RATE).toFixed(2));
    const totalAmount = Number((subtotal + serviceFee).toFixed(2));

    const ticketDocsToCreate = items.map((item) => {
      const ticketCode = generateTicketCode(item.sectionCode, item.row, item.seatNumber);
      const { qrPayload, qrSignature } = signTicketQrPayload({
        ticketCode,
        eventId: event._id,
        seatKey: item.seatKey,
        userId: user._id,
        orderNumber,
      });

      return {
        _id: new mongoose.Types.ObjectId(),
        ticketCode,
        orderId,
        userId: user._id,
        eventId: event._id,
        seatId: item.seatId,
        seatKey: item.seatKey,
        sectionCode: item.sectionCode,
        sectionName: item.sectionName,
        tier: item.tier,
        row: item.row,
        seatNumber: item.seatNumber,
        price: item.price,
        qrPayload,
        qrSignature,
        pdfStatus: 'pending',
        status: 'valid',
      };
    });

    const createdTickets = await Ticket.insertMany(ticketDocsToCreate, opt);

    const [createdOrder] = await Order.create(
      [
        {
          _id: orderId,
          orderNumber,
          userId: user._id,
          eventId: event._id,
          holdId: hold._id,
          idempotencyKey,
          items,
          subtotal,
          serviceFee,
          totalAmount,
          currency: event.currency || 'INR',
          paymentMethod,
          status: 'confirmed',
          ticketIds: createdTickets.map((t) => t._id),
        },
      ],
      opt
    );

    // Delete SeatHold upon conversion
    await SeatHold.deleteOne({ _id: hold._id }, opt);

    // Increment Event.soldCount
    await Event.updateOne({ _id: event._id }, { $inc: { soldCount: items.length } }, opt);

    // Immutable AuditLog inside same ACID transaction
    await AuditLog.create(
      [
        {
          action: 'ORDER_CHECKOUT_COMPLETED',
          severity: 'info',
          actorId: user._id,
          actorRole: user.role,
          actorEmail: user.email,
          resourceType: 'Order',
          resourceId: String(orderId),
          ip: meta.ip || '',
          userAgent: meta.userAgent || '',
          requestId: meta.requestId || '',
          metadata: {
            orderNumber,
            eventId: String(event._id),
            seatKeys: items.map((i) => i.seatKey),
            totalAmount,
            idempotencyKey,
          },
        },
      ],
      opt
    );

    return {
      order: createdOrder.toObject(),
      tickets: createdTickets.map((t) => t.toObject()),
      event: {
        _id: event._id,
        title: event.title,
        venueName: event.venueName,
        kickoffAt: event.kickoffAt,
        homeTeam: event.homeTeam,
        awayTeam: event.awayTeam,
      },
    };
  };

  const result = await runWithTransaction(
    (session) => checkoutCore(session),
    { fallbackFn: () => checkoutCore(null) }
  );

  // Trigger non-blocking async PDF QR ticket generation post-commit
  for (const ticket of result.tickets) {
    queueTicketPdfGeneration({
      ticketId: ticket._id,
      orderNumber: result.order.orderNumber,
      holderName: user.name,
      holderEmail: user.email,
      event: result.event,
    });
  }

  return result;
}

/**
 * ACID Atomic Refund / Cancellation Transaction:
 * - Verifies ownership (`_id` + `userId` unless admin) & event refund cutoff window
 * - Voids all Ticket QR codes
 * - Restores Seat records back to `status: 'available'`
 * - Decrements Event.soldCount
 * - Marks Order `refunded` and writes AuditLog
 */
export async function executeAtomicRefund({ orderId, reason, user, meta = {} }) {
  const isAdmin = user.role === 'admin' || user.role === 'venue_manager';

  const refundCore = async (session = null) => {
    const opt = session ? { session } : {};
    const orderFilter = isAdmin ? { _id: orderId } : { _id: orderId, userId: user._id };

    const order = await Order.findOne(orderFilter).session(session);
    if (!order) {
      throw new AppError('Order not found or not accessible.', 404, 'ORDER_NOT_FOUND');
    }
    if (order.status !== 'confirmed') {
      throw new AppError(`Order is already '${order.status}' and cannot be refunded.`, 409, 'ORDER_NOT_REFUNDABLE');
    }

    const event = await Event.findById(order.eventId).session(session);
    if (!event) {
      throw new AppError('Associated event not found.', 404, 'EVENT_NOT_FOUND');
    }

    const cutoffMs = (event.refundCutoffHours || 24) * 60 * 60 * 1000;
    const cutoffDeadline = new Date(event.kickoffAt.getTime() - cutoffMs);
    if (!isAdmin && Date.now() > cutoffDeadline.getTime()) {
      throw new AppError(
        `Self-service refunds close ${event.refundCutoffHours} hours before kickoff.`,
        400,
        'REFUND_WINDOW_CLOSED'
      );
    }

    const usedTickets = await Ticket.countDocuments({
      orderId: order._id,
      status: 'used',
    }).session(session);

    if (usedTickets > 0) {
      throw new AppError('Cannot refund an order containing tickets already scanned at the gate.', 409, 'TICKET_ALREADY_USED');
    }

    const seatIds = order.items.map((i) => i.seatId);

    // 1. Void tickets
    await Ticket.updateMany({ orderId: order._id }, { $set: { status: 'voided' } }, opt);

    // 2. Restore seats to available
    await Seat.updateMany(
      { _id: { $in: seatIds }, orderId: order._id },
      {
        $set: {
          status: 'available',
          heldBy: null,
          holdId: null,
          holdExpiresAt: null,
          orderId: null,
        },
        $inc: { __v: 1 },
      },
      opt
    );

    // 3. Decrement Event soldCount safely
    await Event.updateOne(
      { _id: event._id, soldCount: { $gte: seatIds.length } },
      { $inc: { soldCount: -seatIds.length } },
      opt
    );

    // 4. Mark order refunded
    order.status = 'refunded';
    order.refundedAt = new Date();
    order.refundReason = reason;
    await order.save(opt);

    // 5. Immutable AuditLog
    await AuditLog.create(
      [
        {
          action: 'ORDER_REFUNDED',
          severity: 'warning',
          actorId: user._id,
          actorRole: user.role,
          actorEmail: user.email,
          resourceType: 'Order',
          resourceId: String(order._id),
          ip: meta.ip || '',
          userAgent: meta.userAgent || '',
          requestId: meta.requestId || '',
          metadata: {
            orderNumber: order.orderNumber,
            refundedAmount: order.totalAmount,
            releasedSeats: order.items.map((i) => i.seatKey),
            reason,
          },
        },
      ],
      opt
    );

    return order.toObject();
  };

  return runWithTransaction(
    (session) => refundCore(session),
    { fallbackFn: () => refundCore(null) }
  );
}

export async function getUserOrders(userId) {
  return Order.find({ userId })
    .populate('eventId', 'title kickoffAt venueName homeTeam awayTeam currency refundCutoffHours')
    .populate('ticketIds')
    .sort({ createdAt: -1 })
    .lean();
}

export async function getOrderByIdForUser(orderId, user) {
  const filter =
    user.role === 'admin' || user.role === 'venue_manager'
      ? { _id: orderId }
      : { _id: orderId, userId: user._id };

  const order = await Order.findOne(filter)
    .populate('eventId', 'title kickoffAt venueName homeTeam awayTeam currency refundCutoffHours')
    .populate('ticketIds')
    .lean();

  if (!order) {
    throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
  }
  return order;
}
