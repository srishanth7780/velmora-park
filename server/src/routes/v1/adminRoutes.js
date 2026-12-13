import { Router } from 'express';
import * as adminController from '../../controllers/adminController.js';
import { authenticate } from '../../middlewares/auth.js';
import { authorize } from '../../middlewares/rbac.js';
import { uploadSeatManifest, uploadVenue3dAsset } from '../../middlewares/upload.js';
import { validate } from '../../middlewares/validate.js';
import {
  importManifestSchema,
  importJobParamSchema,
  exportSalesSchema,
  auditLogsQuerySchema,
  assetStreamParamSchema,
} from '../../validators/adminValidator.js';

const router = Router();

// Public HTTP 206 byte-range streaming for 3D .glb venue models & preview videos
router.get('/assets/:filename', validate(assetStreamParamSchema), adminController.streamVenueAsset);

// Protected Venue Operations & Admin routes
router.use(authenticate);

router.post(
  '/imports',
  authorize('venue_manager', 'admin'),
  uploadSeatManifest,
  validate(importManifestSchema),
  adminController.startSeatManifestImport
);
router.get('/imports', authorize('venue_manager', 'admin'), adminController.listImportJobs);
router.get(
  '/imports/:jobId',
  authorize('venue_manager', 'admin'),
  validate(importJobParamSchema),
  adminController.getImportJobStatus
);
router.get(
  '/imports/:jobId/errors',
  authorize('venue_manager', 'admin'),
  validate(importJobParamSchema),
  adminController.downloadImportErrorReport
);

router.get(
  '/events/:eventId/export-sales',
  authorize('venue_manager', 'admin'),
  validate(exportSalesSchema),
  adminController.exportEventSales
);

router.post(
  '/assets/upload',
  authorize('venue_manager', 'admin'),
  uploadVenue3dAsset,
  adminController.uploadVenueAsset
);

router.get(
  '/audit-logs',
  authorize('admin', 'venue_manager'),
  validate(auditLogsQuerySchema),
  adminController.listAuditLogs
);

export default router;
