import mongoose from 'mongoose';

const eventSchema = new mongoose.Schema(
  {
    venueId: { type: mongoose.Schema.Types.ObjectId, ref: 'Venue', required: true, index: true },
    venueName: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    category: {
      type: String,
      enum: ['football', 'concert', 'rugby', 'esports', 'special'],
      default: 'football',
    },
    homeTeam: { type: String, default: '', trim: true },
    awayTeam: { type: String, default: '', trim: true },
    competition: { type: String, default: 'Velmora Premier Cup', trim: true },
    kickoffAt: { type: Date, required: true, index: true },
    gatesOpenAt: { type: Date, required: true },
    refundCutoffHours: { type: Number, default: 24, min: 0 },
    status: {
      type: String,
      enum: ['draft', 'on_sale', 'sold_out', 'completed', 'cancelled'],
      default: 'on_sale',
      index: true,
    },
    currency: { type: String, default: 'INR', uppercase: true },
    totalSeats: { type: Number, default: 0, min: 0 },
    soldCount: { type: Number, default: 0, min: 0 },
    bannerImage: { type: String, default: '' },
    tags: { type: [String], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

// Full-text search index across match metadata
eventSchema.index({
  title: 'text',
  homeTeam: 'text',
  awayTeam: 'text',
  venueName: 'text',
  tags: 'text',
});

export const Event = mongoose.model('Event', eventSchema);
