import fs from 'node:fs/promises';
import { logger } from '../config/logger.js';

export async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true });
}

export async function safeUnlink(filePath) {
  if (!filePath) return false;
  try {
    await fs.unlink(filePath);
    return true;
  } catch (err) {
    if (err.code !== 'ENOENT') {
      logger.warn('Failed to clean up temporary file', { filePath, message: err.message });
    }
    return false;
  }
}

export async function fileExists(filePath) {
  try {
    await fs.stat(filePath);
    return true;
  } catch {
    return false;
  }
}
