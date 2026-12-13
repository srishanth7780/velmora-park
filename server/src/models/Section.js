import mongoose from 'mongoose';

const sectionSchema = new mongoose.Schema(
  {
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    venueId: { type: mongoose.Schema.Types.ObjectId, ref: 'Venue', required: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    stand: { type: String, required: true, trim: true },
    tier: {
      type: String,
      enum: ['Lower', 'Club', 'Upper'],
      required: true,
      index: true,
    },
    basePrice: { type: Number, required: true, min: 1 },
    startDeg: { type: Number, required: true },
    endDeg: { type: Number, required: true },
    totalRows: { type: Number, required: true, min: 1 },
    seatsPerRow: { type: Number, required: true, min: 1 },
    geometry: {
      innerRadiusX: Number,
      innerRadiusZ: Number,
      outerRadiusX: Number,
      outerRadiusZ: Number,
      baseY: Number,
      topY: Number,
      center3D: { type: [Number], default: [0, 0, 0] },
      sectionCameraPos: { type: [Number], default: [0, 20, 40] },
      sectionLookAt: { type: [Number], default: [0, 0, 0] },
      colorHex: { type: String, default: '#00d4ff' },
    },
  },
  { timestamps: true }
);

sectionSchema.index({ eventId: 1, code: 1 }, { unique: true });

export const Section = mongoose.model('Section', sectionSchema);
