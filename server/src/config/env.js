import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverRoot = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(serverRoot, '.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z
    .string()
    .min(1)
    .default('mongodb://127.0.0.1:27017/velmora_park'),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173,http://127.0.0.1:5173'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('velmora_dev_access_secret_change_me_in_production_64chars_01'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('velmora_dev_refresh_secret_change_me_in_production_64chars_02'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  QR_HMAC_SECRET: z
    .string()
    .min(16)
    .default('velmora_qr_hmac_signing_secret_change_me_in_production_2027'),
  HOLD_DURATION_MINUTES: z.coerce.number().int().min(1).max(60).default(10),
  MAX_SEATS_PER_HOLD: z.coerce.number().int().min(1).max(12).default(6),
  HOLD_REAPER_INTERVAL_MS: z.coerce.number().int().min(5000).default(30000),
  COOKIE_SECURE: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  COOKIE_SAME_SITE: z.enum(['strict', 'lax', 'none']).default('strict'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  isProd: parsed.data.NODE_ENV === 'production',
  isDev: parsed.data.NODE_ENV === 'development',
  corsOrigins: parsed.data.CORS_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  paths: {
    root: serverRoot,
    logs: path.join(serverRoot, 'src', 'logs'),
    uploads: path.join(serverRoot, 'uploads'),
    manifests: path.join(serverRoot, 'uploads', 'manifests'),
    assets: path.join(serverRoot, 'uploads', 'assets'),
    errorReports: path.join(serverRoot, 'uploads', 'error-reports'),
    tickets: path.join(serverRoot, 'generated-tickets'),
    sampleData: path.join(serverRoot, 'sample-data'),
  },
};
