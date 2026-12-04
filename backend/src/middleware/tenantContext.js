const AppError = require('../utils/AppError');

/**
 * Enforces strict tenant isolation.
 * Tenant ID MUST always come from the authenticated user's verified session/JWT,
 * NEVER blindly from request body/query for institute users.
 */
function requireTenantContext(req, res, next) {
  if (!req.user) {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }

  // Platform Super Admin may inspect a specific tenant via header/query only when explicitly scoped
  if (req.user.roles.includes('super_admin')) {
    const inspectedTenantId = req.headers['x-tenant-id'] || req.query.inspectTenantId;
    if (inspectedTenantId) {
      req.tenantId = Number(inspectedTenantId);
      return next();
    }
    return next(
      new AppError('Super Admin must select an institute context or use /platform endpoints', 400, 'TENANT_CONTEXT_REQUIRED')
    );
  }

  if (!req.user.tenantId) {
    return next(new AppError('No coaching institute associated with this account', 403, 'NO_TENANT_CONTEXT'));
  }

  // Strip or reject forged client-supplied tenant_id mismatches
  const bodyTenantId = req.body?.tenant_id ?? req.body?.tenantId;
  if (bodyTenantId && Number(bodyTenantId) !== Number(req.user.tenantId)) {
    return next(
      new AppError('Cross-tenant access denied', 403, 'CROSS_TENANT_FORBIDDEN')
    );
  }

  req.tenantId = Number(req.user.tenantId);
  next();
}

module.exports = { requireTenantContext };
