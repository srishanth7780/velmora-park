import http from 'node:http';
import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { startHoldReaper, stopHoldReaper } from './utils/holdReaperJob.js';
import { getActiveImportJobCount } from './services/streamImportService.js';

let server = null;
let isShuttingDown = false;

async function gracefulShutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.warn(`Received ${signal}. Starting graceful shutdown...`);
  stopHoldReaper();

  try {
    if (server) {
      await new Promise((resolve) => {
        server.close(() => {
          logger.info('HTTP server stopped accepting new connections');
          resolve();
        });
      });
    }

    // Wait briefly (up to 10s) for any active streaming ETL jobs to flush cleanly
    const waitStart = Date.now();
    while (getActiveImportJobCount() > 0 && Date.now() - waitStart < 10000) {
      await new Promise((r) => setTimeout(r, 250));
    }

    await disconnectDB();
    logger.info('Graceful shutdown complete. Exiting.');
    process.exit(0);
  } catch (err) {
    logger.error('Error during graceful shutdown', { message: err.message });
    process.exit(1);
  }
}

async function bootstrap() {
  try {
    await connectDB();
    const app = createApp();
    server = http.createServer(app);

    server.listen(env.PORT, () => {
      logger.info(`Velmora Park API running on http://localhost:${env.PORT}`, {
        env: env.NODE_ENV,
        docs: `http://localhost:${env.PORT}/api/docs`,
      });
    });

    startHoldReaper();

    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('unhandledRejection', (reason) => {
      logger.error('Unhandled Promise Rejection', {
        reason: reason instanceof Error ? reason.message : String(reason),
      });
    });
    process.on('uncaughtException', (err) => {
      logger.error('Uncaught Exception', { message: err.message, stack: err.stack });
      gracefulShutdown('uncaughtException');
    });
  } catch (err) {
    logger.error('Failed to bootstrap Velmora Park server', { message: err.message });
    process.exit(1);
  }
}

bootstrap();
