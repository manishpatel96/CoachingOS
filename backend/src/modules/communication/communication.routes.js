const express = require('express');
const { z } = require('zod');
const AppError = require('../../utils/AppError');
const db = require('../../config/database');
const asyncHandler = require('../../utils/asyncHandler');
const { optionalId } = require('../../utils/validators');
const { getSandboxMessageStatus } = require('../../services/messagingService');
const { authenticate } = require('../../middleware/authenticate');
const { requirePermissions } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');
const { isPortalOnlyUser } = require('../../utils/accessScope');

const router = express.Router();
router.use(authenticate);

// User notifications (works for all authenticated users, including Super Admin)
router.get(
  '/notifications',
  asyncHandler(async (req, res) => {
    const rows = await db.query(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
      [req.user.id]
    );
    const unreadCount = rows.filter((r) => !r.is_read).length;
    res.json({ success: true, data: { items: rows, unreadCount } });
  })
);

router.patch(
  '/notifications/read-all',
  asyncHandler(async (req, res) => {
    await db.query('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0', [
      req.user.id,
    ]);
    res.json({ success: true, message: 'All notifications marked read' });
  })
);

// Tenant-scoped routes below
router.use(requireTenantContext);

// Notices (One-Click Notice)
router.get(
  '/notices',
  asyncHandler(async (req, res) => {
    let sql = `
      SELECT n.*, b.name AS batch_name, u.name AS created_by_name
       FROM notices n
       LEFT JOIN batches b ON b.id = n.batch_id
       LEFT JOIN users u ON u.id = n.created_by
       WHERE n.tenant_id = ?
    `;
    const params = [req.tenantId];

    if (isPortalOnlyUser(req)) {
      if (req.user.roles.includes('parent')) {
        const childBatches = await db.query(
          `SELECT DISTINCT s.batch_id
           FROM parents p
           JOIN student_parents sp ON sp.parent_id = p.id
           JOIN students s ON s.id = sp.student_id
           WHERE p.user_id = ? AND p.tenant_id = ? AND s.batch_id IS NOT NULL`,
          [req.user.id, req.tenantId]
        );
        const batchIds = childBatches.map((r) => Number(r.batch_id));
        if (batchIds.length > 0) {
          sql += ` AND (n.audience IN ('all_parents', 'all') OR (n.audience = 'batch' AND n.batch_id IN (${batchIds.map(() => '?').join(',')})))`;
          params.push(...batchIds);
        } else {
          sql += " AND n.audience IN ('all_parents', 'all')";
        }
      } else if (req.user.roles.includes('student')) {
        const studentRow = await db.queryOne(
          'SELECT batch_id FROM students WHERE user_id = ? AND tenant_id = ?',
          [req.user.id, req.tenantId]
        );
        if (studentRow?.batch_id) {
          sql += " AND (n.audience IN ('all_students', 'all') OR (n.audience = 'batch' AND n.batch_id = ?))";
          params.push(studentRow.batch_id);
        } else {
          sql += " AND n.audience IN ('all_students', 'all')";
        }
      }
    }

    sql += ' ORDER BY n.created_at DESC';
    const rows = await db.query(sql, params);
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/notices',
  requirePermissions('communication.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      title: z.string().min(2),
      message: z.string().min(3),
      audience: z.enum(['all_parents', 'all_students', 'batch', 'staff', 'all']).default('all_parents'),
      batch_id: optionalId(),
      channel: z.enum(['all', 'whatsapp', 'sms', 'in_app']).default('all'),
      priority: z.enum(['normal', 'important', 'urgent']).default('normal'),
    });
    const body = schema.parse(req.body);

    const result = await db.withTransaction(async (tx) => {
      let recipients = [];

      if (body.audience === 'all_parents' || body.audience === 'all') {
        const parents = await tx.query(
          `SELECT DISTINCT p.id, p.name, p.phone, p.user_id
           FROM parents p
           JOIN student_parents sp ON sp.parent_id = p.id
           JOIN students s ON s.id = sp.student_id
           WHERE p.tenant_id = ? AND s.status = 'active' ${body.batch_id ? 'AND s.batch_id = ?' : ''}`,
          body.batch_id ? [req.tenantId, body.batch_id] : [req.tenantId]
        );
        recipients.push(...parents.map((p) => ({ type: 'parent', ...p })));
      }

      if (body.audience === 'all_students' || body.audience === 'batch' || body.audience === 'all') {
        const students = await tx.query(
          `SELECT id, name, phone, user_id
           FROM students
           WHERE tenant_id = ? AND status = 'active' ${body.batch_id ? 'AND batch_id = ?' : ''}`,
          body.batch_id ? [req.tenantId, body.batch_id] : [req.tenantId]
        );
        recipients.push(...students.map((s) => ({ type: 'student', ...s })));
      }

      if (body.audience === 'staff' || body.audience === 'all') {
        const staff = await tx.query(
          `SELECT DISTINCT u.id, u.name, u.phone, u.id AS user_id
           FROM users u
           JOIN user_roles ur ON ur.user_id = u.id
           JOIN roles r ON r.id = ur.role_id
           WHERE u.tenant_id = ? AND u.status = 'active' AND r.slug NOT IN ('student', 'parent')`,
          [req.tenantId]
        );
        recipients.push(...staff.map((u) => ({ type: 'staff', ...u })));
      }

      const noticeRes = await tx.query(
        `INSERT INTO notices (tenant_id, title, message, audience, batch_id, channel, priority, sent_count, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.tenantId,
          body.title,
          body.message,
          body.audience,
          body.batch_id || null,
          body.channel,
          body.priority,
          recipients.length,
          req.user.id,
        ]
      );

      const logChannel = body.channel === 'sms' ? 'sms' : 'whatsapp';
      const msgStatus = getSandboxMessageStatus();
      const seenUserIds = new Set();

      for (const r of recipients) {
        if (body.channel !== 'in_app') {
          await tx.query(
            `INSERT INTO communication_logs (tenant_id, recipient_type, recipient_id, recipient_name, recipient_phone, channel, direction, subject, message, status, created_by)
             VALUES (?, ?, ?, ?, ?, ?, 'outbound', ?, ?, ?, ?)`,
            [req.tenantId, r.type, r.id, r.name, r.phone || '', logChannel, body.title, body.message, msgStatus, req.user.id]
          );
        }
        if (r.user_id && !seenUserIds.has(r.user_id)) {
          seenUserIds.add(r.user_id);
          const targetLink =
            r.type === 'parent'
              ? '/parent-portal'
              : r.type === 'student'
              ? '/student-portal'
              : '/communication';
          await tx.query(
            `INSERT INTO notifications (tenant_id, user_id, title, body, category, link)
             VALUES (?, ?, ?, ?, 'notice', ?)`,
            [req.tenantId, r.user_id, body.title, body.message, targetLink]
          );
        }
      }

      return { noticeId: noticeRes.insertId, sentCount: recipients.length };
    });

    res.status(201).json({ success: true, data: result });
  })
);

router.delete(
  '/notices/:id',
  requirePermissions('communication.manage'),
  asyncHandler(async (req, res) => {
    const r = await db.query('DELETE FROM notices WHERE id = ? AND tenant_id = ?', [
      Number(req.params.id),
      req.tenantId,
    ]);
    if (!r.affectedRows) throw new AppError('Notice not found', 404, 'NOT_FOUND');
    res.json({ success: true, message: 'Notice deleted' });
  })
);

// Communication Logs (WhatsApp / SMS / Calls)
router.get(
  '/logs',
  requirePermissions('communication.view'),
  asyncHandler(async (req, res) => {
    const channel = req.query.channel;
    let sql = `
      SELECT cl.*, u.name AS actor_name
      FROM communication_logs cl
      LEFT JOIN users u ON u.id = cl.created_by
      WHERE cl.tenant_id = ?
    `;
    const params = [req.tenantId];
    if (channel && channel !== 'all') {
      sql += ' AND cl.channel = ?';
      params.push(channel);
    }
    sql += ' ORDER BY cl.created_at DESC LIMIT 100';
    const rows = await db.query(sql, params);
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/send',
  requirePermissions('communication.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      recipient_type: z.enum(['parent', 'student', 'enquiry', 'staff']).default('parent'),
      recipient_id: optionalId(),
      recipient_name: z.string().min(2),
      recipient_phone: z.string().optional(),
      channel: z.enum(['whatsapp', 'sms', 'call', 'email', 'in_app']).default('whatsapp'),
      subject: z.string().optional(),
      message: z.string().min(2),
      call_duration_sec: z.coerce.number().optional().nullable(),
      call_outcome: z.string().optional().nullable(),
    });
    const body = schema.parse(req.body);
    const status = body.channel === 'call' ? 'logged' : getSandboxMessageStatus();
    const ref = `${body.channel.toUpperCase()}-${Date.now().toString().slice(-6)}`;

    const r = await db.query(
      `INSERT INTO communication_logs (tenant_id, recipient_type, recipient_id, recipient_name, recipient_phone, channel, direction, subject, message, call_duration_sec, call_outcome, status, provider_ref, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'outbound', ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.tenantId,
        body.recipient_type,
        body.recipient_id || null,
        body.recipient_name,
        body.recipient_phone || null,
        body.channel,
        body.subject || (body.channel === 'call' ? 'Parent Phone Call' : 'Direct Message'),
        body.message,
        body.call_duration_sec || null,
        body.call_outcome || null,
        status,
        ref,
        req.user.id,
      ]
    );
    res.status(201).json({ success: true, data: { id: r.insertId, status, providerRef: ref } });
  })
);

module.exports = router;
