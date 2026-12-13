import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, index: true },
    severity: {
      type: String,
      enum: ['info', 'warning', 'high', 'critical'],
      default: 'info',
      index: true,
    },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    actorRole: { type: String, default: 'system' },
    actorEmail: { type: String, default: '' },
    resourceType: { type: String, default: '' },
    resourceId: { type: String, default: '' },
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
    requestId: { type: String, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

auditLogSchema.index({ createdAt: -1, severity: 1 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
