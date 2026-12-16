import { z } from 'zod';
import { MAX_PASSWORD_BYTES, MIN_PASSWORD_LENGTH } from '../utils/password.js';

const nameSchema = z
  .string({ error: 'Name is required' })
  .trim()
  .min(2, 'Name must be between 2 and 80 characters')
  .max(80, 'Name must be between 2 and 80 characters');

const emailSchema = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .email('Please provide a valid email address');

const registrationPasswordSchema = z
  .string({ error: 'Password is required' })
  .min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`)
  .refine((val) => Buffer.byteLength(val, 'utf8') <= MAX_PASSWORD_BYTES, {
    message: `Password must not exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes`,
  });

const loginPasswordSchema = z
  .string({ error: 'Password is required' })
  .min(1, 'Password is required')
  .refine((val) => Buffer.byteLength(val, 'utf8') <= MAX_PASSWORD_BYTES, {
    message: `Password must not exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes`,
  });

export const registerSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: registrationPasswordSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: loginPasswordSchema,
  })
  .strict();

export const adminSeedSchema = registerSchema;
