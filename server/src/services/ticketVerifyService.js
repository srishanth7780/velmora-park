import { Ticket, AuditLog } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { verifyTicketQrPayload } from '../utils/qrSigner.js';

export async function verifyAndCheckInTicket({ qrPayload, gateName, commitCheckIn = true, staffUser, meta = {} }) {
  const sigCheck = verifyTicketQrPayload(qrPayload);
  if (!sigCheck.valid) {
    await AuditLog.create({
      action: 'TICKET_SCAN_REJECTED_SIGNATURE',
      severity: 'high',
      actorId: staffUser._id,
      actorRole: staffUser.role,
      actorEmail: staffUser.email,
      resourceType: 'Ticket',
      ip: meta.ip || '',
      requestId: meta.requestId || '',
      metadata: { reason: sigCheck.reason, gateName },
    });
    throw new AppError(`Invalid ticket QR signature: ${sigCheck.reason}`, 400, 'INVALID_QR_SIGNATURE');
  }

  const { tc: ticketCode } = sigCheck.payload;
  const ticket = await Ticket.findOne({ ticketCode })
    .populate('eventId', 'title kickoffAt venueName')
    .populate('userId', 'name email');

  if (!ticket) {
    throw new AppError('Ticket not found in box-office registry.', 404, 'TICKET_NOT_FOUND');
  }

  if (ticket.qrPayload !== qrPayload) {
    throw new AppError('QR payload mismatch against issued ticket record.', 400, 'QR_PAYLOAD_MISMATCH');
  }

  if (ticket.status === 'voided') {
    return {
      admitted: false,
      reason: 'TICKET_VOIDED',
      message: 'Entry denied: this ticket was refunded and voided.',
      ticket: ticket.toObject(),
    };
  }

  if (ticket.status === 'used') {
    await AuditLog.create({
      action: 'TICKET_SCAN_DUPLICATE',
      severity: 'warning',
      actorId: staffUser._id,
      actorRole: staffUser.role,
      actorEmail: staffUser.email,
      resourceType: 'Ticket',
      resourceId: String(ticket._id),
      ip: meta.ip || '',
      requestId: meta.requestId || '',
      metadata: { ticketCode, gateName, previousScanAt: ticket.scannedAt },
    });

    return {
      admitted: false,
      reason: 'ALREADY_SCANNED',
      message: `Entry denied: ticket already scanned at ${ticket.gateName || 'another gate'} on ${ticket.scannedAt?.toISOString()}.`,
      ticket: ticket.toObject(),
    };
  }

  if (commitCheckIn) {
    // Atomic single-use transition preventing simultaneous double-scan at two turnstiles
    const updated = await Ticket.findOneAndUpdate(
      { _id: ticket._id, status: 'valid' },
      {
        $set: {
          status: 'used',
          scannedAt: new Date(),
          scannedBy: staffUser._id,
          gateName,
        },
      },
      { new: true }
    )
      .populate('eventId', 'title kickoffAt venueName')
      .populate('userId', 'name email')
      .lean();

    if (!updated) {
      return {
        admitted: false,
        reason: 'CONCURRENT_SCAN',
        message: 'Entry denied: ticket was just scanned at another turnstile.',
        ticket: ticket.toObject(),
      };
    }

    await AuditLog.create({
      action: 'TICKET_CHECKED_IN',
      severity: 'info',
      actorId: staffUser._id,
      actorRole: staffUser.role,
      actorEmail: staffUser.email,
      resourceType: 'Ticket',
      resourceId: String(updated._id),
      ip: meta.ip || '',
      requestId: meta.requestId || '',
      metadata: { ticketCode, seatKey: updated.seatKey, gateName },
    });

    return {
      admitted: true,
      reason: 'VALID_ADMITTED',
      message: `Entry granted — ${updated.seatKey} (${updated.sectionName}).`,
      ticket: updated,
    };
  }

  return {
    admitted: true,
    reason: 'VALID_PREVIEW',
    message: `Valid ticket — ${ticket.seatKey} (preview mode, not yet marked used).`,
    ticket: ticket.toObject(),
  };
}
