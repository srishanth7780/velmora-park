import fs from 'node:fs';
import path from 'node:path';
import { AuditLog, ImportJob } from '../models/index.js';
import { env } from '../config/env.js';
import * as streamImportService from '../services/streamImportService.js';
import { streamEventSalesExport } from '../streams/salesExportCursorStream.js';
import { streamAssetWithByteRange } from '../streams/assetRangeStream.js';
import { ApiFeatures } from '../utils/ApiFeatures.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { AppError } from '../utils/AppError.js';
import { fileExists } from '../utils/fileCleanup.js';

export async function startSeatManifestImport(req, res) {
  if (!req.file) {
    throw new AppError(
      'Missing seat manifest file. Upload CSV or NDJSON under form field "manifest".',
      400,
      'FILE_REQUIRED'
    );
  }

  // Tell globalErrorHandler not to unlink because the async job now owns temp file cleanup
  req.fileRetainedByJob = true;

  const job = await streamImportService.enqueueSeatManifestImport({
    eventId: req.body.eventId,
    file: req.file,
    user: req.user,
    meta: { requestId: req.requestId },
  });

  return ApiResponse.send(res, {
    statusCode: 202,
    message: 'Seat manifest accepted for asynchronous streaming ETL ingestion.',
    data: {
      jobId: String(job._id),
      job,
      pollUrl: `/api/v1/admin/imports/${job._id}`,
    },
  });
}

export async function listImportJobs(req, res) {
  const jobs = await streamImportService.listImportJobs(req.query.eventId || null);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Import jobs retrieved.',
    data: { jobs },
  });
}

export async function getImportJobStatus(req, res) {
  const job = await streamImportService.getImportJobById(req.params.jobId);
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Import job status retrieved.',
    data: { job },
  });
}

export async function downloadImportErrorReport(req, res) {
  const job = await ImportJob.findById(req.params.jobId).lean();
  if (!job) throw new AppError('Import job not found.', 404, 'IMPORT_JOB_NOT_FOUND');
  if (!job.errorReportPath || !(await fileExists(job.errorReportPath))) {
    throw new AppError('No dead-letter error report exists for this import job.', 404, 'ERROR_REPORT_NOT_FOUND');
  }

  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="import-errors-${job._id}.jsonl"`);
  fs.createReadStream(job.errorReportPath).pipe(res);
}

export async function exportEventSales(req, res) {
  await streamEventSalesExport({
    eventId: req.params.eventId,
    format: req.query.format || 'csv',
    res,
  });
}

export async function listAuditLogs(req, res) {
  const features = new ApiFeatures(AuditLog, req.query, {}, {
    allowedFilters: ['severity', 'action'],
    allowedSortFields: ['createdAt', 'severity', 'action'],
    defaultSort: { createdAt: -1 },
    defaultLimit: 40,
    maxLimit: 100,
  })
    .filter()
    .sort()
    .paginate();

  const { items, meta } = await features.execute();
  return ApiResponse.send(res, {
    statusCode: 200,
    message: 'Audit logs retrieved.',
    data: { logs: items },
    meta,
  });
}

export async function uploadVenueAsset(req, res) {
  if (!req.file) {
    throw new AppError('Missing asset file.', 400, 'FILE_REQUIRED');
  }
  req.fileRetainedByJob = true;
  return ApiResponse.send(res, {
    statusCode: 201,
    message: 'Venue asset uploaded successfully.',
    data: {
      filename: req.file.filename,
      originalName: req.file.originalname,
      sizeBytes: req.file.size,
      streamUrl: `/api/v1/admin/assets/${req.file.filename}`,
    },
  });
}

export async function streamVenueAsset(req, res) {
  const filename = path.basename(req.params.filename);
  const uploadedCandidate = path.join(env.paths.assets, filename);
  const sampleCandidate = path.join(env.paths.sampleData, filename);

  const filePath = (await fileExists(uploadedCandidate)) ? uploadedCandidate : sampleCandidate;
  await streamAssetWithByteRange({ filePath, req, res });
}
