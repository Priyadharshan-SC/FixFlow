import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_BACKEND_ENV_PATH = path.resolve(__dirname, '../../.env');
const DEFAULT_DEV_CLIENT_URL = 'http://localhost:5173';
const DEFAULT_JWT_EXPIRES_IN = '1h';

const MIN_JWT_SECRET_BYTES = 32;
const MIN_JWT_EXPIRES_SECONDS = 60;
const MAX_JWT_EXPIRES_SECONDS = 30 * 24 * 60 * 60; // 30 days

const PLACEHOLDER_SECRETS = new Set([
  'your_jwt_secret_here',
  'replace_with_secure_random_secret',
  'changeme',
  'secret',
  'jwt_secret',
  'default_secret',
  'your-secret-key',
]);

const DURATION_MULTIPLIERS = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86400,
};

const emptyToUndefined = (value) => {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }
  return value;
};

const isValidMongoUri = (value) => {
  if (!/^mongodb(\+srv)?:\/\/\S+$/.test(value)) {
    return false;
  }

  // Ensure a host segment exists after the scheme (optionally preceded by userinfo@).
  const withoutScheme = value.replace(/^mongodb(\+srv)?:\/\//, '');
  const authority = withoutScheme.split(/[/?#]/)[0];
  const hostPart = authority.includes('@') ? authority.split('@').slice(1).join('@') : authority;
  return hostPart.length > 0;
};

const parseClientUrls = (rawValue) => {
  const entries = rawValue
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (entries.length === 0) {
    return null;
  }

  const normalized = [];
  for (const entry of entries) {
    let parsed;
    try {
      parsed = new URL(entry);
    } catch {
      return null;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    normalized.push(parsed.origin);
  }

  return [...new Set(normalized)];
};

const isPlaceholderOrWeakSecret = (value) => {
  const normalized = value.trim().toLowerCase();
  if (PLACEHOLDER_SECRETS.has(normalized)) {
    return true;
  }
  if (/^(your_|replace_with_|placeholder|example|<)/.test(normalized)) {
    return true;
  }
  if (new Set(value).size < 8) {
    return true;
  }
  return false;
};

const isValidJwtDuration = (value) => {
  const match = /^(\d+)(s|m|h|d)$/.exec(value);
  if (!match) {
    return false;
  }
  const amount = Number(match[1]);
  const unit = match[2];
  const seconds = amount * DURATION_MULTIPLIERS[unit];
  return (
    Number.isFinite(seconds) &&
    seconds >= MIN_JWT_EXPIRES_SECONDS &&
    seconds <= MAX_JWT_EXPIRES_SECONDS
  );
};

const envSchema = z
  .object({
    NODE_ENV: z.preprocess(
      emptyToUndefined,
      z.enum(['development', 'test', 'production']).default('development'),
    ),
    PORT: z.preprocess(
      emptyToUndefined,
      z.coerce
        .number({ error: 'PORT must be a valid integer between 1 and 65535' })
        .int('PORT must be a whole number')
        .min(1, 'PORT must be between 1 and 65535')
        .max(65535, 'PORT must be between 1 and 65535')
        .default(5000),
    ),
    MONGO_URI: z.preprocess(
      emptyToUndefined,
      z
        .string({ error: 'MONGO_URI is required' })
        .trim()
        .refine(isValidMongoUri, {
          message: 'MONGO_URI must be a valid mongodb:// or mongodb+srv:// connection string',
        }),
    ),
    CLIENT_URL: z.preprocess(emptyToUndefined, z.string().trim().optional()),
    JWT_SECRET: z.preprocess(
      emptyToUndefined,
      z
        .string({ error: 'JWT_SECRET is required' })
        .refine((val) => Buffer.byteLength(val, 'utf8') >= MIN_JWT_SECRET_BYTES, {
          message: `JWT_SECRET must contain at least ${MIN_JWT_SECRET_BYTES} bytes of secret material`,
        })
        .refine((val) => !isPlaceholderOrWeakSecret(val), {
          message: 'JWT_SECRET must be replaced with a strong non-placeholder secret',
        }),
    ),
    JWT_EXPIRES_IN: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .default(DEFAULT_JWT_EXPIRES_IN)
        .refine(isValidJwtDuration, {
          message:
            'JWT_EXPIRES_IN must be a valid duration between 60s (1m) and 30d (e.g., 15m, 1h, 7d)',
        }),
    ),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production' && !data.CLIENT_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['CLIENT_URL'],
        message: 'CLIENT_URL is required when NODE_ENV is production',
      });
      return;
    }

    const rawClientUrl = data.CLIENT_URL ?? DEFAULT_DEV_CLIENT_URL;
    if (!parseClientUrls(rawClientUrl)) {
      ctx.addIssue({
        code: 'custom',
        path: ['CLIENT_URL'],
        message: 'CLIENT_URL must contain one or more comma-separated http:// or https:// URLs',
      });
    }
  });

/**
 * Validate a raw environment object without mutating process.env or exposing raw secret values.
 */
export function validateEnv(rawEnv = process.env) {
  const result = envSchema.safeParse(rawEnv);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const key = issue.path.length > 0 ? issue.path.join('.') : 'env';
        return `- ${key}: ${issue.message}`;
      })
      .join('\n');

    throw new Error(`Environment validation failed:\n${details}`);
  }

  const effectiveClientUrl = result.data.CLIENT_URL ?? DEFAULT_DEV_CLIENT_URL;
  const clientUrls = parseClientUrls(effectiveClientUrl);

  return Object.freeze({
    NODE_ENV: result.data.NODE_ENV,
    PORT: result.data.PORT,
    MONGO_URI: result.data.MONGO_URI,
    CLIENT_URL: clientUrls.join(','),
    clientUrls: Object.freeze(clientUrls),
    JWT_SECRET: result.data.JWT_SECRET,
    JWT_EXPIRES_IN: result.data.JWT_EXPIRES_IN,
  });
}

/**
 * Load backend/.env via dotenv (if present) and validate environment variables.
 */
export function loadEnv(options = {}) {
  const envPath = options.envPath ?? DEFAULT_BACKEND_ENV_PATH;
  dotenv.config({ path: envPath });
  return validateEnv(process.env);
}
