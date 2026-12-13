import mongoose from 'mongoose';

const ticketSchema = new mongoose.Schema(
  {
    ticketCode: { type: String, required: true, unique: true, index: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    seatId: { type: mongoose.Schema.Types.ObjectId, ref: 'Seat', required: true },
    seatKey: { type: String, required: true },
    sectionCode: { type: String, required: true },
    sectionName: { type: String, default: '' },
    tier: { type: String, required: true },
    row: { type: String, required: true },
    seatNumber: { type: Number, required: true },
    price: { type: Number, required: true },
    qrPayload: { type: String, required: true },
    qrSignature: { type: String, required: true },
    pdfPath: { type: String, default: null },
    pdfStatus: {
      type: String,
      enum: ['pending', 'ready', 'failed'],
      default: 'pending',
    },
    status: {
      type: String,
      enum: ['valid', 'used', 'voided'],
      default: 'valid',
      index: true,
    },
    scannedAt: { type: Date, default: null },
    scannedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    gateName: { type: String, default: '' },
  },
  { timestamps: true }
);

export const Ticket = mongoose.model('Ticket', ticketSchema);
