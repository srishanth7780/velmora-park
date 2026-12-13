import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema(
  {
    seatId: { type: mongoose.Schema.Types.ObjectId, ref: 'Seat', required: true },
    seatKey: { type: String, required: true },
    sectionCode: { type: String, required: true },
    sectionName: { type: String, default: '' },
    tier: { type: String, required: true },
    row: { type: String, required: true },
    seatNumber: { type: Number, required: true },
    price: { type: Number, required: true },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    holdId: { type: mongoose.Schema.Types.ObjectId, ref: 'SeatHold', default: null },
    idempotencyKey: { type: String, required: true },
    items: { type: [orderItemSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    serviceFee: { type: Number, required: true, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    paymentMethod: {
      brand: { type: String, default: 'Visa' },
      last4: { type: String, default: '4242' },
    },
    status: {
      type: String,
      enum: ['confirmed', 'refunded', 'cancelled'],
      default: 'confirmed',
      index: true,
    },
    ticketIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Ticket' }],
    refundedAt: { type: Date, default: null },
    refundReason: { type: String, default: '' },
  },
  { timestamps: true }
);

// Guarantees zero duplicate charges per user for identical Idempotency-Key retries
orderSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });
orderSchema.index({ eventId: 1, status: 1, createdAt: -1 });

export const Order = mongoose.model('Order', orderSchema);
