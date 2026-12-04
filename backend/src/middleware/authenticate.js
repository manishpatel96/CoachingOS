const db = require('../config/database');
const AppError = require('../utils/AppError');
const { verifyAccessToken } = require('../utils/jwt');

async function loadUserAuthContext(userId) {
  const user = await db.queryOne(
    `SELECT u.id, u.tenant_id, u.branch_id, u.name, u.email, u.phone, u.avatar_url, u.designation, u.status,
            t.name AS tenant_name, t.slug AS tenant_slug, t.status AS tenant_status, t.plan AS tenant_plan,
            t.upi_id AS tenant_upi_id, t.instagram_handle AS tenant_instagram,
            t.logo_url AS tenant_logo_url, t.primary_color AS tenant_primary_color,
            t.secondary_color AS tenant_secondary_color, t.tagline AS tenant_tagline
     FROM users u
     LEFT JOIN tenants t ON t.id = u.tenant_id
     WHERE u.id = ?`,
    [userId]
  );
  if (!user) return null;

  const roles = await db.query(
    `SELECT r.id, r.name, r.slug
     FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id
     WHERE ur.user_id = ?`,
    [userId]
  );

  const permissionsRows = await db.query(
    `SELECT DISTINCT p.slug
     FROM user_roles ur
     JOIN role_permissions rp ON rp.role_id = ur.role_id
     JOIN permissions p ON p.id = rp.permission_id
     WHERE ur.user_id = ?`,
    [userId]
  );

  return {
    id: user.id,
    tenantId: user.tenant_id,
    branchId: user.branch_id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatarUrl: user.avatar_url,
    designation: user.designation,
    status: user.status,
    tenant: user.tenant_id
      ? {
          id: user.tenant_id,
          name: user.tenant_name,
          slug: user.tenant_slug,
          status: user.tenant_status,
          plan: user.tenant_plan,
          upiId: user.tenant_upi_id,
          instagramHandle: user.tenant_instagram,
          logoUrl: user.tenant_logo_url,
          primaryColor: user.tenant_primary_color,
          secondaryColor: user.tenant_secondary_color,
          tagline: user.tenant_tagline,
        }
      : null,
    roles: roles.map((r) => r.slug),
    roleDetails: roles,
    permissions: permissionsRows.map((p) => p.slug),
  };
}

async function authenticate(req, res, next) {
  try {
    let token = null;
    let authSource = null;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
      authSource = 'bearer';
    } else if (req.cookies && req.cookies.coachingos_access) {
      token = req.cookies.coachingos_access;
      authSource = 'cookie';
    }

    if (!token) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      return next(new AppError('Invalid or expired access token', 401, 'TOKEN_EXPIRED'));
    }

    const user = await loadUserAuthContext(decoded.sub);
    if (!user || user.status !== 'active') {
      return next(new AppError('User account inactive or not found', 401, 'ACCOUNT_INACTIVE'));
    }

    if (user.tenant && user.tenant.status === 'suspended') {
      return next(
        new AppError('Institute subscription is suspended. Contact platform support.', 403, 'TENANT_SUSPENDED')
      );
    }

    req.user = user;
    req.authSource = authSource;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { authenticate, loadUserAuthContext };
