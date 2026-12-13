import { Writable } from 'node:stream';
import { Seat } from '../models/index.js';

/**
 * Backpressure-aware Writable stream that buffers up to `batchSize` (default 1,000)
 * validated seat documents and executes `Seat.bulkWrite(ops, { ordered: false })`.
 * Invokes `callback()` only AFTER MongoDB acknowledges each batch, ensuring
 * bounded RAM usage even on 50,000+ row stadium manifests.
 */
export class MongoSeatBatchWritable extends Writable {
  constructor({ batchSize = 1000, onBatchCommitted = null } = {}) {
    super({ objectMode: true, highWaterMark: batchSize });
    this.batchSize = batchSize;
    this.onBatchCommitted = onBatchCommitted;
    this.buffer = [];
    this.stats = {
      processedRows: 0,
      insertedRows: 0,
      updatedRows: 0,
      batchCount: 0,
    };
  }

  async _flushBatch() {
    if (this.buffer.length === 0) return;

    const batch = this.buffer;
    this.buffer = [];

    const ops = batch.map((seat) => ({
      updateOne: {
        filter: {
          eventId: seat.eventId,
          sectionCode: seat.sectionCode,
          row: seat.row,
          seatNumber: seat.seatNumber,
        },
        update: {
          $set: {
            sectionId: seat.sectionId,
            sectionName: seat.sectionName,
            stand: seat.stand,
            tier: seat.tier,
            rowIndex: seat.rowIndex,
            seatKey: seat.seatKey,
            price: seat.price,
            aisle: seat.aisle,
            accessible: seat.accessible,
            sightlineScore: seat.sightlineScore,
            coords3D: seat.coords3D,
            povCamera: seat.povCamera,
            lookAt: seat.lookAt,
          },
          $setOnInsert: {
            status: 'available',
            heldBy: null,
            holdId: null,
            holdExpiresAt: null,
            orderId: null,
          },
        },
        upsert: true,
      },
    }));

    const result = await Seat.bulkWrite(ops, { ordered: false });

    this.stats.batchCount += 1;
    this.stats.processedRows += batch.length;
    this.stats.insertedRows += result.upsertedCount || 0;
    this.stats.updatedRows += result.modifiedCount || 0;

    if (typeof this.onBatchCommitted === 'function') {
      await this.onBatchCommitted({ ...this.stats });
    }
  }

  _write(seatDoc, _encoding, callback) {
    this.buffer.push(seatDoc);
    if (this.buffer.length >= this.batchSize) {
      this._flushBatch()
        .then(() => callback())
        .catch((err) => callback(err));
    } else {
      callback();
    }
  }

  _final(callback) {
    this._flushBatch()
      .then(() => callback())
      .catch((err) => callback(err));
  }
}
