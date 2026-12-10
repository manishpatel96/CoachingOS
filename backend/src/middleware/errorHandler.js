const { ZodError } = require('zod');
const env = require('../config/env');
const AppError = require('../utils/AppError');

const SENSITIVE_KEY_RE = /(password|secret|token|apikey|api_key|authorization|signature)/i;

function sanitizeLogDetails(err) {
  return {
    name: err?.name,
    code: err?.code,
    statusCode: err?.statusCode,
    message: typeof err?.message === 'string'
      ? err.message.replace(/key=[^&\s]+/gi, 'key=[REDACTED]')
      : 'Error',
    ...(err?.sqlState ? { sqlState: err.sqlState, errno: err.errno } : {}),
    stack: err?.stack,
  };
}

function redactObject(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(redactObject);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = SENSITIVE_KEY_RE.test(k) ? '[REDACTED]' : redactObject(v);
  }
  return out;
}

function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    const issues = err.issues || err.errors || [];
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      errors: issues.map((e) => ({
        field: Array.isArray(e.path) ? e.path.join('.') : '',
        message: e.message,
      })),
    });
  }

  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      success: false,
      code: 'DUPLICATE_ENTRY',
      message: 'A record with this unique value already exists.',
    });
  }

  if (err.name === 'MulterError') {
    return res.status(400).json({
      success: false,
      code: err.code || 'UPLOAD_ERROR',
      message: err.code === 'LIMIT_FILE_SIZE' ? 'Uploaded file exceeds the maximum allowed size limit.' : err.message,
    });
  }

  const isOperational = err instanceof AppError;
  const statusCode = isOperational ? err.statusCode : (err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500);
  const isProd = env.isProduction;

  if (statusCode >= 500 || err.sqlMessage || err.errno) {
    console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, sanitizeLogDetails(err));
  }

  // Never leak SQL messages, stack traces, or unexpected internal errors in production (or on 500s)
  if (!isOperational && (isProd || statusCode >= 500 || err.sqlMessage || err.errno)) {
    return res.status(statusCode >= 400 ? statusCode : 500).json({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred.',
    });
  }

  const safeMessage =
    isProd && statusCode >= 500
      ? 'An unexpected server error occurred.'
      : err.message || 'An unexpected error occurred';

  res.status(statusCode).json({
    success: false,
    code: err.code || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'),
    message: safeMessage,
    ...(!isProd && err.details ? { details: redactObject(err.details) } : {}),
  });
}

module.exports = errorHandler;
