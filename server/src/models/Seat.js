import mongoose from 'mongoose';

const vec3Schema = new mongoose.Schema(
  {
    x: { type: Number, required: true },
    y: { type: Number, required: true },
    z: { type: Number, required: true },
  },
  { _id: false }
);

const seatSchema = new mongoose.Schema(
  {
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    sectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', default: null },
    sectionCode: { type: String, required: true, trim: true, uppercase: true },
    sectionName: { type: String, default: '' },
    stand: { type: String, default: '' },
    tier: {
      type: String,
      enum: ['Lower', 'Club', 'Upper'],
      required: true,
    },
    row: { type: String, required: true, trim: true, uppercase: true },
    rowIndex: { type: Number, default: 0 },
    seatNumber: { type: Number, required: true, min: 1 },
    seatKey: { type: String, required: true, trim: true }, // e.g., "113-H-15"
    status: {
      type: String,
      enum: ['available', 'held', 'sold', 'blocked'],
      default: 'available',
    },
    price: { type: Number, required: true, min: 1 },
    aisle: { type: Boolean, default: false },
    accessible: { type: Boolean, default: false },
    sightlineScore: { type: Number, default: 85, min: 1, max: 100 },
    coords3D: { type: vec3Schema, required: true },
    povCamera: { type: vec3Schema, required: true },
    lookAt: { type: vec3Schema, required: true },
    heldBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    holdId: { type: mongoose.Schema.Types.ObjectId, ref: 'SeatHold', default: null },
    holdExpiresAt: { type: Date, default: null },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
  },
  {
    timestamps: true,
    versionKey: '__v',
    optimisticConcurrency: true,
  }
);

// 1. Compound unique index preventing duplicate seats per event
seatSchema.index({ eventId: 1, sectionCode: 1, row: 1, seatNumber: 1 }, { unique: true });

// 2. Hot-query compound index for 3D section seat rendering & filtering
seatSchema.index({ eventId: 1, sectionCode: 1, status: 1, price: 1 });

// 3. Support index for expired-hold reaper sweeps & user holds
seatSchema.index({ status: 1, holdExpiresAt: 1 });
seatSchema.index({ eventId: 1, tier: 1, status: 1, price: 1 });

export const Seat = mongoose.model('Seat', seatSchema);
