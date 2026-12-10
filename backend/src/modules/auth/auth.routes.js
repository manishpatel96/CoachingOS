const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const db = require('../../config/database');
const env = require('../../config/env');
const AppError = require('../../utils/AppError');
const asyncHandler = require('../../utils/asyncHandler');
const { hashPassword, verifyPassword } = require('../../utils/password');
const { signAccessToken, generateRefreshTokenValue, hashToken } = require('../../utils/jwt');
const { recordAuditLog } = require('../../utils/audit');
const { authenticate, loadUserAuthContext } = require('../../middleware/authenticate');
const { issueCsrfCookie, csrfProtect } = require('../../middleware/csrfProtect');
const { sendPasswordResetEmail } = require('../../services/messagingService');
const { provisionTenantRoles } = require('../roles/rbacBootstrap');

const router = express.Router();

function setAuthCookies(res, accessToken, refreshToken) {
  res.cookie('coachingos_access', accessToken, {
    httpOnly: true,
    secure: env.cookie.secure,
    sameSite: env.cookie.sameSite,
    maxAge: 15 * 60 * 1000,
    path: '/',
  });
  res.cookie('coachingos_refresh', refreshToken, {
    httpOnly: true,
    secure: env.cookie.secure,
    sameSite: env.cookie.sameSite,
    maxAge: env.jwt.refreshExpiresDays * 24 * 60 * 60 * 1000,
    path: '/',
  });
  return issueCsrfCookie(res);
}

function clearAuthCookies(res) {
  res.clearCookie('coachingos_access', { path: '/' });
  res.clearCookie('coachingos_refresh', { path: '/' });
  res.clearCookie('coachingos_csrf', { path: '/' });
}

async function issueSessionTokens({ user, deviceType = 'web', req, res }) {
  const accessToken = signAccessToken({
    sub: user.id,
    tenantId: user.tenantId,
    roles: user.roles,
  });

  const refreshToken = generateRefreshTokenValue();
  const tokenHash = hashToken(refreshToken);
  const familyId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + env.jwt.refreshExpiresDays * 24 * 60 * 60 * 1000);

  await db.query(
    `INSERT INTO refresh_tokens (user_id, tenant_id, token_hash, family_id, device_type, user_agent, ip_address, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      user.id,
      user.tenantId,
      tokenHash,
      familyId,
      deviceType,
      (req.headers['user-agent'] || '').slice(0, 250),
      req.ip || null,
      expiresAt,
    ]
  );

  let csrfToken = null;
  if (deviceType === 'web') {
    csrfToken = setAuthCookies(res, accessToken, refreshToken);
  }

  return { accessToken, refreshToken, csrfToken };
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  deviceType: z.enum(['web', 'android', 'api']).optional().default('web'),
});

// POST /api/v1/auth/login
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const body = loginSchema.parse(req.body);
    const userRow = await db.queryOne(
      'SELECT id, password_hash, status, tenant_id, must_set_password FROM users WHERE email = ?',
      [body.email.trim().toLowerCase()]
    );

    if (!userRow) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    if (userRow.must_set_password) {
      throw new AppError(
        'Please set your password using your invitation link before signing in.',
        403,
        'PASSWORD_SETUP_REQUIRED'
      );
    }

    const ok = await verifyPassword(body.password, userRow.password_hash);
    if (!ok) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    if (userRow.status !== 'active') {
      throw new AppError('Your account is currently inactive or suspended', 403, 'ACCOUNT_INACTIVE');
    }

    const authUser = await loadUserAuthContext(userRow.id);
    if (authUser.tenant && authUser.tenant.status === 'suspended') {
      throw new AppError('Your coaching institute account is suspended', 403, 'TENANT_SUSPENDED');
    }

    await db.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [authUser.id]);

    const tokens = await issueSessionTokens({
      user: authUser,
      deviceType: body.deviceType,
      req,
      res,
    });

    await recordAuditLog({
      tenantId: authUser.tenantId,
      userId: authUser.id,
      action: 'auth.login',
      entityType: 'user',
      entityId: authUser.id,
      details: { deviceType: body.deviceType },
      ipAddress: req.ip,
    });

    const responseData =
      body.deviceType === 'web'
        ? { user: authUser, csrfToken: tokens.csrfToken }
        : {
            user: authUser,
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            csrfToken: tokens.csrfToken,
          };

    res.json({
      success: true,
      data: responseData,
    });
  })
);

// POST /api/v1/auth/refresh (with concurrency grace window + reuse revocation)
router.post(
  '/refresh',
  csrfProtect,
  asyncHandler(async (req, res) => {
    const rawRefresh = req.cookies?.coachingos_refresh || req.body?.refreshToken;
    const deviceType = req.body?.deviceType || (req.cookies?.coachingos_refresh ? 'web' : 'android');

    if (!rawRefresh) {
      throw new AppError('Refresh token missing', 401, 'REFRESH_MISSING');
    }

    const tokenHash = hashToken(rawRefresh);
    const record = await db.queryOne('SELECT * FROM refresh_tokens WHERE token_hash = ?', [tokenHash]);

    if (!record) {
      throw new AppError('Invalid refresh session', 401, 'REFRESH_INVALID');
    }

    if (new Date(record.expires_at) < new Date()) {
      throw new AppError('Refresh session expired. Please login again.', 401, 'REFRESH_EXPIRED');
    }

    // Check if already rotated
    if (record.revoked_at) {
      // Concurrency grace window: if replaced recently within 10s, issue a fresh token without killing family
      if (record.grace_until && new Date(record.grace_until) > new Date()) {
        const authUser = await loadUserAuthContext(record.user_id);
        const accessToken = signAccessToken({
          sub: authUser.id,
          tenantId: authUser.tenantId,
          roles: authUser.roles,
        });
        if (deviceType === 'web') {
          res.cookie('coachingos_access', accessToken, {
            httpOnly: true,
            secure: env.cookie.secure,
            sameSite: env.cookie.sameSite,
            maxAge: 15 * 60 * 1000,
            path: '/',
          });
        }
        return res.json({
          success: true,
          data: deviceType === 'web' ? { user: authUser } : { accessToken, user: authUser },
        });
      }

      // Replay attack detected outside grace window -> revoke entire family
      await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE family_id = ? AND revoked_at IS NULL', [
        record.family_id,
      ]);
      clearAuthCookies(res);
      throw new AppError('Refresh token reuse detected. Session revoked.', 401, 'REFRESH_REUSE_DETECTED');
    }

    const authUser = await loadUserAuthContext(record.user_id);
    if (!authUser || authUser.status !== 'active') {
      throw new AppError('Account inactive', 401, 'ACCOUNT_INACTIVE');
    }
    if (authUser.tenant && authUser.tenant.status === 'suspended') {
      await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE family_id = ? AND revoked_at IS NULL', [
        record.family_id,
      ]);
      clearAuthCookies(res);
      throw new AppError('Your coaching institute account is suspended', 403, 'TENANT_SUSPENDED');
    }

    const newRefresh = generateRefreshTokenValue();
    const newHash = hashToken(newRefresh);
    const newExpiresAt = new Date(Date.now() + env.jwt.refreshExpiresDays * 24 * 60 * 60 * 1000);
    const graceUntil = new Date(Date.now() + 10 * 1000); // 10-second parallel request grace window

    await db.withTransaction(async (tx) => {
      await tx.query(
        'UPDATE refresh_tokens SET revoked_at = NOW(), replaced_by_hash = ?, grace_until = ? WHERE id = ?',
        [newHash, graceUntil, record.id]
      );
      await tx.query(
        `INSERT INTO refresh_tokens (user_id, tenant_id, token_hash, family_id, device_type, user_agent, ip_address, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          authUser.id,
          authUser.tenantId,
          newHash,
          record.family_id,
          deviceType,
          (req.headers['user-agent'] || '').slice(0, 250),
          req.ip || null,
          newExpiresAt,
        ]
      );
    });

    const accessToken = signAccessToken({
      sub: authUser.id,
      tenantId: authUser.tenantId,
      roles: authUser.roles,
    });

    let csrfToken = null;
    if (deviceType === 'web') {
      csrfToken = setAuthCookies(res, accessToken, newRefresh);
    }

    const refreshData =
      deviceType === 'web'
        ? { user: authUser, csrfToken }
        : { user: authUser, accessToken, refreshToken: newRefresh, csrfToken };

    res.json({
      success: true,
      data: refreshData,
    });
  })
);

// POST /api/v1/auth/logout
router.post(
  '/logout',
  csrfProtect,
  asyncHandler(async (req, res) => {
    const rawRefresh = req.cookies?.coachingos_refresh || req.body?.refreshToken;
    if (rawRefresh) {
      const tokenHash = hashToken(rawRefresh);
      await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = ?', [tokenHash]);
    }
    clearAuthCookies(res);
    res.json({ success: true, message: 'Logged out successfully' });
  })
);

// GET /api/v1/auth/me
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    let linkedStudents = [];
    if (req.user.roles.includes('student')) {
      linkedStudents = await db.query(
        `SELECT s.id, s.enrollment_id, s.name, b.name AS batch_name, c.name AS course_name
         FROM students s
         LEFT JOIN batches b ON b.id = s.batch_id
         LEFT JOIN courses c ON c.id = s.course_id
         WHERE s.user_id = ? AND s.tenant_id = ?`,
        [req.user.id, req.user.tenantId]
      );
    } else if (req.user.roles.includes('parent')) {
      linkedStudents = await db.query(
        `SELECT s.id, s.enrollment_id, s.name, b.name AS batch_name, c.name AS course_name
         FROM parents p
         JOIN student_parents sp ON sp.parent_id = p.id
         JOIN students s ON s.id = sp.student_id
         LEFT JOIN batches b ON b.id = s.batch_id
         LEFT JOIN courses c ON c.id = s.course_id
         WHERE p.user_id = ? AND s.tenant_id = ?`,
        [req.user.id, req.user.tenantId]
      );
    }

    res.json({
      success: true,
      data: {
        ...req.user,
        linkedStudents,
      },
    });
  })
);

// POST /api/v1/auth/register-institute (Phase 1.2 & 1.3 Onboarding)
const registerInstituteSchema = z.object({
  instituteName: z.string().min(2),
  slug: z.string().min(2).regex(/^[a-z0-9-]+$/).optional(),
  ownerName: z.string().min(2),
  ownerEmail: z.string().email(),
  ownerPhone: z.string().min(8).optional(),
  password: z.string().min(6),
  city: z.string().optional(),
  plan: z.enum(['starter', 'growth', 'enterprise']).optional().default('growth'),
});

router.post(
  '/register-institute',
  asyncHandler(async (req, res) => {
    const body = registerInstituteSchema.parse(req.body);
    const emailLower = body.ownerEmail.trim().toLowerCase();

    const existingUser = await db.queryOne('SELECT id FROM users WHERE email = ?', [emailLower]);
    if (existingUser) {
      throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
    }

    const baseSlug =
      body.slug ||
      body.instituteName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60);

    const existingSlug = await db.queryOne('SELECT id FROM tenants WHERE slug = ?', [baseSlug]);
    const finalSlug = existingSlug ? `${baseSlug}-${Math.floor(100 + Math.random() * 900)}` : baseSlug;

    const passHash = await hashPassword(body.password);

    const createdUserId = await db.withTransaction(async (tx) => {
      const tRes = await tx.query(
        `INSERT INTO tenants (name, slug, email, phone, city, plan, status, subscription_ends_at)
         VALUES (?, ?, ?, ?, ?, ?, 'trial', DATE_ADD(NOW(), INTERVAL 14 DAY))`,
        [body.instituteName, finalSlug, emailLower, body.ownerPhone || null, body.city || 'Ahmedabad', body.plan]
      );
      const tenantId = tRes.insertId;

      const bRes = await tx.query(
        `INSERT INTO branches (tenant_id, name, code, city, phone, is_main, status)
         VALUES (?, 'Main Campus', 'MAIN', ?, ?, 1, 'active')`,
        [tenantId, body.city || 'Ahmedabad', body.ownerPhone || null]
      );

      await tx.query(
        `INSERT INTO academic_sessions (tenant_id, name, start_date, end_date, is_current, status)
         VALUES (?, '2026-27', '2026-04-01', '2027-03-31', 1, 'active')`,
        [tenantId]
      );

      const roleMap = await provisionTenantRoles(tx, tenantId);

      const uRes = await tx.query(
        `INSERT INTO users (tenant_id, branch_id, name, email, phone, password_hash, designation, status)
         VALUES (?, ?, ?, ?, ?, ?, 'Institute Owner', 'active')`,
        [tenantId, bRes.insertId, body.ownerName, emailLower, body.ownerPhone || null, passHash]
      );

      await tx.query('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [
        uRes.insertId,
        roleMap.institute_owner,
      ]);

      return uRes.insertId;
    });

    const authUser = await loadUserAuthContext(createdUserId);
    const tokens = await issueSessionTokens({ user: authUser, deviceType: 'web', req, res });

    res.status(201).json({
      success: true,
      data: {
        user: authUser,
        csrfToken: tokens.csrfToken,
      },
    });
  })
);

// POST /api/v1/auth/forgot-password
router.post(
  '/forgot-password',
  asyncHandler(async (req, res) => {
    const email = z.string().email().parse(req.body?.email).trim().toLowerCase();
    const user = await db.queryOne("SELECT id, email FROM users WHERE email = ? AND status = 'active'", [email]);
    let previewResetToken = null;

    if (user) {
      previewResetToken = crypto.randomBytes(20).toString('hex');
      const resetHash = hashToken(previewResetToken);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await db.query(
        'UPDATE users SET reset_token_hash = ?, reset_token_expires_at = ? WHERE id = ?',
        [resetHash, expiresAt, user.id]
      );
      await sendPasswordResetEmail({ to: user.email });
    }

    res.json({
      success: true,
      message: 'If this email exists, password recovery instructions have been dispatched.',
      ...(env.nodeEnv === 'development' && !env.isProduction && previewResetToken
        ? { previewResetToken }
        : {}),
    });
  })
);

// POST /api/v1/auth/reset-password
router.post(
  '/reset-password',
  asyncHandler(async (req, res) => {
    const schema = z.object({
      token: z.string().min(10),
      newPassword: z.string().min(8, 'Password must be at least 8 characters'),
    });
    const { token, newPassword } = schema.parse(req.body);
    const tokenHash = hashToken(token);

    const user = await db.queryOne(
      'SELECT id FROM users WHERE reset_token_hash = ? AND reset_token_expires_at > NOW()',
      [tokenHash]
    );
    if (!user) {
      throw new AppError('Invalid or expired reset token', 400, 'INVALID_RESET_TOKEN');
    }

    const passHash = await hashPassword(newPassword);
    await db.query(
      'UPDATE users SET password_hash = ?, must_set_password = 0, reset_token_hash = NULL, reset_token_expires_at = NULL WHERE id = ?',
      [passHash, user.id]
    );
    await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL', [
      user.id,
    ]);

    res.json({ success: true, message: 'Password updated cleanly. Please sign in.' });
  })
);

// POST /api/v1/auth/accept-invite (Single-use account setup token)
router.post(
  '/accept-invite',
  asyncHandler(async (req, res) => {
    const schema = z.object({
      token: z.string().min(16),
      newPassword: z.string().min(8, 'Password must be at least 8 characters'),
    });
    const { token, newPassword } = schema.parse(req.body);
    const tokenHash = hashToken(token.trim());

    const user = await db.queryOne(
      "SELECT id, email, status FROM users WHERE invite_token_hash = ? AND invite_token_expires_at > NOW() AND status = 'active'",
      [tokenHash]
    );
    if (!user) {
      throw new AppError('Invalid, expired, or already used invitation token', 400, 'INVALID_INVITE_TOKEN');
    }

    const passHash = await hashPassword(newPassword);
    await db.withTransaction(async (tx) => {
      const upd = await tx.query(
        `UPDATE users
         SET password_hash = ?,
             must_set_password = 0,
             invite_token_hash = NULL,
             invite_token_expires_at = NULL,
             invite_accepted_at = NOW()
         WHERE id = ? AND invite_token_hash = ?`,
        [passHash, user.id, tokenHash]
      );
      if (upd.affectedRows === 0) {
        throw new AppError('Invitation token already consumed', 400, 'INVALID_INVITE_TOKEN');
      }
      await tx.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL', [
        user.id,
      ]);
    });

    await recordAuditLog({
      tenantId: null,
      userId: user.id,
      action: 'auth.invite_accepted',
      entityType: 'user',
      entityId: user.id,
      ipAddress: req.ip,
    });

    res.json({ success: true, message: 'Account activated successfully. You can now sign in.' });
  })
);

// POST /api/v1/auth/change-password (Authenticated user changes own password)
router.post(
  '/change-password',
  csrfProtect,
  authenticate,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      currentPassword: z.string().min(1, 'Current password is required'),
      newPassword: z.string().min(8, 'New password must be at least 8 characters'),
    });
    const { currentPassword, newPassword } = schema.parse(req.body);

    const row = await db.queryOne('SELECT id, password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!row) throw new AppError('User account not found', 404, 'NOT_FOUND');

    const matches = await verifyPassword(currentPassword, row.password_hash);
    if (!matches) {
      throw new AppError('Current password is incorrect', 401, 'INVALID_CURRENT_PASSWORD');
    }

    const nextHash = await hashPassword(newPassword);
    await db.query('UPDATE users SET password_hash = ?, must_set_password = 0 WHERE id = ?', [
      nextHash,
      req.user.id,
    ]);

    await recordAuditLog({
      tenantId: req.user.tenantId || null,
      userId: req.user.id,
      action: 'auth.password_changed',
      entityType: 'user',
      entityId: req.user.id,
      ipAddress: req.ip,
    });

    res.json({ success: true, message: 'Password updated successfully' });
  })
);

module.exports = router;
