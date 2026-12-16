import { z } from 'zod';
import {
  DASHBOARD_ACTIVITY_DEFAULT_LIMIT,
  DASHBOARD_ACTIVITY_MAX_LIMIT,
} from '../constants/activity.constants.js';
import { strictPositiveInt } from './issue.validator.js';

export const dashboardStatsQuerySchema = z.object({}).strict();

export const dashboardActivityQuerySchema = z
  .object({
    limit: strictPositiveInt(
      'limit',
      DASHBOARD_ACTIVITY_DEFAULT_LIMIT,
      DASHBOARD_ACTIVITY_MAX_LIMIT,
    ),
  })
  .strict();
