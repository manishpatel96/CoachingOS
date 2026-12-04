const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const db = require('./config/database');
const { csrfProtect } = require('./middleware/csrfProtect');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./modules/auth/auth.routes');
const { platformRouter, tenantRouter } = require('./modules/tenants/tenants.routes');
const usersRoutes = require('./modules/users/users.routes');
const rolesRoutes = require('./modules/roles/roles.routes');
const instituteRoutes = require('./modules/institute/institute.routes');
const { admissionsRouter, publicAdmissionsRouter } = require('./modules/admissions/admissions.routes');
const { studentsRouter, portalRouter } = require('./modules/students/students.routes');
const feesRoutes = require('./modules/fees/fees.routes');
const attendanceRoutes = require('./modules/attendance/attendance.routes');
const examsRoutes = require('./modules/exams/exams.routes');
const communicationRoutes = require('./modules/communication/communication.routes');
const { automationRouter, webhookRouter } = require('./modules/automation/automation.routes');
const analyticsRoutes = require('./modules/analytics/analytics.routes');
const testsRoutes = require('./modules/tests/tests.routes');

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: [env.frontendUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
if (env.nodeEnv !== 'test') {
  app.use(morgan('dev'));
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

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
      database: err.message,
    });
  }
});

// Public Routes (before CSRF cookie gate)
app.use('/api/v1/auth', authLimiter, authRoutes);
app.use('/api/v1/public', publicAdmissionsRouter);
app.use('/api/v1/webhooks', webhookRouter);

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
app.use('/api/v1/fees', feesRoutes);
app.use('/api/v1/attendance', attendanceRoutes);
app.use('/api/v1/exams', examsRoutes);
app.use('/api/v1/communication', communicationRoutes);
app.use('/api/v1/automation', automationRouter);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/tests', testsRoutes);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    code: 'ROUTE_NOT_FOUND',
    message: 'API endpoint not found',
  });
});

app.use(errorHandler);

module.exports = app;
