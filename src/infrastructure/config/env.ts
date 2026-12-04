import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PRODUCTION = NODE_ENV === 'production';
const IS_TEST = NODE_ENV === 'test' || process.env.JEST_WORKER_ID !== undefined;

const INSECURE_DEFAULTS = new Set([
  'default-secret',
  'dreamout_default_secret_key_change_in_production',
  'changeme',
  'secret',
]);

function resolveJwtSecret(): string {
  const configured = (process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET || '').trim();

  if (configured) {
    if (IS_PRODUCTION && (configured.length < 16 || INSECURE_DEFAULTS.has(configured))) {
      throw new Error(
        '[Config] JWT_SECRET (or JWT_ACCESS_SECRET) must be a strong secret (at least 16 characters) in production.'
      );
    }
    return configured;
  }

  if (IS_PRODUCTION) {
    throw new Error(
      '[Config] Missing required JWT_SECRET (or JWT_ACCESS_SECRET) environment variable in production.'
    );
  }

  if (!IS_TEST) {
    console.warn(
      '[Config] JWT_SECRET is not set in environment; generating an ephemeral process-only secret for development.'
    );
  }

  return crypto.randomBytes(32).toString('hex');
}

function resolveDatabaseUrl(): string {
  const dbUrl = (process.env.DATABASE_URL || '').trim();
  if (IS_PRODUCTION && !dbUrl) {
    throw new Error('[Config] Missing required DATABASE_URL environment variable in production.');
  }
  return dbUrl;
}

export const config = {
  nodeEnv: NODE_ENV,
  isProduction: IS_PRODUCTION,
  port: parseInt(process.env.PORT || '2000', 10),
  databaseUrl: resolveDatabaseUrl(),
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cloudinaryCloudName:
    process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME || '',
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
};

export function validateEnvironment(): void {
  if (IS_PRODUCTION) {
    if (!config.databaseUrl) {
      throw new Error('[Config] DATABASE_URL is required in production.');
    }
    if (!config.jwtSecret || config.jwtSecret.length < 16) {
      throw new Error('[Config] Valid JWT_SECRET is required in production.');
    }
  }
}
