const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const asyncHandler = require('../../utils/asyncHandler');
const { hashPassword } = require('../../utils/password');
const { hashToken } = require('../../utils/jwt');
const { sendAccountInvite } = require('../../services/messagingService');
const { recordAuditLog } = require('../../utils/audit');
const { optionalId } = require('../../utils/validators');
const { requireStaff } = require('../../utils/accessScope');
const { authenticate } = require('../../middleware/authenticate');
const { requirePermissions } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');

const router = express.Router();
router.use(authenticate, requireTenantContext);

// GET /api/v1/users
router.get(
  '/',
  requirePermissions('users.manage'),
  asyncHandler(async (req, res) => {
    const roleFilter = req.query.role;
    const rows = await db.query(
      `SELECT u.id, u.tenant_id, u.branch_id, u.name, u.email, u.phone, u.designation, u.status, u.last_login_at, u.created_at,
              b.name AS branch_name,
              GROUP_CONCAT(r.slug) AS role_slugs,
              GROUP_CONCAT(r.name) AS role_names
       FROM users u
       LEFT JOIN branches b ON b.id = u.branch_id
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id
       WHERE u.tenant_id = ?
       GROUP BY u.id
       ORDER BY u.created_at DESC`,
      [req.tenantId]
    );

    const filtered = roleFilter
      ? rows.filter((u) => (u.role_slugs || '').split(',').includes(roleFilter))
      : rows;

    res.json({ success: true, data: filtered });
  })
);

// GET /api/v1/users/teachers (accessible by staff academics/attendance viewers)
router.get(
  '/teachers',
  requireStaff,
  requirePermissions('academics.view'),
  asyncHandler(async (req, res) => {
    const teachers = await db.query(
      `SELECT u.id, u.name, u.email, u.phone, u.designation, u.branch_id, b.name AS branch_name
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id
       LEFT JOIN branches b ON b.id = u.branch_id
       WHERE u.tenant_id = ? AND r.slug = 'teacher' AND u.status = 'active'
       ORDER BY u.name ASC`,
      [req.tenantId]
    );
    res.json({ success: true, data: teachers });
  })
);

const createUserSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional(),
  password: z.string().min(6).optional().or(z.literal('')),
  sendInvite: z.boolean().optional().default(true),
  branchId: optionalId(),
  designation: z.string().optional(),
  roleSlug: z.string().min(2),
});

router.post(
  '/',
  requirePermissions('users.manage'),
  asyncHandler(async (req, res) => {
    const body = createUserSchema.parse(req.body);
    const emailLower = body.email.trim().toLowerCase();

    const exists = await db.queryOne('SELECT id FROM users WHERE email = ?', [emailLower]);
    if (exists) throw new AppError('User with this email already exists', 409, 'EMAIL_EXISTS');

    const role = await db.queryOne(
      'SELECT id, slug FROM roles WHERE tenant_id = ? AND slug = ?',
      [req.tenantId, body.roleSlug]
    );
    if (!role) throw new AppError('Invalid role for this institute', 400, 'INVALID_ROLE');

    const hasExplicitPassword = Boolean(body.password && body.password.trim().length >= 6);
    const passHash = await hashPassword(
      hasExplicitPassword ? body.password : crypto.randomBytes(32).toString('hex')
    );
    const inviteTokenHash = hasExplicitPassword ? null : hashToken(crypto.randomBytes(24).toString('hex'));
    const inviteExpiresAt = hasExplicitPassword ? null : new Date(Date.now() + 48 * 60 * 60 * 1000);

    const userId = await db.withTransaction(async (tx) => {
      const uRes = await tx.query(
        `INSERT INTO users (tenant_id, branch_id, name, email, phone, password_hash, designation, status, must_set_password, invite_token_hash, invite_token_expires_at, invited_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ${hasExplicitPassword ? 'NULL' : 'NOW()'})`,
        [
          req.tenantId,
          body.branchId || null,
          body.name,
          emailLower,
          body.phone || null,
          passHash,
          body.designation || role.slug,
          hasExplicitPassword ? 0 : 1,
          inviteTokenHash,
          inviteExpiresAt,
        ]
      );
      await tx.query('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [uRes.insertId, role.id]);
      return uRes.insertId;
    });

    if (!hasExplicitPassword) {
      await sendAccountInvite({
        to: emailLower,
        name: body.name,
        roleLabel: role.slug,
        instituteName: req.user?.tenant?.name,
      });
    }

    await recordAuditLog({
      tenantId: req.tenantId,
      userId: req.user.id,
      action: 'users.created',
      entityType: 'user',
      entityId: userId,
      details: { email: emailLower, role: body.roleSlug, invited: !hasExplicitPassword },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      data: { id: userId, email: emailLower, role: body.roleSlug, invited: !hasExplicitPassword },
    });
  })
);

router.patch(
  '/:id',
  requirePermissions('users.manage'),
  asyncHandler(async (req, res) => {
    const targetId = Number(req.params.id);
    const schema = z.object({
      name: z.string().min(2).optional(),
      phone: z.string().optional(),
      designation: z.string().optional(),
      branchId: optionalId(),
      status: z.enum(['active', 'inactive', 'suspended']).optional(),
      roleSlug: z.string().optional(),
    });
    const body = schema.parse(req.body);

    const target = await db.queryOne('SELECT id FROM users WHERE id = ? AND tenant_id = ?', [
      targetId,
      req.tenantId,
    ]);
    if (!target) throw new AppError('User not found in your institute', 404, 'NOT_FOUND');

    await db.query(
      `UPDATE users
       SET name = COALESCE(?, name),
           phone = COALESCE(?, phone),
           designation = COALESCE(?, designation),
           branch_id = COALESCE(?, branch_id),
           status = COALESCE(?, status)
       WHERE id = ? AND tenant_id = ?`,
      [
        body.name ?? null,
        body.phone ?? null,
        body.designation ?? null,
        body.branchId ?? null,
        body.status ?? null,
        targetId,
        req.tenantId,
      ]
    );

    if (body.roleSlug) {
      const role = await db.queryOne('SELECT id FROM roles WHERE tenant_id = ? AND slug = ?', [
        req.tenantId,
        body.roleSlug,
      ]);
      if (!role) throw new AppError('Role not found', 400, 'INVALID_ROLE');
      await db.query('DELETE FROM user_roles WHERE user_id = ?', [targetId]);
      await db.query('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [targetId, role.id]);
    }

    res.json({ success: true, message: 'User updated' });
  })
);

router.post(
  '/:id/invite',
  requirePermissions('users.manage'),
  asyncHandler(async (req, res) => {
    const targetId = Number(req.params.id);
    const target = await db.queryOne(
      'SELECT id, name, email, designation FROM users WHERE id = ? AND tenant_id = ?',
      [targetId, req.tenantId]
    );
    if (!target) throw new AppError('User not found in your institute', 404, 'NOT_FOUND');

    const rawInviteToken = crypto.randomBytes(24).toString('hex');
    const inviteTokenHash = hashToken(rawInviteToken);
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

    await db.query(
      `UPDATE users
       SET must_set_password = 1, invite_token_hash = ?, invite_token_expires_at = ?, invited_at = NOW()
       WHERE id = ? AND tenant_id = ?`,
      [inviteTokenHash, expiresAt, targetId, req.tenantId]
    );

    await sendAccountInvite({
      to: target.email,
      name: target.name,
      roleLabel: target.designation || 'Member',
      instituteName: req.user?.tenant?.name,
    });

    res.json({ success: true, message: `Invitation issued for ${target.email}` });
  })
);

module.exports = router;
