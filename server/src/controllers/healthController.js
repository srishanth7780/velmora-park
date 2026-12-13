import mongoose from 'mongoose';
import { SeatHold } from '../models/index.js';
import { isTransactionSupported } from '../config/db.js';
import { getActiveImportJobCount } from '../services/streamImportService.js';
import { ApiResponse } from '../utils/ApiResponse.js';

export async function getHealth(req, res) {
  const start = Date.now();
  let mongoStatus = 'disconnected';
  let pingMs = null;

  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.db.admin().ping();
    mongoStatus = 'connected';
    pingMs = Date.now() - start;
  }

  const activeHoldsCount =
    mongoStatus === 'connected'
      ? await SeatHold.countDocuments({ status: 'active', expiresAt: { $gt: new Date() } })
      : 0;

  const mem = process.memoryUsage();
  const isHealthy = mongoStatus === 'connected';

  return ApiResponse.send(res, {
    statusCode: isHealthy ? 200 : 503,
    message: isHealthy ? 'Velmora Park Ticketing Engine healthy.' : 'Service degraded: MongoDB disconnected.',
    data: {
      status: isHealthy ? 'ok' : 'degraded',
      uptimeSeconds: Math.round(process.uptime()),
      nodeVersion: process.version,
      database: {
        status: mongoStatus,
        pingMs,
        acidTransactionsMode: isTransactionSupported() ? 'replica_set_acid' : 'standalone_atomic_fallback',
      },
      inventory: {
        activeHoldsCount,
        activeImportJobs: getActiveImportJobCount(),
      },
      memoryMB: {
        rss: Number((mem.rss / 1024 / 1024).toFixed(1)),
        heapUsed: Number((mem.heapUsed / 1024 / 1024).toFixed(1)),
        heapTotal: Number((mem.heapTotal / 1024 / 1024).toFixed(1)),
      },
    },
  });
}
