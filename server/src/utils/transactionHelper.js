import mongoose from 'mongoose';
import { isTransactionSupported } from '../config/db.js';
import { logger } from '../config/logger.js';

function isTransientWriteConflict(err) {
  if (!err) return false;
  if (err.code === 112 || err.codeName === 'WriteConflict') return true;
  if (typeof err.hasErrorLabel === 'function') {
    return (
      err.hasErrorLabel('TransientTransactionError') ||
      err.hasErrorLabel('UnknownTransactionCommitResult')
    );
  }
  return false;
}

function isStandaloneTxUnsupported(err) {
  if (!err) return false;
  return (
    err.code === 20 ||
    /Transaction numbers are only allowed on a replica set member or mongos/i.test(err.message || '')
  );
}

/**
 * Runs an operation inside a MongoDB ACID transaction (`mongoose.startSession()` +
 * `session.withTransaction()`) with automatic retry on WriteConflict (code 112).
 *
 * If running against a standalone local mongod without a replica set initialized,
 * automatically falls back to `fallbackFn` (atomic conditional updates + manual compensation)
 * so developers can run locally even without Docker while preserving replica-set ACID guarantees.
 */
export async function runWithTransaction(txFn, { fallbackFn = null, maxRetries = 3 } = {}) {
  if (!isTransactionSupported() && fallbackFn) {
    return fallbackFn();
  }

  let attempt = 0;
  while (attempt < maxRetries) {
    attempt += 1;
    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(
        async () => {
          result = await txFn(session);
        },
        {
          readConcern: { level: 'snapshot' },
          writeConcern: { w: 'majority' },
          readPreference: 'primary',
        }
      );
      return result;
    } catch (err) {
      if (isStandaloneTxUnsupported(err) && fallbackFn) {
        logger.warn('Standalone MongoDB rejected transaction; executing atomic fallback path');
        return fallbackFn();
      }
      if (isTransientWriteConflict(err) && attempt < maxRetries) {
        const backoff = 40 * 2 ** (attempt - 1);
        logger.warn(`WriteConflict on transaction attempt ${attempt}/${maxRetries}; retrying in ${backoff}ms`);
        await new Promise((r) => setTimeout(r, backoff));
        continue;
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }
}
