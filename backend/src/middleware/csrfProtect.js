const crypto = require('crypto');
const AppError = require('../utils/AppError');
const env = require('../config/env');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function issueCsrfCookie(res) {
  const token = crypto.randomBytes(24).toString('hex');
  res.cookie('coachingos_csrf', token, {
    httpOnly: false,
    secure: env.cookie.secure,
    sameSite: env.cookie.sameSite,
    maxAge: env.jwt.refreshExpiresDays * 24 * 60 * 60 * 1000,
    path: '/',
  });
  return token;
}

/**
 * Protects cookie-authenticated mutating endpoints against CSRF.
 * Mobile/Android clients authenticating via Bearer token or explicit refreshToken body skip cookie CSRF.
 */
function csrfProtect(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  // Bearer token API clients are immune to browser cookie CSRF
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return next();
  }

  // Public auth login/register/webhook endpoints don't carry an authenticated cookie yet
  if (!req.cookies?.coachingos_access && !req.cookies?.coachingos_refresh) {
    return next();
  }

  const cookieToken = req.cookies?.coachingos_csrf;
  const headerToken = req.headers['x-csrf-token'];

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return next(new AppError('Invalid or missing CSRF token', 403, 'CSRF_INVALID'));
  }

  next();
}

module.exports = { issueCsrfCookie, csrfProtect };
