import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from './env.js';
import { AppError } from '../utils/AppError.js';

[env.paths.uploads, env.paths.manifests, env.paths.assets, env.paths.errorReports, env.paths.tickets].forEach(
  (dir) => fs.mkdirSync(dir, { recursive: true })
);

function createDiskStorage(destinationDir) {
  return multer.diskStorage({
    destination(_req, _file, cb) {
      cb(null, destinationDir);
    },
    filename(_req, file, cb) {
      const ext = path.extname(file.originalname || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
      const safeName = `${crypto.randomUUID()}${ext}`;
      cb(null, safeName);
    },
  });
}

function createFilter({ allowedExts, allowedMimes, label }) {
  return (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    const extOk = allowedExts.includes(ext);
    const mimeOk = allowedMimes.includes(mime);

    if (!extOk || !mimeOk) {
      return cb(
        new AppError(
          `Invalid ${label} file type (${ext || 'unknown'} / ${mime || 'unknown'}). Allowed extensions: ${allowedExts.join(', ')}`,
          400,
          'INVALID_FILE_TYPE'
        )
      );
    }
    return cb(null, true);
  };
}

export const seatManifestMulter = multer({
  storage: createDiskStorage(env.paths.manifests),
  limits: {
    fileSize: 100 * 1024 * 1024, // 100 MB
    files: 1,
  },
  fileFilter: createFilter({
    label: 'seat manifest',
    allowedExts: ['.csv', '.ndjson', '.jsonl'],
    allowedMimes: [
      'text/csv',
      'application/csv',
      'text/plain',
      'application/x-ndjson',
      'application/ndjson',
      'application/json',
      'application/vnd.ms-excel',
      'application/octet-stream',
    ],
  }),
});

export const venueBannerMulter = multer({
  storage: createDiskStorage(env.paths.assets),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
    files: 1,
  },
  fileFilter: createFilter({
    label: 'venue banner/texture',
    allowedExts: ['.png', '.jpg', '.jpeg', '.webp'],
    allowedMimes: ['image/png', 'image/jpeg', 'image/webp'],
  }),
});

export const venue3dAssetMulter = multer({
  storage: createDiskStorage(env.paths.assets),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB
    files: 1,
  },
  fileFilter: createFilter({
    label: '3D venue asset',
    allowedExts: ['.glb', '.mp4', '.webm'],
    allowedMimes: ['model/gltf-binary', 'application/octet-stream', 'video/mp4', 'video/webm'],
  }),
});
