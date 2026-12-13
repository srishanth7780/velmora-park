import mongoose from 'mongoose';

const importJobSchema = new mongoose.Schema(
  {
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    originalFilename: { type: String, required: true },
    fileFormat: { type: String, enum: ['csv', 'ndjson'], required: true },
    fileSizeBytes: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['queued', 'processing', 'completed', 'failed'],
      default: 'queued',
      index: true,
    },
    totalRows: { type: Number, default: 0 },
    processedRows: { type: Number, default: 0 },
    insertedRows: { type: Number, default: 0 },
    updatedRows: { type: Number, default: 0 },
    failedRows: { type: Number, default: 0 },
    errorReportPath: { type: String, default: null },
    errorMessage: { type: String, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    durationMs: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const ImportJob = mongoose.model('ImportJob', importJobSchema);
