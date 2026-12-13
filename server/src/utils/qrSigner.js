import crypto from 'node:crypto';
import { env } from '../config/env.js';

/**
 * Signs a canonical QR payload with HMAC-SHA256 for tamper-proof gate verification.
 * Format: base64url(JSON payload).hmacHex
 */
export function signTicketQrPayload({ ticketCode, eventId, seatKey, userId, orderNumber }) {
  const payload = {
    v: 1,
    tc: ticketCode,
    ev: String(eventId),
    sk: seatKey,
    uid: String(userId),
    ord: orderNumber,
    iat: Math.floor(Date.now() / 1000),
  };

  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', env.QR_HMAC_SECRET)
    .update(encoded)
    .digest('hex');

  return {
    qrPayload: `${encoded}.${signature}`,
    qrSignature: signature,
  };
}

export function verifyTicketQrPayload(qrPayload) {
  if (typeof qrPayload !== 'string' || !qrPayload.includes('.')) {
    return { valid: false, reason: 'Malformed QR payload format' };
  }

  const [encoded, providedSig] = qrPayload.split('.');
  if (!encoded || !providedSig) {
    return { valid: false, reason: 'Incomplete QR signature segment' };
  }

  const expectedSig = crypto
    .createHmac('sha256', env.QR_HMAC_SECRET)
    .update(encoded)
    .digest('hex');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');

  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Invalid HMAC-SHA256 signature' };
  }

  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!decoded.tc || !decoded.ev || !decoded.sk) {
      return { valid: false, reason: 'Missing required ticket claims' };
    }
    return { valid: true, payload: decoded };
  } catch {
    return { valid: false, reason: 'Corrupted QR payload encoding' };
  }
}
