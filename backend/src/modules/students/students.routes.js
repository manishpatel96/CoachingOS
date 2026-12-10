const express = require('express');
const { z } = require('zod');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const asyncHandler = require('../../utils/asyncHandler');
const { optionalId } = require('../../utils/validators');
const { isTeacherOnly, getTeacherBatchIds, assertTeacherBatchAccess } = require('../../utils/accessScope');
const { authenticate } = require('../../middleware/authenticate');
const { requirePermissions } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');

const router = express.Router();
const portalRouter = express.Router();

router.use(authenticate, requireTenantContext);

// GET /api/v1/students
router.get(
  '/',
  requirePermissions('students.view'),
  asyncHandler(async (req, res) => {
    const { batchId, search, status } = req.query;
    let sql = `
      SELECT s.*, b.name AS batch_name, c.name AS course_name, br.name AS branch_name,
             p.name AS parent_name, p.phone AS parent_phone,
             sfa.net_fee, sfa.paid_amount, sfa.status AS fee_status,
             COALESCE((
               SELECT ROUND(SUM(ar.status IN ('present','late')) * 100.0 / NULLIF(COUNT(*), 0), 1)
               FROM attendance_records ar WHERE ar.student_id = s.id AND ar.tenant_id = s.tenant_id
             ), 100) AS attendance_pct
      FROM students s
      LEFT JOIN batches b ON b.id = s.batch_id
      LEFT JOIN courses c ON c.id = s.course_id
      LEFT JOIN branches br ON br.id = s.branch_id
      LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1
      LEFT JOIN parents p ON p.id = sp.parent_id
      LEFT JOIN student_fee_accounts sfa ON sfa.student_id = s.id AND sfa.tenant_id = s.tenant_id
      WHERE s.tenant_id = ?
    `;
    const params = [req.tenantId];
    const teacherScoped = isTeacherOnly(req);
    const teacherBatchIds = teacherScoped ? await getTeacherBatchIds(req) : [];

    if (batchId) {
      if (teacherScoped && !teacherBatchIds.includes(Number(batchId))) {
        throw new AppError('Forbidden: you can only view students in your assigned batches', 403, 'FORBIDDEN_BATCH_SCOPE');
      }
      sql += ' AND s.batch_id = ?';
      params.push(Number(batchId));
    } else if (teacherScoped) {
      if (teacherBatchIds.length === 0) {
        return res.json({ success: true, data: [] });
      }
      sql += ` AND s.batch_id IN (${teacherBatchIds.map(() => '?').join(',')})`;
      params.push(...teacherBatchIds);
    }
    if (status) {
      sql += ' AND s.status = ?';
      params.push(status);
    }
    if (search) {
      sql += ' AND (s.name LIKE ? OR s.enrollment_id LIKE ? OR s.phone LIKE ?)';
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    sql += ' ORDER BY s.created_at DESC';
    const rows = await db.query(sql, params);
    res.json({ success: true, data: rows });
  })
);

// GET /api/v1/students/:id (Full Profile: Student, Parents, Fee Account, Attendance, Results, History)
router.get(
  '/:id',
  requirePermissions('students.view'),
  asyncHandler(async (req, res) => {
    const studentId = Number(req.params.id);
    const student = await db.queryOne(
      `SELECT s.*, b.name AS batch_name, b.timing_label, c.name AS course_name, br.name AS branch_name
       FROM students s
       LEFT JOIN batches b ON b.id = s.batch_id
       LEFT JOIN courses c ON c.id = s.course_id
       LEFT JOIN branches br ON br.id = s.branch_id
       WHERE s.id = ? AND s.tenant_id = ?`,
      [studentId, req.tenantId]
    );
    if (!student) throw new AppError('Student not found', 404, 'NOT_FOUND');
    await assertTeacherBatchAccess(req, student.batch_id);

    const parents = await db.query(
      `SELECT p.*, sp.relationship, sp.is_primary
       FROM student_parents sp
       JOIN parents p ON p.id = sp.parent_id
       WHERE sp.student_id = ? AND p.tenant_id = ?`,
      [studentId, req.tenantId]
    );

    const feeAccount = await db.queryOne(
      'SELECT * FROM student_fee_accounts WHERE student_id = ? AND tenant_id = ?',
      [studentId, req.tenantId]
    );
    const installments = await db.query(
      'SELECT * FROM fee_installments WHERE student_id = ? AND tenant_id = ? ORDER BY installment_no ASC',
      [studentId, req.tenantId]
    );
    const payments = await db.query(
      'SELECT * FROM fee_payments WHERE student_id = ? AND tenant_id = ? ORDER BY paid_at DESC',
      [studentId, req.tenantId]
    );
    const attendanceSummary = await db.queryOne(
      `SELECT COUNT(*) AS total_days,
              SUM(status = 'present') AS present_days,
              SUM(status = 'absent') AS absent_days,
              SUM(status = 'late') AS late_days,
              SUM(status = 'leave') AS leave_days
       FROM attendance_records
       WHERE student_id = ? AND tenant_id = ?`,
      [studentId, req.tenantId]
    );
    const results = await db.query(
      `SELECT er.*, e.title AS exam_title, e.exam_date, e.exam_type
       FROM exam_results er
       JOIN exams e ON e.id = er.exam_id
       WHERE er.student_id = ? AND er.tenant_id = ?
       ORDER BY e.exam_date DESC`,
      [studentId, req.tenantId]
    );
    const history = await db.query(
      `SELECT sh.*, u.name AS actor_name
       FROM student_history sh
       LEFT JOIN users u ON u.id = sh.actor_user_id
       WHERE sh.student_id = ? AND sh.tenant_id = ?
       ORDER BY sh.created_at DESC`,
      [studentId, req.tenantId]
    );

    res.json({
      success: true,
      data: {
        student,
        parents,
        feeAccount,
        installments,
        payments,
        attendanceSummary,
        results,
        history,
      },
    });
  })
);

router.patch(
  '/:id',
  requirePermissions('students.manage'),
  asyncHandler(async (req, res) => {
    const studentId = Number(req.params.id);
    const schema = z.object({
      name: z.string().min(2).optional(),
      phone: z.string().optional(),
      email: z.string().optional(),
      batch_id: optionalId(),
      status: z.enum(['active', 'inactive', 'alumni', 'dropped']).optional(),
      address: z.string().optional(),
      school_name: z.string().optional(),
      documents_json: z.any().optional(),
    });
    const body = schema.parse(req.body);

    const existing = await db.queryOne('SELECT id, batch_id FROM students WHERE id = ? AND tenant_id = ?', [
      studentId,
      req.tenantId,
    ]);
    if (!existing) throw new AppError('Student not found', 404, 'NOT_FOUND');
    await assertTeacherBatchAccess(req, existing.batch_id);
    if (body.batch_id) {
      const targetBatch = await db.queryOne('SELECT id FROM batches WHERE id = ? AND tenant_id = ?', [
        body.batch_id,
        req.tenantId,
      ]);
      if (!targetBatch) throw new AppError('Target batch not found in your institute', 400, 'INVALID_BATCH');
    }

    await db.query(
      `UPDATE students
       SET name = COALESCE(?, name),
           phone = COALESCE(?, phone),
           email = COALESCE(?, email),
           batch_id = COALESCE(?, batch_id),
           status = COALESCE(?, status),
           address = COALESCE(?, address),
           school_name = COALESCE(?, school_name),
           documents_json = COALESCE(?, documents_json)
       WHERE id = ? AND tenant_id = ?`,
      [
        body.name ?? null,
        body.phone ?? null,
        body.email ?? null,
        body.batch_id ?? null,
        body.status ?? null,
        body.address ?? null,
        body.school_name ?? null,
        body.documents_json ? JSON.stringify(body.documents_json) : null,
        studentId,
        req.tenantId,
      ]
    );

    await db.query(
      `INSERT INTO student_history (tenant_id, student_id, event_type, title, description, actor_user_id)
       VALUES (?, ?, 'profile_update', 'Profile Updated', 'Student profile or batch details updated', ?)`,
      [req.tenantId, studentId, req.user.id]
    );

    res.json({ success: true, message: 'Student updated' });
  })
);

// ==========================================
// PARENT & STUDENT SELF-SERVICE PORTAL (/api/v1/portal)
// ==========================================
portalRouter.use(authenticate, requireTenantContext);

async function buildStudentDashboardData(tenantId, studentId) {
  const student = await db.queryOne(
    `SELECT s.*, b.name AS batch_name, b.timing_label, b.room_no,
            c.name AS course_name, br.name AS branch_name, u.name AS batch_teacher_name, u.phone AS batch_teacher_phone,
            t.name AS institute_name, t.upi_id AS institute_upi_id, t.phone AS institute_phone
     FROM students s
     JOIN tenants t ON t.id = s.tenant_id
     LEFT JOIN batches b ON b.id = s.batch_id
     LEFT JOIN users u ON u.id = b.teacher_user_id
     LEFT JOIN courses c ON c.id = s.course_id
     LEFT JOIN branches br ON br.id = s.branch_id
     WHERE s.id = ? AND s.tenant_id = ?`,
    [studentId, tenantId]
  );
  if (!student) return null;

  const feeAccount = await db.queryOne(
    'SELECT * FROM student_fee_accounts WHERE student_id = ? AND tenant_id = ?',
    [studentId, tenantId]
  );
  const installments = await db.query(
    'SELECT * FROM fee_installments WHERE student_id = ? AND tenant_id = ? ORDER BY installment_no ASC',
    [studentId, tenantId]
  );
  const payments = await db.query(
    'SELECT * FROM fee_payments WHERE student_id = ? AND tenant_id = ? ORDER BY paid_at DESC',
    [studentId, tenantId]
  );
  const attendance = await db.query(
    'SELECT attendance_date, status, remarks FROM attendance_records WHERE student_id = ? AND tenant_id = ? ORDER BY attendance_date DESC LIMIT 30',
    [studentId, tenantId]
  );
  const results = await db.query(
    `SELECT er.*, e.title AS exam_title, e.exam_date, e.exam_type
     FROM exam_results er
     JOIN exams e ON e.id = er.exam_id
     WHERE er.student_id = ? AND er.tenant_id = ? AND e.status = 'published'
     ORDER BY e.exam_date DESC`,
    [studentId, tenantId]
  );
  const lessonPlans = student.batch_id
    ? await db.query(
        'SELECT * FROM lesson_plans WHERE batch_id = ? AND tenant_id = ? ORDER BY plan_date DESC LIMIT 8',
        [student.batch_id, tenantId]
      )
    : [];
  const assignments = student.batch_id
    ? await db.query(
        'SELECT * FROM assignments WHERE batch_id = ? AND tenant_id = ? ORDER BY due_date ASC LIMIT 8',
        [student.batch_id, tenantId]
      )
    : [];
  const notices = await db.query(
    `SELECT * FROM notices
     WHERE tenant_id = ? AND (audience IN ('all', 'all_parents', 'all_students') OR batch_id = ?)
     ORDER BY created_at DESC LIMIT 10`,
    [tenantId, student.batch_id || 0]
  );
  const commLogs = await db.query(
    `SELECT cl.* FROM communication_logs cl
     JOIN student_parents sp ON sp.parent_id = cl.recipient_id
     WHERE cl.tenant_id = ? AND sp.student_id = ?
     ORDER BY cl.created_at DESC LIMIT 12`,
    [tenantId, studentId]
  );
  const onlineTests = await db.query(
    `SELECT ot.id, ot.title, ot.subject, ot.duration_minutes, ot.total_marks, ot.status, ot.batch_id,
            ta.id AS attempt_id, ta.status AS attempt_status, ta.score, ta.max_score, ta.percentage,
            ta.rank_in_test, ta.tab_switch_count, ta.copy_attempt_count, ta.submitted_at
     FROM online_tests ot
     LEFT JOIN test_attempts ta ON ta.test_id = ot.id AND ta.student_id = ?
     WHERE ot.tenant_id = ? AND ot.status IN ('live', 'completed')
       AND (ot.batch_id IS NULL OR (? IS NOT NULL AND ot.batch_id = ?))
     ORDER BY ot.created_at DESC LIMIT 20`,
    [studentId, tenantId, student.batch_id || null, student.batch_id || null]
  );
  const timetable = student.batch_id
    ? await db.query(
        `SELECT ts.*, u.name AS teacher_name
         FROM timetable_slots ts LEFT JOIN users u ON u.id = ts.teacher_user_id
         WHERE ts.batch_id = ? AND ts.tenant_id = ?
         ORDER BY FIELD(ts.day_of_week, 'Mon','Tue','Wed','Thu','Fri','Sat','Sun'), ts.start_time ASC`,
        [student.batch_id, tenantId]
      )
    : [];

  const studyMaterials = await db.query(
    `SELECT l.id, l.title, l.author, l.resource_type, l.subject_name, l.course_id, l.batch_id,
            l.file_name, l.file_size, l.mime_type, l.file_url, l.created_at,
            CASE WHEN l.file_path IS NOT NULL THEN 1 ELSE 0 END AS has_file,
            c.name AS course_name, b.name AS batch_name
     FROM library_resources l
     LEFT JOIN courses c ON c.id = l.course_id
     LEFT JOIN batches b ON b.id = l.batch_id
     WHERE l.tenant_id = ? AND l.status = 'available'
       AND (
         (l.batch_id IS NULL AND l.course_id IS NULL)
         OR (? IS NOT NULL AND l.batch_id = ?)
         OR (l.batch_id IS NULL AND ? IS NOT NULL AND l.course_id = ?)
       )
     ORDER BY l.created_at DESC LIMIT 30`,
    [tenantId, student.batch_id || null, student.batch_id || null, student.course_id || null, student.course_id || null]
  );

  const leaveRequests = await db.query(
    'SELECT * FROM leave_requests WHERE tenant_id = ? AND student_id = ? ORDER BY created_at DESC LIMIT 10',
    [tenantId, studentId]
  );

  return {
    student,
    feeAccount,
    installments,
    payments,
    attendance,
    results,
    onlineTests,
    timetable,
    studyMaterials: studyMaterials.map((m) => ({
      ...m,
      download_url: m.has_file ? `/institute/library/${m.id}/download` : m.file_url || null,
    })),
    lessonPlans,
    assignments,
    leaveRequests,
    notices,
    commLogs,
  };
}

// GET /api/v1/portal/parent
portalRouter.get(
  '/parent',
  asyncHandler(async (req, res) => {
    const canPreview = req.user.roles.some((r) =>
      ['super_admin', 'institute_owner', 'branch_admin', 'receptionist', 'teacher'].includes(r)
    );
    if (!req.user.roles.includes('parent') && !canPreview) {
      throw new AppError('Forbidden: Parent portal access required', 403, 'FORBIDDEN_ROLE');
    }

    let children = [];
    if (req.user.roles.includes('parent')) {
      children = await db.query(
        `SELECT s.id, s.name, s.enrollment_id, b.name AS batch_name
         FROM parents p
         JOIN student_parents sp ON sp.parent_id = p.id
         JOIN students s ON s.id = sp.student_id
         LEFT JOIN batches b ON b.id = s.batch_id
         WHERE p.user_id = ? AND p.tenant_id = ? AND s.tenant_id = ?`,
        [req.user.id, req.tenantId, req.tenantId]
      );
    } else if (isTeacherOnly(req)) {
      const teacherBatches = await getTeacherBatchIds(req);
      if (teacherBatches.length > 0) {
        children = await db.query(
          `SELECT s.id, s.name, s.enrollment_id, b.name AS batch_name
           FROM students s LEFT JOIN batches b ON b.id = s.batch_id
           WHERE s.tenant_id = ? AND s.batch_id IN (${teacherBatches.map(() => '?').join(',')})
           ORDER BY s.id ASC LIMIT 10`,
          [req.tenantId, ...teacherBatches]
        );
      }
    } else {
      children = await db.query(
        `SELECT s.id, s.name, s.enrollment_id, b.name AS batch_name
         FROM students s LEFT JOIN batches b ON b.id = s.batch_id
         WHERE s.tenant_id = ? ORDER BY s.id ASC LIMIT 10`,
        [req.tenantId]
      );
    }

    const requestedChildId = req.query.studentId ? Number(req.query.studentId) : null;
    if (requestedChildId) {
      const ownsChild = children.some((c) => Number(c.id) === requestedChildId);
      if (!ownsChild) {
        throw new AppError('Forbidden: you are not authorized to view this student record', 403, 'FORBIDDEN');
      }
    }

    if (children.length === 0) {
      return res.json({ success: true, data: { children: [], activeDashboard: null } });
    }

    const validChild = (requestedChildId && children.find((c) => Number(c.id) === requestedChildId)) || children[0];
    const activeDashboard = await buildStudentDashboardData(req.tenantId, validChild.id);

    res.json({
      success: true,
      data: {
        children,
        activeDashboard,
      },
    });
  })
);

// GET /api/v1/portal/student
portalRouter.get(
  '/student',
  asyncHandler(async (req, res) => {
    const canPreview = req.user.roles.some((r) =>
      ['super_admin', 'institute_owner', 'branch_admin', 'teacher'].includes(r)
    );
    if (!req.user.roles.includes('student') && !canPreview) {
      throw new AppError('Forbidden: Student portal access required', 403, 'FORBIDDEN_ROLE');
    }

    let studentRow = null;
    if (req.user.roles.includes('student')) {
      studentRow = await db.queryOne(
        'SELECT id FROM students WHERE user_id = ? AND tenant_id = ?',
        [req.user.id, req.tenantId]
      );
      if (req.query.studentId && studentRow && Number(req.query.studentId) !== Number(studentRow.id)) {
        throw new AppError('Forbidden: students can only access their own portal', 403, 'FORBIDDEN');
      }
    } else if (isTeacherOnly(req)) {
      const teacherBatches = await getTeacherBatchIds(req);
      const targetId = req.query.studentId ? Number(req.query.studentId) : null;
      if (teacherBatches.length === 0) {
        throw new AppError('No students assigned to your batches', 403, 'FORBIDDEN_BATCH_SCOPE');
      }
      if (targetId) {
        studentRow = await db.queryOne(
          `SELECT id FROM students WHERE id = ? AND tenant_id = ? AND batch_id IN (${teacherBatches.map(() => '?').join(',')})`,
          [targetId, req.tenantId, ...teacherBatches]
        );
        if (!studentRow) throw new AppError('Forbidden: student is outside your assigned batches', 403, 'FORBIDDEN_BATCH_SCOPE');
      } else {
        studentRow = await db.queryOne(
          `SELECT id FROM students WHERE tenant_id = ? AND batch_id IN (${teacherBatches.map(() => '?').join(',')}) ORDER BY id ASC LIMIT 1`,
          [req.tenantId, ...teacherBatches]
        );
      }
    } else {
      const targetId = req.query.studentId ? Number(req.query.studentId) : null;
      studentRow = targetId
        ? await db.queryOne('SELECT id FROM students WHERE id = ? AND tenant_id = ?', [targetId, req.tenantId])
        : await db.queryOne('SELECT id FROM students WHERE tenant_id = ? ORDER BY id ASC LIMIT 1', [req.tenantId]);
    }

    if (!studentRow) {
      throw new AppError('No linked student profile found', 404, 'STUDENT_PROFILE_NOT_FOUND');
    }

    const dashboard = await buildStudentDashboardData(req.tenantId, studentRow.id);
    res.json({ success: true, data: dashboard });
  })
);

module.exports = { studentsRouter: router, portalRouter };
