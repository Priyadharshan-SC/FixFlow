import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { loadEnv } from './config/env.js';
import { createAuthenticate } from './middleware/authenticate.js';
import { createErrorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import { createRateLimiter } from './middleware/rateLimiter.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createActivityRouter } from './routes/activity.routes.js';
import { createCommentRouter } from './routes/comment.routes.js';
import { createDashboardRouter } from './routes/dashboard.routes.js';
import { createHealthRouter } from './routes/health.routes.js';
import { createIssueRouter } from './routes/issue.routes.js';
import { createUserRouter } from './routes/user.routes.js';
import { ApiError } from './utils/ApiError.js';

/**
 * Configure and return an Express application instance without starting a network listener
 * or opening a database connection at import time.
 */
export function createApp(options = {}) {
  const env = options.env ?? loadEnv();
  const app = express();

  const allowedOrigins = new Set(env.clientUrls ?? []);
  const authenticateMiddleware =
    options.authenticateMiddleware ??
    createAuthenticate({
      env,
      UserModel: options.UserModel,
    });

  // 1. Security headers
  app.use(helmet());

  // 2. Origin-restricted CORS (allows non-browser requests without an Origin header)
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(new ApiError(403, 'Origin not allowed by CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      exposedHeaders: ['Retry-After'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  // 3. Development request logging
  if (env.NODE_ENV === 'development') {
    app.use(morgan('dev'));
  }

  // 4. JSON body parsing with a bounded payload limit
  app.use(express.json({ limit: '1mb' }));

  // 5. Preserved root startup check endpoint (updated to Phase 5)
  app.get('/', (req, res) => {
    res.status(200).json({
      name: 'FixFlow API',
      phase: 5,
      status: 'running',
    });
  });

  // 6. Health check mounted before the general API rate limiter so probes are never throttled
  app.use('/api/health', createHealthRouter({ getDatabaseStatus: options.getDatabaseStatus }));

  // 7. General rate limiter protecting API endpoints
  app.use('/api', createRateLimiter(options.rateLimitOptions));

  // 8. Authentication routes (with stricter login/register rate limiters)
  app.use(
    '/api/auth',
    createAuthRouter({
      env,
      UserModel: options.UserModel,
      authService: options.authService,
      authenticateMiddleware,
      registerRateLimitOptions: options.registerRateLimitOptions,
      loginRateLimitOptions: options.loginRateLimitOptions,
    }),
  );

  // 9. Issue management, comments, activity history, developer directory, and dashboard routes
  app.use(
    '/api/issues',
    createIssueRouter({
      env,
      IssueModel: options.IssueModel,
      UserModel: options.UserModel,
      CommentModel: options.CommentModel,
      ActivityLogModel: options.ActivityLogModel,
      runTransactionFn: options.runTransactionFn,
      issueService: options.issueService,
      authenticateMiddleware,
    }),
  );

  app.use(
    '/api/issues',
    createCommentRouter({
      env,
      CommentModel: options.CommentModel,
      IssueModel: options.IssueModel,
      ActivityLogModel: options.ActivityLogModel,
      UserModel: options.UserModel,
      runTransactionFn: options.runTransactionFn,
      commentService: options.commentService,
      authenticateMiddleware,
    }),
  );

  app.use(
    '/api/issues',
    createActivityRouter({
      env,
      ActivityLogModel: options.ActivityLogModel,
      IssueModel: options.IssueModel,
      UserModel: options.UserModel,
      activityService: options.activityService,
      authenticateMiddleware,
    }),
  );

  app.use(
    '/api/users',
    createUserRouter({
      env,
      UserModel: options.UserModel,
      userService: options.userService,
      authenticateMiddleware,
    }),
  );

  app.use(
    '/api/dashboard',
    createDashboardRouter({
      env,
      IssueModel: options.IssueModel,
      ActivityLogModel: options.ActivityLogModel,
      UserModel: options.UserModel,
      dashboardService: options.dashboardService,
      authenticateMiddleware,
    }),
  );

  // 10. 404 handler for unmatched routes
  app.use(notFound);

  // 11. Centralized error handler
  app.use(createErrorHandler({ nodeEnv: env.NODE_ENV, logger: options.logger }));

  return app;
}
