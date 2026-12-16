import { z } from 'zod';
import {
  COMMENT_DEFAULT_LIMIT,
  COMMENT_DEFAULT_PAGE,
  COMMENT_MAX_LIMIT,
  COMMENT_MAX_LENGTH,
} from '../constants/activity.constants.js';
import { MAX_OFFSET } from '../constants/issue.constants.js';
import { strictPositiveInt } from './issue.validator.js';

export const createCommentSchema = z
  .object({
    content: z
      .string({ error: 'Comment content is required' })
      .trim()
      .min(1, 'Comment content cannot be empty')
      .max(COMMENT_MAX_LENGTH, `Comment content must not exceed ${COMMENT_MAX_LENGTH} characters`),
  })
  .strict();

export const listCommentsQuerySchema = z
  .object({
    page: strictPositiveInt('page', COMMENT_DEFAULT_PAGE, 10000),
    limit: strictPositiveInt('limit', COMMENT_DEFAULT_LIMIT, COMMENT_MAX_LIMIT),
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
