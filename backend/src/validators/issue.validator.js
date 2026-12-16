import { z } from 'zod';
import {
  DEFAULT_LIMIT,
  DEFAULT_PAGE,
  ISSUE_PRIORITIES,
  ISSUE_SORT_FIELDS,
  ISSUE_STATUSES,
  MAX_LIMIT,
  MAX_OFFSET,
  MAX_SEARCH_LENGTH,
  SORT_ORDERS,
} from '../constants/issue.constants.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const objectIdSchema = z
  .string({ error: 'Identifier must be a string' })
  .regex(OBJECT_ID_REGEX, 'Invalid MongoDB ObjectId');

export const strictPositiveInt = (fieldName, defaultValue, maxValue) =>
  z.preprocess(
    (val) => {
      if (val === undefined) {
        return defaultValue;
      }
      if (typeof val === 'number') {
        return val;
      }
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (!/^\d+$/.test(trimmed)) {
          return Number.NaN;
        }
        return Number(trimmed);
      }
      return Number.NaN;
    },
    z
      .number({ error: `${fieldName} must be a positive integer` })
      .int(`${fieldName} must be a whole number`)
      .min(1, `${fieldName} must be at least 1`)
      .max(maxValue, `${fieldName} must not exceed ${maxValue}`),
  );

const strictOptionalBoolean = (fieldName) =>
  z.preprocess(
    (val) => {
      if (val === undefined) {
        return undefined;
      }
      if (val === true || val === 'true') {
        return true;
      }
      if (val === false || val === 'false') {
        return false;
      }
      return `INVALID_${fieldName}`;
    },
    z.boolean({ error: `${fieldName} must be true or false` }).optional(),
  );

const searchQuerySchema = z.preprocess((val) => {
  if (val === undefined) {
    return undefined;
  }
  if (typeof val !== 'string') {
    return val;
  }
  const trimmed = val.trim();
  return trimmed === '' ? undefined : trimmed;
}, z.string({ error: 'search must be a string' }).max(MAX_SEARCH_LENGTH, `search must not exceed ${MAX_SEARCH_LENGTH} characters`).optional());

const titleSchema = z
  .string({ error: 'Title is required' })
  .trim()
  .min(5, 'Title must be between 5 and 150 characters')
  .max(150, 'Title must be between 5 and 150 characters');

const descriptionSchema = z
  .string({ error: 'Description is required' })
  .trim()
  .min(10, 'Description must be between 10 and 5000 characters')
  .max(5000, 'Description must be between 10 and 5000 characters');

export const issueIdParamsSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export const createIssueSchema = z
  .object({
    title: titleSchema,
    description: descriptionSchema,
    priority: z.enum(ISSUE_PRIORITIES, { error: 'Priority must be low, medium, high, or critical' }).default('medium'),
  })
  .strict();

export const updateIssueSchema = z
  .object({
    title: titleSchema.optional(),
    description: descriptionSchema.optional(),
    priority: z
      .enum(ISSUE_PRIORITIES, { error: 'Priority must be low, medium, high, or critical' })
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.title !== undefined || data.description !== undefined || data.priority !== undefined,
    {
      message: 'At least one editable field (title, description, or priority) is required',
    },
  );

export const assignIssueSchema = z
  .object({
    assigneeId: z.union([objectIdSchema, z.null()], {
      error: 'assigneeId must be a valid ObjectId or null',
    }),
  })
  .strict();

export const updateIssueStatusSchema = z
  .object({
    status: z.enum(ISSUE_STATUSES, {
      error: 'Status must be open, in_progress, or resolved',
    }),
  })
  .strict();

export const listIssuesQuerySchema = z
  .object({
    page: strictPositiveInt('page', DEFAULT_PAGE, 10000),
    limit: strictPositiveInt('limit', DEFAULT_LIMIT, MAX_LIMIT),
    search: searchQuerySchema,
    status: z.enum(ISSUE_STATUSES, { error: 'Invalid status filter' }).optional(),
    priority: z.enum(ISSUE_PRIORITIES, { error: 'Invalid priority filter' }).optional(),
    assignee: z
      .union([z.literal('unassigned'), objectIdSchema], {
        error: 'assignee must be a valid ObjectId or unassigned',
      })
      .optional(),
    reporter: objectIdSchema.optional(),
    assignedToMe: strictOptionalBoolean('assignedToMe'),
    reportedByMe: strictOptionalBoolean('reportedByMe'),
    sortBy: z.enum(ISSUE_SORT_FIELDS, { error: 'Unsupported sortBy field' }).default('createdAt'),
    sortOrder: z.enum(SORT_ORDERS, { error: 'sortOrder must be asc or desc' }).default('desc'),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.assignedToMe !== undefined && data.assignee !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['assignedToMe'],
        message: 'Conflicting filters: cannot combine assignee and assignedToMe',
      });
    }
    if (data.reportedByMe !== undefined && data.reporter !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['reportedByMe'],
        message: 'Conflicting filters: cannot combine reporter and reportedByMe',
      });
    }
    if ((data.page - 1) * data.limit > MAX_OFFSET) {
      ctx.addIssue({
        code: 'custom',
        path: ['page'],
        message: `Pagination offset exceeds maximum allowed limit (${MAX_OFFSET})`,
      });
    }
  });

export const listDevelopersQuerySchema = z
  .object({
    page: strictPositiveInt('page', DEFAULT_PAGE, 10000),
    limit: strictPositiveInt('limit', DEFAULT_LIMIT, MAX_LIMIT),
    search: searchQuerySchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    if ((data.page - 1) * data.limit > MAX_OFFSET) {
      ctx.addIssue({
        code: 'custom',
        path: ['page'],
        message: `Pagination offset exceeds maximum allowed limit (${MAX_OFFSET})`,
      });
    }
  });
