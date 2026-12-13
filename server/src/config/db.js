import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

const POOL_OPTIONS = {
  maxPoolSize: 30,
  minPoolSize: 5,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
  autoIndex: true,
};

let listenersAttached = false;
let transactionsSupported = null;

function attachLifecycleListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('connected', () => {
    logger.info('MongoDB connection established', {
      host: mongoose.connection.host,
      db: mongoose.connection.name,
    });
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB connection disconnected');
  });

  mongoose.connection.on('reconnected', () => {
    logger.info('MongoDB connection reconnected');
  });

  mongoose.connection.on('error', (err) => {
    logger.error('MongoDB runtime error', { message: err.message });
  });
}

export async function detectTransactionSupport() {
  try {
    const admin = mongoose.connection.db.admin();
    const hello = await admin.command({ hello: 1 });
    transactionsSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
    if (transactionsSupported) {
      logger.info('MongoDB replica set/sharded topology detected: multi-document ACID transactions enabled', {
        replicaSet: hello.setName || 'mongos',
      });
    } else {
      logger.warn(
        'Standalone MongoDB detected: using atomic conditional-update fallback. Run `docker compose up -d` for replica-set ACID transactions.'
      );
    }
  } catch (err) {
    transactionsSupported = false;
    logger.warn('Could not probe MongoDB topology; defaulting to adaptive transaction runner', {
      reason: err.message,
    });
  }
  return transactionsSupported;
}

export function isTransactionSupported() {
  return transactionsSupported === true;
}

export async function connectDB({ maxRetries = 6, baseDelayMs = 1000 } = {}) {
  attachLifecycleListeners();

  let attempt = 0;
  while (attempt < maxRetries) {
    attempt += 1;
    try {
      await mongoose.connect(env.MONGODB_URI, POOL_OPTIONS);
      await detectTransactionSupport();
      return mongoose.connection;
    } catch (err) {
      const delay = Math.min(baseDelayMs * 2 ** (attempt - 1), 16000);
      logger.error(`MongoDB startup connection attempt ${attempt}/${maxRetries} failed`, {
        message: err.message,
        nextRetryMs: attempt < maxRetries ? delay : null,
      });

      if (attempt >= maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close(false);
    logger.info('MongoDB connection closed gracefully');
  }
}
