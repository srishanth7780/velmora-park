import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Event, Section, Seat, ImportJob, AuditLog } from '../models/index.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';
import { ensureDir, safeUnlink } from '../utils/fileCleanup.js';
import { createSeatManifestParser } from '../streams/seatCsvParser.js';
import { SeatCoordinateTransform } from '../streams/seatCoordinateTransform.js';
import { MongoSeatBatchWritable } from '../streams/mongoSeatBatchWriter.js';

const activeJobQueue = new Set();

export function getActiveImportJobCount() {
  return activeJobQueue.size;
}

/**
 * Enqueues a non-blocking streaming ETL job backed by MongoDB `ImportJob`.
 * Immediately returns the `queued` job document so the HTTP endpoint responds with `202 Accepted`.
 */
export async function enqueueSeatManifestImport({ eventId, file, user, meta = {} }) {
  const event = await Event.findById(eventId).lean();
  if (!event) {
    await safeUnlink(file.path);
    throw new AppError('Target event not found.', 404, 'EVENT_NOT_FOUND');
  }

  const ext = path.extname(file.originalname || '').toLowerCase();
  const fileFormat = ext === '.csv' ? 'csv' : 'ndjson';

  const job = await ImportJob.create({
    eventId: event._id,
    uploadedBy: user._id,
    originalFilename: file.originalname,
    fileFormat,
    fileSizeBytes: file.size || 0,
    status: 'queued',
  });

  // Launch background streaming ETL worker without blocking the request cycle
  setImmediate(() => {
    runStreamingManifestJob({
      jobId: job._id,
      eventId: event._id,
      filePath: file.path,
      fileFormat,
      user,
      meta,
    });
  });

  return job.toObject();
}

async function runStreamingManifestJob({ jobId, eventId, filePath, fileFormat, user, meta }) {
  activeJobQueue.add(String(jobId));
  const startedAt = Date.now();
  await ensureDir(env.paths.errorReports);

  const errorReportPath = path.join(env.paths.errorReports, `import-errors-${jobId}.jsonl`);
  let deadLetterStream = null;

  try {
    await ImportJob.updateOne(
      { _id: jobId },
      { $set: { status: 'processing', startedAt: new Date(startedAt) } }
    );

    const sections = await Section.find({ eventId }).select('_id code name stand').lean();
    const sectionMap = new Map(sections.map((s) => [s.code, s]));

    deadLetterStream = fs.createWriteStream(errorReportPath, { encoding: 'utf8' });

    const sourceStream = fs.createReadStream(filePath, { highWaterMark: 64 * 1024 });
    const { input: parserIn, output: parserOut } = createSeatManifestParser(fileFormat);
    const coordinateTransform = new SeatCoordinateTransform({
      eventId,
      deadLetterStream,
      sectionMap,
    });

    const batchWriter = new MongoSeatBatchWritable({
      batchSize: 1000,
      onBatchCommitted: async (writerStats) => {
        await ImportJob.updateOne(
          { _id: jobId },
          {
            $set: {
              totalRows: coordinateTransform.stats.totalRows,
              processedRows: writerStats.processedRows,
              insertedRows: writerStats.insertedRows,
              updatedRows: writerStats.updatedRows,
              failedRows: coordinateTransform.stats.failedRows,
            },
          }
        );
      },
    });

    if (parserIn === parserOut) {
      await pipeline(sourceStream, parserIn, coordinateTransform, batchWriter);
    } else {
      sourceStream.pipe(parserIn);
      sourceStream.on('error', (err) => parserIn.destroy(err));
      await pipeline(parserOut, coordinateTransform, batchWriter);
    }

    // Close dead-letter stream cleanly
    await new Promise((resolve, reject) => {
      deadLetterStream.end(() => resolve());
      deadLetterStream.on('error', reject);
    });

    // If zero rows failed, delete the empty dead-letter error file
    const hasErrors = coordinateTransform.stats.failedRows > 0;
    if (!hasErrors) {
      await safeUnlink(errorReportPath);
    }

    // Refresh total seats count on Event
    const totalSeats = await Seat.countDocuments({ eventId });
    await Event.updateOne({ _id: eventId }, { $set: { totalSeats } });

    const durationMs = Date.now() - startedAt;
    await ImportJob.updateOne(
      { _id: jobId },
      {
        $set: {
          status: 'completed',
          totalRows: coordinateTransform.stats.totalRows,
          processedRows: batchWriter.stats.processedRows,
          insertedRows: batchWriter.stats.insertedRows,
          updatedRows: batchWriter.stats.updatedRows,
          failedRows: coordinateTransform.stats.failedRows,
          errorReportPath: hasErrors ? errorReportPath : null,
          completedAt: new Date(),
          durationMs,
        },
      }
    );

    await AuditLog.create({
      action: 'SEAT_MANIFEST_IMPORT_COMPLETED',
      severity: 'info',
      actorId: user._id,
      actorRole: user.role,
      actorEmail: user.email,
      resourceType: 'ImportJob',
      resourceId: String(jobId),
      requestId: meta.requestId || '',
      metadata: {
        eventId: String(eventId),
        totalRows: coordinateTransform.stats.totalRows,
        processedRows: batchWriter.stats.processedRows,
        insertedRows: batchWriter.stats.insertedRows,
        updatedRows: batchWriter.stats.updatedRows,
        failedRows: coordinateTransform.stats.failedRows,
        durationMs,
      },
    });

    logger.info('Streaming seat manifest import completed', {
      jobId: String(jobId),
      processedRows: batchWriter.stats.processedRows,
      failedRows: coordinateTransform.stats.failedRows,
      durationMs,
    });
  } catch (err) {
    logger.error('Streaming seat manifest import failed', {
      jobId: String(jobId),
      message: err.message,
    });

    if (deadLetterStream && !deadLetterStream.closed) {
      deadLetterStream.destroy();
    }

    await ImportJob.updateOne(
      { _id: jobId },
      {
        $set: {
          status: 'failed',
          errorMessage: err.message,
          completedAt: new Date(),
          durationMs: Date.now() - startedAt,
        },
      }
    ).catch(() => {});
  } finally {
    activeJobQueue.delete(String(jobId));
    // Guaranteed temp file cleanup on success or failure
    await safeUnlink(filePath);
  }
}

export async function getImportJobById(jobId) {
  const job = await ImportJob.findById(jobId)
    .populate('eventId', 'title kickoffAt')
    .populate('uploadedBy', 'name email')
    .lean();
  if (!job) {
    throw new AppError('Import job not found.', 404, 'IMPORT_JOB_NOT_FOUND');
  }
  return job;
}

export async function listImportJobs(eventId = null) {
  const filter = eventId ? { eventId } : {};
  return ImportJob.find(filter)
    .populate('eventId', 'title kickoffAt')
    .populate('uploadedBy', 'name email')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
}
