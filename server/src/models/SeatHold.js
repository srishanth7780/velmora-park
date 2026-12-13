import mongoose from 'mongoose';

const seatHoldSchema = new mongoose.Schema(
  {
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    seatIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Seat', required: true }],
    seatKeys: [{ type: String, required: true }],
    totalAmount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['active', 'converted', 'released', 'expired'],
      default: 'active',
      index: true,
    },
    extensionsUsed: { type: Number, default: 0, max: 2 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

// TTL index automatically purges expired hold documents when expiresAt is reached
seatHoldSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
seatHoldSchema.index({ userId: 1, status: 1 });

export const SeatHold = mongoose.model('SeatHold', seatHoldSchema);
