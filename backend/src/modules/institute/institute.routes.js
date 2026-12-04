const express = require('express');
const { z } = require('zod');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const asyncHandler = require('../../utils/asyncHandler');
const { optionalId } = require('../../utils/validators');
const {
  isPortalOnlyUser,
  isTeacherOnly,
  getTeacherBatchIds,
  assertTeacherBatchAccess,
  getAccessibleStudentIds,
  requireStaff,
} = require('../../utils/accessScope');
const { authenticate } = require('../../middleware/authenticate');
const { requirePermissions } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');

const router = express.Router();
router.use(authenticate, requireTenantContext);

// ==========================================
// BRANCHES & ACADEMIC SESSIONS
// ==========================================
router.get(
  '/branches',
  requireStaff,
  requirePermissions('academics.view'),
  asyncHandler(async (req, res) => {
    const rows = await db.query(
      `SELECT b.*,
        (SELECT COUNT(*) FROM batches bt WHERE bt.branch_id = b.id AND bt.tenant_id = b.tenant_id) AS batch_count,
        (SELECT COUNT(*) FROM students s WHERE s.branch_id = b.id AND s.tenant_id = b.tenant_id AND s.status = 'active') AS student_count
       FROM branches b
       WHERE b.tenant_id = ?
       ORDER BY b.is_main DESC, b.name ASC`,
      [req.tenantId]
    );
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/branches',
  requirePermissions('branches.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      name: z.string().min(2),
      code: z.string().min(2),
      address: z.string().optional(),
      city: z.string().optional(),
      phone: z.string().optional(),
      is_main: z.boolean().optional().default(false),
    });
    const body = schema.parse(req.body);
    const result = await db.query(
      `INSERT INTO branches (tenant_id, name, code, address, city, phone, is_main, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
      [req.tenantId, body.name, body.code.toUpperCase(), body.address || null, body.city || null, body.phone || null, body.is_main ? 1 : 0]
    );
    const created = await db.queryOne('SELECT * FROM branches WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: created });
  })
);

router.get(
  '/sessions',
  requireStaff,
  requirePermissions('academics.view'),
  asyncHandler(async (req, res) => {
    const rows = await db.query(
      'SELECT * FROM academic_sessions WHERE tenant_id = ? ORDER BY is_current DESC, start_date DESC',
      [req.tenantId]
    );
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/sessions',
  requirePermissions('branches.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      name: z.string().min(3),
      start_date: z.string(),
      end_date: z.string(),
      is_current: z.boolean().optional().default(false),
    });
    const body = schema.parse(req.body);
    const id = await db.withTransaction(async (tx) => {
      if (body.is_current) {
        await tx.query('UPDATE academic_sessions SET is_current = 0 WHERE tenant_id = ?', [req.tenantId]);
      }
      const r = await tx.query(
        'INSERT INTO academic_sessions (tenant_id, name, start_date, end_date, is_current, status) VALUES (?, ?, ?, ?, ?, ?)',
        [req.tenantId, body.name, body.start_date, body.end_date, body.is_current ? 1 : 0, 'active']
      );
      return r.insertId;
    });
    const created = await db.queryOne('SELECT * FROM academic_sessions WHERE id = ?', [id]);
    res.status(201).json({ success: true, data: created });
  })
);

// ==========================================
// COURSES
// ==========================================
router.get(
  '/courses',
  requireStaff,
  requirePermissions('academics.view'),
  asyncHandler(async (req, res) => {
    const rows = await db.query(
      `SELECT c.*,
        (SELECT COUNT(*) FROM batches b WHERE b.course_id = c.id AND b.tenant_id = c.tenant_id) AS batch_count,
        (SELECT COUNT(*) FROM students s WHERE s.course_id = c.id AND s.tenant_id = c.tenant_id AND s.status = 'active') AS student_count
       FROM courses c WHERE c.tenant_id = ? ORDER BY c.id DESC`,
      [req.tenantId]
    );
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/courses',
  requirePermissions('academics.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      name: z.string().min(2),
      code: z.string().min(2),
      category: z.string().optional(),
      duration_months: z.coerce.number().int().min(1).default(12),
      default_fee: z.coerce.number().min(0).default(0),
      description: z.string().optional(),
    });
    const body = schema.parse(req.body);
    const resDb = await db.query(
      `INSERT INTO courses (tenant_id, name, code, category, duration_months, default_fee, description, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
      [req.tenantId, body.name, body.code.toUpperCase(), body.category || 'General', body.duration_months, body.default_fee, body.description || null]
    );
    const created = await db.queryOne('SELECT * FROM courses WHERE id = ?', [resDb.insertId]);
    res.status(201).json({ success: true, data: created });
  })
);

// ==========================================
// BATCHES / CLASSES
// ==========================================
router.get(
  '/batches',
  requireStaff,
  requirePermissions('academics.view'),
  asyncHandler(async (req, res) => {
    let sql = `SELECT b.*, br.name AS branch_name, c.name AS course_name, u.name AS teacher_name,
        (SELECT COUNT(*) FROM students s WHERE s.batch_id = b.id AND s.tenant_id = b.tenant_id AND s.status = 'active') AS student_count
       FROM batches b
       LEFT JOIN branches br ON br.id = b.branch_id
       LEFT JOIN courses c ON c.id = b.course_id
       LEFT JOIN users u ON u.id = b.teacher_user_id
       WHERE b.tenant_id = ?`;
    const params = [req.tenantId];

    if (isTeacherOnly(req)) {
      const teacherBatches = await getTeacherBatchIds(req);
      if (teacherBatches.length === 0) return res.json({ success: true, data: [] });
      sql += ` AND b.id IN (${teacherBatches.map(() => '?').join(',')})`;
      params.push(...teacherBatches);
    }

    sql += ' ORDER BY b.id ASC';
    const rows = await db.query(sql, params);
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/batches',
  requirePermissions('academics.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      branch_id: z.coerce.number(),
      course_id: z.coerce.number(),
      session_id: optionalId(),
      name: z.string().min(2),
      code: z.string().min(2),
      subject_focus: z.string().optional(),
      teacher_user_id: optionalId(),
      timing_label: z.string().optional(),
      room_no: z.string().optional(),
      max_capacity: z.coerce.number().int().min(1).default(40),
    });
    const body = schema.parse(req.body);

    const branch = await db.queryOne('SELECT id FROM branches WHERE id = ? AND tenant_id = ?', [
      body.branch_id,
      req.tenantId,
    ]);
    if (!branch) throw new AppError('Invalid branch', 400, 'INVALID_BRANCH');
    const course = await db.queryOne('SELECT id FROM courses WHERE id = ? AND tenant_id = ?', [
      body.course_id,
      req.tenantId,
    ]);
    if (!course) throw new AppError('Invalid course', 400, 'INVALID_COURSE');
    if (body.teacher_user_id) {
      const teacher = await db.queryOne('SELECT id FROM users WHERE id = ? AND tenant_id = ?', [
        body.teacher_user_id,
        req.tenantId,
      ]);
      if (!teacher) throw new AppError('Invalid teacher for this institute', 400, 'INVALID_TEACHER');
    }

    const r = await db.query(
      `INSERT INTO batches (tenant_id, branch_id, course_id, session_id, name, code, subject_focus, teacher_user_id, timing_label, room_no, max_capacity, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [
        req.tenantId,
        body.branch_id,
        body.course_id,
        body.session_id || null,
        body.name,
        body.code.toUpperCase(),
        body.subject_focus || null,
        body.teacher_user_id || null,
        body.timing_label || null,
        body.room_no || null,
        body.max_capacity,
      ]
    );
    const created = await db.queryOne('SELECT * FROM batches WHERE id = ?', [r.insertId]);
    res.status(201).json({ success: true, data: created });
  })
);

// ==========================================
// TIMETABLE, LESSON PLANS, ASSIGNMENTS, LEAVES, LIBRARY
// ==========================================
router.get(
  '/timetable',
  requireStaff,
  requirePermissions('academics.view'),
  asyncHandler(async (req, res) => {
    const batchId = req.query.batchId ? Number(req.query.batchId) : null;
    const teacherScoped = isTeacherOnly(req);
    const teacherBatches = teacherScoped ? await getTeacherBatchIds(req) : [];
    if (batchId) {
      await assertTeacherBatchAccess(req, batchId);
    } else if (teacherScoped && teacherBatches.length === 0) {
      return res.json({ success: true, data: [] });
    }

    const batchFilter = batchId
      ? 'AND t.batch_id = ?'
      : teacherScoped
      ? `AND t.batch_id IN (${teacherBatches.map(() => '?').join(',')})`
      : '';
    const batchParams = batchId ? [batchId] : teacherScoped ? teacherBatches : [];

    const rows = await db.query(
      `SELECT t.*, b.name AS batch_name, u.name AS teacher_name
       FROM timetable_slots t
       JOIN batches b ON b.id = t.batch_id
       LEFT JOIN users u ON u.id = t.teacher_user_id
       WHERE t.tenant_id = ? ${batchFilter}
       ORDER BY FIELD(t.day_of_week, 'Mon','Tue','Wed','Thu','Fri','Sat','Sun'), t.start_time ASC`,
      [req.tenantId, ...batchParams]
    );
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/timetable',
  requirePermissions('academics.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      batch_id: z.coerce.number(),
      teacher_user_id: optionalId(),
      day_of_week: z.enum(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']),
      start_time: z.string(),
      end_time: z.string(),
      subject_name: z.string().min(2),
      room_no: z.string().optional(),
    });
    const body = schema.parse(req.body);
    const batch = await db.queryOne('SELECT id FROM batches WHERE id = ? AND tenant_id = ?', [
      body.batch_id,
      req.tenantId,
    ]);
    if (!batch) throw new AppError('Batch not found', 404, 'NOT_FOUND');
    await assertTeacherBatchAccess(req, body.batch_id);

    const r = await db.query(
      `INSERT INTO timetable_slots (tenant_id, batch_id, teacher_user_id, day_of_week, start_time, end_time, subject_name, room_no)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.tenantId, body.batch_id, body.teacher_user_id || null, body.day_of_week, body.start_time, body.end_time, body.subject_name, body.room_no || null]
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  })
);

router.get(
  '/lesson-plans',
  requireStaff,
  requirePermissions('academics.view'),
  asyncHandler(async (req, res) => {
    const teacherScoped = isTeacherOnly(req);
    const teacherBatches = teacherScoped ? await getTeacherBatchIds(req) : [];
    if (teacherScoped && teacherBatches.length === 0) return res.json({ success: true, data: [] });
    const batchFilter = teacherScoped
      ? ` AND lp.batch_id IN (${teacherBatches.map(() => '?').join(',')})`
      : '';

    const rows = await db.query(
      `SELECT lp.*, b.name AS batch_name, u.name AS teacher_name
       FROM lesson_plans lp
       JOIN batches b ON b.id = lp.batch_id
       LEFT JOIN users u ON u.id = lp.teacher_user_id
       WHERE lp.tenant_id = ?${batchFilter}
       ORDER BY lp.plan_date DESC`,
      [req.tenantId, ...teacherBatches]
    );
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/lesson-plans',
  requirePermissions('academics.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      batch_id: z.coerce.number(),
      title: z.string().min(2),
      subject: z.string().min(2),
      chapter: z.string().optional(),
      plan_date: z.string(),
      status: z.enum(['planned', 'in_progress', 'completed']).default('planned'),
      notes: z.string().optional(),
    });
    const body = schema.parse(req.body);
    const batch = await db.queryOne('SELECT id FROM batches WHERE id = ? AND tenant_id = ?', [
      body.batch_id,
      req.tenantId,
    ]);
    if (!batch) throw new AppError('Batch not found', 404, 'NOT_FOUND');
    await assertTeacherBatchAccess(req, body.batch_id);

    const r = await db.query(
      `INSERT INTO lesson_plans (tenant_id, batch_id, teacher_user_id, title, subject, chapter, plan_date, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.tenantId, body.batch_id, req.user.id, body.title, body.subject, body.chapter || null, body.plan_date, body.status, body.notes || null]
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  })
);

router.patch(
  '/lesson-plans/:id',
  requirePermissions('academics.manage'),
  asyncHandler(async (req, res) => {
    const lpId = Number(req.params.id);
    const status = z.enum(['planned', 'in_progress', 'completed']).parse(req.body?.status);
    const lp = await db.queryOne('SELECT id, batch_id FROM lesson_plans WHERE id = ? AND tenant_id = ?', [
      lpId,
      req.tenantId,
    ]);
    if (!lp) throw new AppError('Lesson plan not found', 404, 'NOT_FOUND');
    await assertTeacherBatchAccess(req, lp.batch_id);

    await db.query(
      'UPDATE lesson_plans SET status = ? WHERE id = ? AND tenant_id = ?',
      [status, lpId, req.tenantId]
    );
    res.json({ success: true, message: `Lesson plan marked ${status}` });
  })
);

router.get(
  '/assignments',
  requireStaff,
  requirePermissions('academics.view'),
  asyncHandler(async (req, res) => {
    const teacherScoped = isTeacherOnly(req);
    const teacherBatches = teacherScoped ? await getTeacherBatchIds(req) : [];
    if (teacherScoped && teacherBatches.length === 0) return res.json({ success: true, data: [] });
    const batchFilter = teacherScoped
      ? ` AND a.batch_id IN (${teacherBatches.map(() => '?').join(',')})`
      : '';

    const rows = await db.query(
      `SELECT a.*, b.name AS batch_name, u.name AS teacher_name
       FROM assignments a
       JOIN batches b ON b.id = a.batch_id
       LEFT JOIN users u ON u.id = a.teacher_user_id
       WHERE a.tenant_id = ?${batchFilter}
       ORDER BY a.due_date ASC`,
      [req.tenantId, ...teacherBatches]
    );
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/assignments',
  requirePermissions('academics.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      batch_id: z.coerce.number(),
      title: z.string().min(2),
      subject: z.string().min(2),
      description: z.string().optional(),
      due_date: z.string(),
      max_marks: z.coerce.number().default(25),
    });
    const body = schema.parse(req.body);
    const batch = await db.queryOne('SELECT id FROM batches WHERE id = ? AND tenant_id = ?', [
      body.batch_id,
      req.tenantId,
    ]);
    if (!batch) throw new AppError('Batch not found', 404, 'NOT_FOUND');
    await assertTeacherBatchAccess(req, body.batch_id);

    const r = await db.query(
      `INSERT INTO assignments (tenant_id, batch_id, teacher_user_id, title, subject, description, due_date, max_marks, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [req.tenantId, body.batch_id, req.user.id, body.title, body.subject, body.description || null, body.due_date, body.max_marks]
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  })
);

router.get(
  '/leaves',
  requireStaff,
  requirePermissions('academics.view'),
  asyncHandler(async (req, res) => {
    const rows = await db.query(
      'SELECT * FROM leave_requests WHERE tenant_id = ? ORDER BY created_at DESC',
      [req.tenantId]
    );
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/leaves',
  asyncHandler(async (req, res) => {
    const schema = z.object({
      requester_name: z.string().min(2).optional(),
      requester_type: z.enum(['student', 'staff']).default('student'),
      student_id: optionalId(),
      from_date: z.string(),
      to_date: z.string(),
      reason: z.string().min(3),
    });
    const body = schema.parse(req.body);

    let requesterType = body.requester_type;
    let studentId = body.student_id || null;

    if (isPortalOnlyUser(req)) {
      requesterType = 'student';
      const allowedIds = await getAccessibleStudentIds(req);
      if (allowedIds.length === 0) {
        throw new AppError('Forbidden: no student profile linked to this account', 403, 'FORBIDDEN');
      }
      if (studentId) {
        if (!allowedIds.includes(Number(studentId))) {
          throw new AppError('Forbidden: cannot submit leave for another student', 403, 'FORBIDDEN');
        }
      } else {
        studentId = allowedIds[0];
      }
    } else if (studentId) {
      const stu = await db.queryOne('SELECT id, batch_id FROM students WHERE id = ? AND tenant_id = ?', [
        studentId,
        req.tenantId,
      ]);
      if (!stu) throw new AppError('Student not found', 404, 'NOT_FOUND');
      await assertTeacherBatchAccess(req, stu.batch_id);
    }

    const r = await db.query(
      `INSERT INTO leave_requests (tenant_id, user_id, student_id, requester_name, requester_type, from_date, to_date, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [req.tenantId, req.user.id, studentId, body.requester_name || req.user.name, requesterType, body.from_date, body.to_date, body.reason]
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  })
);

router.patch(
  '/leaves/:id',
  requirePermissions('academics.manage'),
  asyncHandler(async (req, res) => {
    const status = z.enum(['approved', 'rejected']).parse(req.body?.status);
    await db.query(
      'UPDATE leave_requests SET status = ?, reviewed_by = ? WHERE id = ? AND tenant_id = ?',
      [status, req.user.id, Number(req.params.id), req.tenantId]
    );
    res.json({ success: true, message: `Leave ${status}` });
  })
);

router.get(
  '/library',
  requireStaff,
  requirePermissions('academics.view'),
  asyncHandler(async (req, res) => {
    const rows = await db.query(
      `SELECT l.*, c.name AS course_name
       FROM library_resources l
       LEFT JOIN courses c ON c.id = l.course_id
       WHERE l.tenant_id = ?
       ORDER BY l.created_at DESC`,
      [req.tenantId]
    );
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/library',
  requirePermissions('academics.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      course_id: optionalId(),
      title: z.string().min(2),
      author: z.string().optional(),
      resource_type: z.enum(['book', 'pdf_notes', 'video', 'test_paper']).default('book'),
      isbn_or_code: z.string().optional(),
      total_copies: z.coerce.number().int().min(1).default(1),
      file_url: z.string().optional(),
    });
    const body = schema.parse(req.body);
    const r = await db.query(
      `INSERT INTO library_resources (tenant_id, course_id, title, author, resource_type, isbn_or_code, total_copies, available_copies, file_url, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'available')`,
      [req.tenantId, body.course_id || null, body.title, body.author || null, body.resource_type, body.isbn_or_code || null, body.total_copies, body.total_copies, body.file_url || null]
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  })
);

module.exports = router;
