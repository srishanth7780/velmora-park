import { Transform } from 'node:stream';

const VALID_TIERS = new Set(['Lower', 'Club', 'Upper']);
const TIER_PRICE_FLOORS = { Lower: 45, Club: 110, Upper: 25 };

function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toBool(v) {
  if (typeof v === 'boolean') return v;
  const s = String(v ?? '').trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

function rowToIndex(rowLabel) {
  const clean = String(rowLabel || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!clean) return 0;
  let idx = 0;
  for (let i = 0; i < clean.length; i += 1) {
    idx = idx * 26 + (clean.charCodeAt(i) - 64);
  }
  return Math.max(idx - 1, 0);
}

/**
 * Custom Transform stream that validates each seat manifest row, computes `seatKey`
 * (e.g. `113-H-15`), normalizes 3D coordinates + camera POV vectors + dynamic pricing tier,
 * and diverts malformed rows into a separate dead-letter `.jsonl` stream without aborting valid rows.
 */
export class SeatCoordinateTransform extends Transform {
  constructor({ eventId, deadLetterStream, sectionMap = new Map() }) {
    super({ objectMode: true, highWaterMark: 512 });
    this.eventId = eventId;
    this.deadLetterStream = deadLetterStream;
    this.sectionMap = sectionMap;
    this.stats = {
      totalRows: 0,
      validRows: 0,
      failedRows: 0,
    };
  }

  _writeDeadLetter(rowNumber, errors, raw, callback) {
    this.stats.failedRows += 1;
    const entry = `${JSON.stringify({ rowNumber, errors, raw })}\n`;
    if (this.deadLetterStream && !this.deadLetterStream.destroyed) {
      const canContinue = this.deadLetterStream.write(entry);
      if (!canContinue) {
        this.deadLetterStream.once('drain', () => callback());
        return;
      }
    }
    callback();
  }

  _transform(item, _encoding, callback) {
    this.stats.totalRows += 1;
    const { rowNumber, raw } = item;

    if (!raw || raw.__parseError) {
      return this._writeDeadLetter(
        rowNumber,
        [raw?.__parseError || 'Empty or unreadable record'],
        raw,
        callback
      );
    }

    const errors = [];
    const sectionCode = String(raw.sectionCode || raw.section || '').trim().toUpperCase();
    const row = String(raw.row || '').trim().toUpperCase();
    const seatNumber = toNum(raw.seatNumber ?? raw.seat);
    const tier = String(raw.tier || '').trim();
    const rawPrice = toNum(raw.price);

    const x = toNum(raw.x ?? raw.coordX);
    const y = toNum(raw.y ?? raw.coordY);
    const z = toNum(raw.z ?? raw.coordZ);
    const lookAtX = toNum(raw.lookAtX ?? 0);
    const lookAtY = toNum(raw.lookAtY ?? 1.2);
    const lookAtZ = toNum(raw.lookAtZ ?? 0);
    const sightlineScore = toNum(raw.sightlineScore ?? 85);

    if (!sectionCode || !/^[A-Z0-9]{2,12}$/.test(sectionCode)) {
      errors.push('Invalid or missing sectionCode');
    }
    if (!row || !/^[A-Z]{1,3}$/.test(row)) {
      errors.push('Invalid or missing row label (expected A-ZZ)');
    }
    if (!seatNumber || !Number.isInteger(seatNumber) || seatNumber < 1 || seatNumber > 500) {
      errors.push('Invalid seatNumber (must be integer 1–500)');
    }
    if (!VALID_TIERS.has(tier)) {
      errors.push(`Invalid tier '${tier}' (expected Lower, Club, or Upper)`);
    }
    if (rawPrice === null || rawPrice <= 0 || rawPrice > 25000) {
      errors.push('Invalid price (must be > 0 and <= 25000)');
    }
    if (x === null || y === null || z === null || Math.abs(x) > 300 || Math.abs(z) > 300 || y < -5 || y > 120) {
      errors.push('Invalid 3D coordinates (x, y, z out of stadium bounds)');
    }
    if (lookAtX === null || lookAtY === null || lookAtZ === null) {
      errors.push('Invalid lookAt vector');
    }
    if (sightlineScore === null || sightlineScore < 1 || sightlineScore > 100) {
      errors.push('sightlineScore must be between 1 and 100');
    }

    if (errors.length > 0) {
      return this._writeDeadLetter(rowNumber, errors, raw, callback);
    }

    const sectionInfo = this.sectionMap.get(sectionCode);
    const aisle = toBool(raw.aisle);
    const accessible = toBool(raw.accessible);
    const floorPrice = TIER_PRICE_FLOORS[tier] || 25;
    const computedPrice = Math.max(Math.round(rawPrice), floorPrice);

    const povX = toNum(raw.povX) ?? Number((x * 0.992).toFixed(3));
    const povY = toNum(raw.povY) ?? Number((y + 1.25).toFixed(3));
    const povZ = toNum(raw.povZ) ?? Number((z * 0.992).toFixed(3));

    const seatDoc = {
      eventId: this.eventId,
      sectionId: sectionInfo?._id || null,
      sectionCode,
      sectionName: String(raw.sectionName || sectionInfo?.name || `Section ${sectionCode} · ${tier} Tier`),
      stand: String(raw.stand || sectionInfo?.stand || `${tier} Stand`),
      tier,
      row,
      rowIndex: rowToIndex(row),
      seatNumber,
      seatKey: `${sectionCode}-${row}-${seatNumber}`,
      price: computedPrice,
      aisle,
      accessible,
      sightlineScore: Math.round(sightlineScore),
      coords3D: { x, y, z },
      povCamera: { x: povX, y: povY, z: povZ },
      lookAt: { x: lookAtX, y: lookAtY, z: lookAtZ },
    };

    this.stats.validRows += 1;
    callback(null, seatDoc);
  }
}
