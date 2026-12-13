import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Order } from '../models/index.js';

function escapeCsvField(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const CSV_HEADERS = [
  'orderNumber',
  'status',
  'createdAt',
  'customerName',
  'customerEmail',
  'seatCount',
  'seatKeys',
  'tiers',
  'subtotal',
  'serviceFee',
  'totalAmount',
  'currency',
  'paymentBrand',
  'paymentLast4',
];

/**
 * Streams box-office order records directly from MongoDB using `.find().lean().cursor()`
 * piped through a serialization Transform stream straight to HTTP response `res`
 * with zero full-dataset buffering in memory.
 */
export async function streamEventSalesExport({ eventId, format = 'csv', res }) {
  const filename = `velmora-sales-${eventId}-${Date.now()}.${format}`;
  const contentType = format === 'csv' ? 'text/csv; charset=utf-8' : 'application/x-ndjson; charset=utf-8';

  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');

  const cursor = Order.find({ eventId })
    .populate('userId', 'name email')
    .sort({ createdAt: -1 })
    .lean()
    .cursor({ batchSize: 250 });

  let headerWritten = false;

  const serializer = new Transform({
    writableObjectMode: true,
    readableObjectMode: false,
    transform(order, _encoding, callback) {
      const record = {
        orderNumber: order.orderNumber,
        status: order.status,
        createdAt: order.createdAt ? new Date(order.createdAt).toISOString() : '',
        customerName: order.userId?.name || 'Guest',
        customerEmail: order.userId?.email || '',
        seatCount: Array.isArray(order.items) ? order.items.length : 0,
        seatKeys: (order.items || []).map((i) => i.seatKey).join('; '),
        tiers: [...new Set((order.items || []).map((i) => i.tier))].join('; '),
        subtotal: order.subtotal,
        serviceFee: order.serviceFee,
        totalAmount: order.totalAmount,
        currency: order.currency || 'INR',
        paymentBrand: order.paymentMethod?.brand || 'Card',
        paymentLast4: order.paymentMethod?.last4 || '0000',
      };

      if (format === 'ndjson') {
        callback(null, `${JSON.stringify(record)}\n`);
        return;
      }

      let chunk = '';
      if (!headerWritten) {
        chunk += `${CSV_HEADERS.join(',')}\n`;
        headerWritten = true;
      }
      chunk += `${CSV_HEADERS.map((col) => escapeCsvField(record[col])).join(',')}\n`;
      callback(null, chunk);
    },
    flush(callback) {
      if (format === 'csv' && !headerWritten) {
        this.push(`${CSV_HEADERS.join(',')}\n`);
      }
      callback();
    },
  });

  await pipeline(cursor, serializer, res);
}
