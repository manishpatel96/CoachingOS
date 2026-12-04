const express = require('express');
const { z } = require('zod');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate } = require('../../middleware/authenticate');
const { requirePermissions } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');

const router = express.Router();
router.use(authenticate, requireTenantContext);

// GET /api/v1/roles
router.get(
  '/',
  requirePermissions('users.manage'),
  asyncHandler(async (req, res) => {
    const roles = await db.query(
      'SELECT * FROM roles WHERE tenant_id = ? ORDER BY id ASC',
      [req.tenantId]
    );
    const permissions = await db.query(
      "SELECT * FROM permissions WHERE module != 'platform' ORDER BY module ASC, id ASC"
    );
    const rolePerms = await db.query(
      `SELECT rp.role_id, p.id AS permission_id, p.slug
       FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.id = rp.permission_id
       WHERE r.tenant_id = ?`,
      [req.tenantId]
    );

    const permMap = new Map();
    for (const rp of rolePerms) {
      if (!permMap.has(rp.role_id)) permMap.set(rp.role_id, []);
      permMap.get(rp.role_id).push(rp.slug);
    }

    res.json({
      success: true,
      data: {
        roles: roles.map((r) => ({
          ...r,
          permissions: permMap.get(r.id) || [],
        })),
        availablePermissions: permissions,
      },
    });
  })
);

// POST /api/v1/roles
router.post(
  '/',
  requirePermissions('roles.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      name: z.string().min(2),
      description: z.string().optional(),
      permissions: z.array(z.string()).default([]),
    });
    const body = schema.parse(req.body);
    const slug = body.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

    const roleId = await db.withTransaction(async (tx) => {
      const rRes = await tx.query(
        'INSERT INTO roles (tenant_id, name, slug, description, is_system) VALUES (?, ?, ?, ?, 0)',
        [req.tenantId, body.name, slug, body.description || null]
      );
      if (body.permissions.length > 0) {
        const permRows = await tx.query('SELECT id, slug FROM permissions');
        const bySlug = new Map(permRows.map((p) => [p.slug, p.id]));
        for (const pSlug of body.permissions) {
          const pId = bySlug.get(pSlug);
          if (pId) {
            await tx.query('INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [
              rRes.insertId,
              pId,
            ]);
          }
        }
      }
      return rRes.insertId;
    });

    res.status(201).json({ success: true, data: { id: roleId, name: body.name, slug } });
  })
);

// PUT /api/v1/roles/:id/permissions
router.put(
  '/:id/permissions',
  requirePermissions('roles.manage'),
  asyncHandler(async (req, res) => {
    const roleId = Number(req.params.id);
    const schema = z.object({
      permissions: z.array(z.string()),
    });
    const { permissions } = schema.parse(req.body);

    const role = await db.queryOne('SELECT id, slug FROM roles WHERE id = ? AND tenant_id = ?', [
      roleId,
      req.tenantId,
    ]);
    if (!role) throw new AppError('Role not found in your institute', 404, 'NOT_FOUND');

    const permRows = await db.query("SELECT id, slug FROM permissions WHERE module != 'platform'");
    const bySlug = new Map(permRows.map((p) => [p.slug, p.id]));

    await db.withTransaction(async (tx) => {
      await tx.query('DELETE FROM role_permissions WHERE role_id = ?', [roleId]);
      for (const pSlug of permissions) {
        const pId = bySlug.get(pSlug);
        if (pId) {
          await tx.query('INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [
            roleId,
            pId,
          ]);
        }
      }
    });

    res.json({ success: true, message: 'Role permissions updated' });
  })
);

module.exports = router;
