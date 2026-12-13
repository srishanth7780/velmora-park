import mongoose from 'mongoose';

const venueSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    slug: { type: String, required: true, trim: true, unique: true, lowercase: true },
    city: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true },
    capacity: { type: Number, required: true, min: 1 },
    pitchDimensions: {
      lengthMeters: { type: Number, default: 105 },
      widthMeters: { type: Number, default: 68 },
    },
    model3dAssetPath: { type: String, default: 'velmora-preview.glb' },
    bannerUrl: { type: String, default: '' },
    description: { type: String, default: '' },
  },
  { timestamps: true }
);

export const Venue = mongoose.model('Venue', venueSchema);
