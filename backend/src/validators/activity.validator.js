import { z } from 'zod';
import {
  ACTIVITY_DEFAULT_LIMIT,
  ACTIVITY_DEFAULT_PAGE,
  ACTIVITY_MAX_LIMIT,
} from '../constants/activity.constants.js';
import { MAX_OFFSET } from '../constants/issue.constants.js';
import { strictPositiveInt } from './issue.validator.js';

export const listIssueActivityQuerySchema = z
  .object({
    page: strictPositiveInt('page', ACTIVITY_DEFAULT_PAGE, 10000),
    limit: strictPositiveInt('limit', ACTIVITY_DEFAULT_LIMIT, ACTIVITY_MAX_LIMIT),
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
