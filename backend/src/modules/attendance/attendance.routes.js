const express = require('express');
const { z } = require('zod');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const asyncHandler = require('../../utils/asyncHandler');
const { isTeacherOnly, getTeacherBatchIds, assertTeacherBatchAccess } = require('../../utils/accessScope');
const { getSandboxMessageStatus } = require('../../services/messagingService');
const { authenticate } = require('../../middleware/authenticate');
const { requirePermissions } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');

const router = express.Router();
router.use(authenticate, requireTenantContext);

// GET /api/v1/attendance?batchId=1&date=2026-12-04
router.get(
  '/',
  requirePermissions('attendance.view'),
  asyncHandler(async (req, res) => {
    const batchId = Number(req.query.batchId);
    const date = req.query.date || new Date().toISOString().slice(0, 10);

    if (!batchId) {
      const teacherScoped = isTeacherOnly(req);
      const teacherBatches = teacherScoped ? await getTeacherBatchIds(req) : [];
      if (teacherScoped && teacherBatches.length === 0) {
        return res.json({ success: true, data: { date, summary: [] } });
      }
      const batchFilter = teacherScoped
        ? ` AND b.id IN (${teacherBatches.map(() => '?').join(',')})`
        : '';
      // Return overall recent attendance summary by batch
      const summary = await db.query(
        `SELECT b.id AS batch_id, b.name AS batch_name,
                COUNT(ar.id) AS total_marked,
                SUM(ar.status = 'present') AS present_count,
                SUM(ar.status = 'absent') AS absent_count,
                SUM(ar.status = 'leave') AS leave_count
         FROM batches b
         LEFT JOIN attendance_records ar ON ar.batch_id = b.id AND ar.attendance_date = ? AND ar.tenant_id = b.tenant_id
         WHERE b.tenant_id = ?${batchFilter}
         GROUP BY b.id
         ORDER BY b.id ASC`,
        [date, req.tenantId, ...teacherBatches]
      );
      return res.json({ success: true, data: { date, summary } });
    }

    const batch = await db.queryOne('SELECT id, name FROM batches WHERE id = ? AND tenant_id = ?', [
      batchId,
      req.tenantId,
    ]);
    if (!batch) throw new AppError('Batch not found', 404, 'NOT_FOUND');
    await assertTeacherBatchAccess(req, batchId);

    const roster = await db.query(
      `SELECT s.id AS student_id, s.enrollment_id, s.name AS student_name, s.phone,
              p.name AS parent_name, p.phone AS parent_phone,
              ar.id AS attendance_id, ar.status, ar.remarks, ar.parent_notified
       FROM students s
       LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1
       LEFT JOIN parents p ON p.id = sp.parent_id
       LEFT JOIN attendance_records ar ON ar.student_id = s.id AND ar.batch_id = ? AND ar.attendance_date = ? AND ar.tenant_id = s.tenant_id
       WHERE s.tenant_id = ? AND s.batch_id = ? AND s.status = 'active'
       ORDER BY s.name ASC`,
      [batchId, date, req.tenantId, batchId]
    );

    res.json({ success: true, data: { batch, date, roster } });
  })
);

// POST /api/v1/attendance/mark
router.post(
  '/mark',
  requirePermissions('attendance.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      batch_id: z.coerce.number(),
      attendance_date: z.string(),
      notify_absent_parents: z.boolean().optional().default(true),
      entries: z.array(
        z.object({
          student_id: z.coerce.number(),
          status: z.enum(['present', 'absent', 'late', 'leave']),
          remarks: z.string().optional(),
        })
      ),
    });
    const body = schema.parse(req.body);

    const batch = await db.queryOne('SELECT id, name FROM batches WHERE id = ? AND tenant_id = ?', [
      body.batch_id,
      req.tenantId,
    ]);
    if (!batch) throw new AppError('Batch not found', 404, 'NOT_FOUND');
    await assertTeacherBatchAccess(req, body.batch_id);

    if (body.entries.length > 0) {
      const stuIds = [...new Set(body.entries.map((e) => e.student_id))];
      const validRows = await db.query(
        `SELECT id FROM students WHERE tenant_id = ? AND id IN (${stuIds.map(() => '?').join(',')})`,
        [req.tenantId, ...stuIds]
      );
      if (validRows.length !== stuIds.length) {
        throw new AppError('Invalid or cross-tenant student_id in attendance entries', 403, 'CROSS_TENANT_FORBIDDEN');
      }
    }

    let absentAlertsSent = 0;

    await db.withTransaction(async (tx) => {
      for (const entry of body.entries) {
        const shouldNotify = entry.status === 'absent' && body.notify_absent_parents ? 1 : 0;
        await tx.query(
          `INSERT INTO attendance_records (tenant_id, batch_id, student_id, attendance_date, status, remarks, marked_by, parent_notified)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             status = VALUES(status),
             remarks = VALUES(remarks),
             marked_by = VALUES(marked_by),
             parent_notified = GREATEST(parent_notified, VALUES(parent_notified))`,
          [
            req.tenantId,
            body.batch_id,
            entry.student_id,
            body.attendance_date,
            entry.status,
            entry.remarks || null,
            req.user.id,
            shouldNotify,
          ]
        );

        if (shouldNotify) {
          const studentInfo = await tx.queryOne(
            `SELECT s.name AS student_name, p.id AS parent_id, p.name AS parent_name, p.phone AS parent_phone, p.user_id AS parent_user_id
             FROM students s
             LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1
             LEFT JOIN parents p ON p.id = sp.parent_id
             WHERE s.id = ? AND s.tenant_id = ?`,
            [entry.student_id, req.tenantId]
          );

          if (studentInfo) {
            const msg = `Absent Alert: ${studentInfo.student_name} was marked ABSENT on ${body.attendance_date} in ${batch.name}.`;
            await tx.query(
              `INSERT INTO communication_logs (tenant_id, recipient_type, recipient_id, recipient_name, recipient_phone, channel, direction, subject, message, status, created_by)
               VALUES (?, 'parent', ?, ?, ?, 'whatsapp', 'outbound', 'Automated Absent Alert', ?, ?, ?)`,
              [
                req.tenantId,
                studentInfo.parent_id || null,
                studentInfo.parent_name || studentInfo.student_name,
                studentInfo.parent_phone || '',
                msg,
                getSandboxMessageStatus(),
                req.user.id,
              ]
            );
            if (studentInfo.parent_user_id) {
              await tx.query(
                `INSERT INTO notifications (tenant_id, user_id, title, body, category, link)
                 VALUES (?, ?, 'Student Absent Alert', ?, 'attendance', '/parent-portal')`,
                [req.tenantId, studentInfo.parent_user_id, msg]
              );
            }
            absentAlertsSent++;
          }
        }
      }
    });

    res.json({
      success: true,
      data: {
        markedCount: body.entries.length,
        absentAlertsSent,
      },
    });
  })
);

// GET /api/v1/attendance/monthly?batchId=1&month=2026-12
router.get(
  '/monthly',
  requirePermissions('attendance.view'),
  asyncHandler(async (req, res) => {
    const batchId = req.query.batchId ? Number(req.query.batchId) : null;
    const month = req.query.month || new Date().toISOString().slice(0, 7);
    const teacherScoped = isTeacherOnly(req);
    const teacherBatches = teacherScoped ? await getTeacherBatchIds(req) : [];

    if (batchId) {
      await assertTeacherBatchAccess(req, batchId);
    } else if (teacherScoped && teacherBatches.length === 0) {
      return res.json({ success: true, data: { month, students: [] } });
    }

    const batchFilter = batchId
      ? 'AND s.batch_id = ?'
      : teacherScoped
      ? `AND s.batch_id IN (${teacherBatches.map(() => '?').join(',')})`
      : '';
    const batchParams = batchId ? [batchId] : teacherScoped ? teacherBatches : [];

    const rows = await db.query(
      `SELECT s.id AS student_id, s.enrollment_id, s.name AS student_name, b.name AS batch_name,
              COUNT(ar.id) AS total_sessions,
              SUM(ar.status = 'present') AS present_days,
              SUM(ar.status = 'absent') AS absent_days,
              SUM(ar.status = 'late') AS late_days,
              SUM(ar.status = 'leave') AS leave_days,
              COALESCE(ROUND(SUM(ar.status IN ('present','late')) * 100.0 / NULLIF(COUNT(ar.id), 0), 1), 0) AS attendance_pct
       FROM students s
       LEFT JOIN batches b ON b.id = s.batch_id
       LEFT JOIN attendance_records ar ON ar.student_id = s.id AND ar.tenant_id = s.tenant_id AND DATE_FORMAT(ar.attendance_date, '%Y-%m') = ?
       WHERE s.tenant_id = ? ${batchFilter}
       GROUP BY s.id
       ORDER BY attendance_pct DESC, s.name ASC`,
      [month, req.tenantId, ...batchParams]
    );

    res.json({ success: true, data: { month, students: rows } });
  })
);

module.exports = router;
