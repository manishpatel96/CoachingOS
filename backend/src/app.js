const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const db = require('./config/database');
const AppError = require('./utils/AppError');
const { csrfProtect } = require('./middleware/csrfProtect');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./modules/auth/auth.routes');
const { platformRouter, tenantRouter } = require('./modules/tenants/tenants.routes');
const usersRoutes = require('./modules/users/users.routes');
const rolesRoutes = require('./modules/roles/roles.routes');
const instituteRoutes = require('./modules/institute/institute.routes');
const { admissionsRouter, publicAdmissionsRouter } = require('./modules/admissions/admissions.routes');
const { studentsRouter, portalRouter } = require('./modules/students/students.routes');
const { feesRouter, feesWebhookRouter } = require('./modules/fees/fees.routes');
const attendanceRoutes = require('./modules/attendance/attendance.routes');
const examsRoutes = require('./modules/exams/exams.routes');
const communicationRoutes = require('./modules/communication/communication.routes');
const { automationRouter, webhookRouter } = require('./modules/automation/automation.routes');
const analyticsRoutes = require('./modules/analytics/analytics.routes');
const testsRoutes = require('./modules/tests/tests.routes');
const chatRoutes = require('./modules/chat/chat.routes');

const app = express();

// Trust Nginx / load-balancer X-Forwarded-For headers in production
app.set('trust proxy', 1);

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      // Allow server-to-server, mobile apps, or curl without Origin header
      if (!origin) return callback(null, true);
      const allowedOrigins = env.getCorsOrigins();
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new AppError('Origin not allowed by CORS', 403, 'CORS_FORBIDDEN'));
    },
    credentials: true,
  })
);

app.use(
  express.json({
    limit: '2mb',
    verify: (req, _res, buf) => {
      if (req.originalUrl && req.originalUrl.startsWith('/api/v1/webhooks')) {
        req.rawBody = Buffer.from(buf);
      }
    },
  })
);
app.use(cookieParser());
if (!env.isTest) {
  app.use(morgan(env.isProduction ? 'combined' : 'dev'));
}

const rateLimitMessage = {
  success: false,
  code: 'RATE_LIMITED',
  message: 'Too many requests. Please try again later.',
};

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => Number(process.env.AUTH_RATE_LIMIT_MAX || (env.isProduction ? 40 : 120)),
  standardHeaders: true,
  legacyHeaders: false,
  message: rateLimitMessage,
});

const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => Number(process.env.PUBLIC_RATE_LIMIT_MAX || 100),
  standardHeaders: true,
  legacyHeaders: false,
  message: rateLimitMessage,
});

const webhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: () => Number(process.env.WEBHOOK_RATE_LIMIT_MAX || 60),
  standardHeaders: true,
  legacyHeaders: false,
  message: rateLimitMessage,
});

const globalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => Number(process.env.API_RATE_LIMIT_MAX || 600),
  standardHeaders: true,
  legacyHeaders: false,
  message: rateLimitMessage,
});

app.use('/api/v1', globalApiLimiter);

// Health Check
app.get('/api/v1/health', async (_req, res) => {
  try {
    const dbOk = await db.checkHealth();
    res.json({
      success: true,
      service: 'CoachingOS API',
      status: dbOk ? 'healthy' : 'degraded',
      database: dbOk ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      service: 'CoachingOS API',
      status: 'unhealthy',
      database: env.isProduction ? 'unavailable' : err.message,
    });
  }
});

// Public & Webhook Routes (rate-limited, before CSRF cookie gate)
app.use('/api/v1/auth', authLimiter, authRoutes);
app.use('/api/v1/public', publicLimiter, publicAdmissionsRouter);
app.use('/api/v1/webhooks', webhookLimiter, feesWebhookRouter, webhookRouter);

// CSRF protection for authenticated cookie-based mutations
app.use('/api/v1', csrfProtect);

// Authenticated Modular Monolith APIs
app.use('/api/v1/platform', platformRouter);
app.use('/api/v1/tenants', tenantRouter);
app.use('/api/v1/users', usersRoutes);
app.use('/api/v1/roles', rolesRoutes);
app.use('/api/v1/institute', instituteRoutes);
app.use('/api/v1/admissions', admissionsRouter);
app.use('/api/v1/students', studentsRouter);
app.use('/api/v1/portal', portalRouter);
app.use('/api/v1/fees', feesRouter);
app.use('/api/v1/attendance', attendanceRoutes);
app.use('/api/v1/exams', examsRoutes);
app.use('/api/v1/communication', communicationRoutes);
app.use('/api/v1/automation', automationRouter);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/tests', testsRoutes);
app.use('/api/v1/chat', chatRoutes);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    code: 'ROUTE_NOT_FOUND',
    message: 'API endpoint not found',
  });
});

app.use(errorHandler);

module.exports = app;
