const AppError = require('../utils/AppError');

function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    const hasRole = req.user.roles.some((r) => allowedRoles.includes(r));
    if (!hasRole) {
      return next(new AppError('Forbidden: insufficient role privileges', 403, 'FORBIDDEN_ROLE'));
    }
    next();
  };
}

function requirePermissions(...requiredPerms) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (req.user.roles.includes('super_admin')) {
      return next();
    }
    const hasAll = requiredPerms.every((p) => req.user.permissions.includes(p));
    if (!hasAll) {
      return next(
        new AppError(`Forbidden: missing permission (${requiredPerms.join(', ')})`, 403, 'FORBIDDEN_PERMISSION')
      );
    }
    next();
  };
}

module.exports = {
  requireRoles,
  requirePermissions,
};
