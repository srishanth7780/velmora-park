import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { Ticket, Order, Event, User } from '../models/index.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ensureDir, fileExists } from '../utils/fileCleanup.js';
import { formatInr } from '../utils/currency.js';

/**
 * Generates a styled Velmora Park PDF e-ticket containing a scannable HMAC-signed QR code.
 * Writes asynchronously to disk via a Node.js WriteStream.
 */
export async function generateTicketPdfNow({ ticket, orderNumber, holderName, holderEmail, event }) {
  await ensureDir(env.paths.tickets);
  const filename = `${ticket.ticketCode}.pdf`;
  const outputPath = path.join(env.paths.tickets, filename);

  const qrBuffer = await QRCode.toBuffer(ticket.qrPayload, {
    type: 'png',
    width: 240,
    margin: 1,
    color: { dark: '#070b14', light: '#ffffff' },
  });

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [600, 320],
      margin: 0,
      info: {
        Title: `Velmora Park E-Ticket — ${ticket.seatKey}`,
        Author: 'Velmora Park 3D Ticketing Engine',
      },
    });

    const writeStream = fs.createWriteStream(outputPath);
    doc.pipe(writeStream);

    // Dark obsidian background
    doc.rect(0, 0, 600, 320).fill('#070b14');

    // Top cyan LED accent bar
    doc.rect(0, 0, 600, 6).fill('#00d4ff');

    // Left main panel
    doc.fillColor('#00d4ff').font('Helvetica-Bold').fontSize(11).text('VELMORA PARK  |  OFFICIAL E-TICKET', 28, 24);
    doc.fillColor('#f8fafc').font('Helvetica-Bold').fontSize(20).text(event?.title || 'Velmora Park Matchday', 28, 46, {
      width: 360,
    });

    const kickoffStr = event?.kickoffAt
      ? new Date(event.kickoffAt).toUTCString().replace(' GMT', ' UTC')
      : 'TBA';
    doc.fillColor('#94a3b8').font('Helvetica').fontSize(10).text(`${event?.venueName || 'Velmora Park'}  •  ${kickoffStr}`, 28, 96);

    // Seat grid callout box
    doc.roundedRect(28, 124, 352, 76, 8).fillAndStroke('#0f172a', '#1e293b');
    const cols = [
      { label: 'SECTION', value: ticket.sectionCode, x: 44 },
      { label: 'ROW', value: ticket.row, x: 140 },
      { label: 'SEAT', value: String(ticket.seatNumber), x: 214 },
      { label: 'TIER', value: ticket.tier.toUpperCase(), x: 288 },
    ];
    for (const c of cols) {
      doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(8).text(c.label, c.x, 138);
      doc.fillColor('#facc15').font('Helvetica-Bold').fontSize(18).text(c.value, c.x, 154);
    }

    // Holder & order footer
    doc.fillColor('#cbd5e1').font('Helvetica-Bold').fontSize(10).text(`Holder: ${holderName || 'Velmora Fan'}`, 28, 218);
    doc.fillColor('#94a3b8').font('Helvetica').fontSize(9).text(`Email: ${holderEmail || '-'}`, 28, 234);
    doc.fillColor('#94a3b8').font('Helvetica').fontSize(9).text(`Order: ${orderNumber}   •   Ticket: ${ticket.ticketCode}`, 28, 250);
    doc.fillColor('#38bdf8').font('Helvetica-Bold').fontSize(10).text(`Paid: ${formatInr(ticket.price)}   •   Status: ${ticket.status.toUpperCase()}`, 28, 274);

    // Perforated tear divider
    doc
      .save()
      .moveTo(404, 18)
      .lineTo(404, 302)
      .dash(4, { space: 4 })
      .strokeColor('#334155')
      .stroke()
      .restore();

    // Right QR panel
    doc.roundedRect(422, 42, 154, 154, 10).fill('#ffffff');
    doc.image(qrBuffer, 431, 51, { width: 136, height: 136 });

    doc.fillColor('#00d4ff').font('Helvetica-Bold').fontSize(9).text('HMAC-SHA256 VERIFIED', 422, 208, {
      width: 154,
      align: 'center',
    });
    doc.fillColor('#94a3b8').font('Helvetica').fontSize(8).text('Scan at Velmora Park Turnstile', 422, 224, {
      width: 154,
      align: 'center',
    });
    doc.fillColor('#64748b').font('Courier').fontSize(7).text(ticket.seatKey, 422, 246, {
      width: 154,
      align: 'center',
    });

    doc.end();
    writeStream.on('finish', resolve);
    writeStream.on('error', reject);
  });

  await Ticket.updateOne(
    { _id: ticket._id },
    { $set: { pdfPath: outputPath, pdfStatus: 'ready' } }
  );

  return outputPath;
}

/**
 * Triggers non-blocking background PDF generation using setImmediate so HTTP checkout
 * returns immediately while PDF generation completes asynchronously.
 */
export function queueTicketPdfGeneration({ ticketId, orderNumber, holderName, holderEmail, event }) {
  setImmediate(async () => {
    try {
      const ticket = await Ticket.findById(ticketId).lean();
      if (!ticket) return;
      await generateTicketPdfNow({ ticket, orderNumber, holderName, holderEmail, event });
      logger.info('Generated QR PDF e-ticket asynchronously', {
        ticketCode: ticket.ticketCode,
        orderNumber,
      });
    } catch (err) {
      logger.error('Async PDF ticket generation failed', {
        ticketId: String(ticketId),
        message: err.message,
      });
      await Ticket.updateOne({ _id: ticketId }, { $set: { pdfStatus: 'failed' } }).catch(() => {});
    }
  });
}

export async function ensureTicketPdfReady(ticketId) {
  const ticket = await Ticket.findById(ticketId).lean();
  if (!ticket) return null;

  if (ticket.pdfPath && (await fileExists(ticket.pdfPath))) {
    return { ticket, pdfPath: ticket.pdfPath };
  }

  const [order, event, holder] = await Promise.all([
    Order.findById(ticket.orderId).select('orderNumber').lean(),
    Event.findById(ticket.eventId).select('title venueName kickoffAt').lean(),
    User.findById(ticket.userId).select('name email').lean(),
  ]);

  const pdfPath = await generateTicketPdfNow({
    ticket,
    orderNumber: order?.orderNumber || 'ORDER',
    holderName: holder?.name || 'Velmora Fan',
    holderEmail: holder?.email || '',
    event,
  });

  return { ticket, pdfPath };
}
