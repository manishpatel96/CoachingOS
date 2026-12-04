const express = require('express');
const { z } = require('zod');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const asyncHandler = require('../../utils/asyncHandler');
const { hashPassword } = require('../../utils/password');
const { recordAuditLog } = require('../../utils/audit');
const { optionalId } = require('../../utils/validators');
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

// GET /api/v1/users/teachers (accessible by academics/attendance viewers)
router.get(
  '/teachers',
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
  password: z.string().min(6),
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

    const passHash = await hashPassword(body.password);

    const userId = await db.withTransaction(async (tx) => {
      const uRes = await tx.query(
        `INSERT INTO users (tenant_id, branch_id, name, email, phone, password_hash, designation, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
        [req.tenantId, body.branchId || null, body.name, emailLower, body.phone || null, passHash, body.designation || role.slug]
      );
      await tx.query('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [uRes.insertId, role.id]);
      return uRes.insertId;
    });

    await recordAuditLog({
      tenantId: req.tenantId,
      userId: req.user.id,
      action: 'users.created',
      entityType: 'user',
      entityId: userId,
      details: { email: emailLower, role: body.roleSlug },
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, data: { id: userId, email: emailLower, role: body.roleSlug } });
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

module.exports = router;
