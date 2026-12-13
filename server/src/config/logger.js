import fs from 'node:fs';
import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import { env } from './env.js';

const isVercel = Boolean(process.env.VERCEL);
if (!isVercel) fs.mkdirSync(env.paths.logs, { recursive: true });

const jsonFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

const devConsoleFormat = winston.format.combine(
  winston.format.colorize({ all: true }),
  winston.format.timestamp({ format: 'HH:mm:ss.SSS' }),
  winston.format.printf(({ timestamp, level, message, requestId, userId, ...meta }) => {
    const reqTag = requestId ? ` [req:${requestId.slice(0, 8)}]` : '';
    const userTag = userId ? ` [uid:${userId}]` : '';
    const extra = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
    return `${timestamp} ${level}${reqTag}${userTag}: ${message}${extra}`;
  })
);

const transports = [];
if (!isVercel) {
  transports.push(
    new DailyRotateFile({
      dirname: env.paths.logs,
      filename: 'error-%DATE%.log',
      datePattern: 'YYYY-MM-DD',
      level: 'error',
      zippedArchive: true,
      maxSize: '20m',
      maxFiles: '14d',
      format: jsonFormat,
    }),
    new DailyRotateFile({
      dirname: env.paths.logs,
      filename: 'combined-%DATE%.log',
      datePattern: 'YYYY-MM-DD',
      zippedArchive: true,
      maxSize: '50m',
      maxFiles: '14d',
      format: jsonFormat,
    })
  );
}

if (!env.isProd) {
  transports.push(
    new winston.transports.Console({
      level: 'debug',
      format: devConsoleFormat,
    })
  );
} else {
  transports.push(
    new winston.transports.Console({
      level: 'info',
      format: jsonFormat,
    })
  );
}

export const logger = winston.createLogger({
  level: env.isProd ? 'info' : 'debug',
  defaultMeta: { service: 'velmora-park-api' },
  transports,
  exitOnError: false,
});
