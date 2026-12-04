const express = require('express');
const { z } = require('zod');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const asyncHandler = require('../../utils/asyncHandler');
const { streamRankCardPdf } = require('../../utils/pdfGenerator');
const { optionalId } = require('../../utils/validators');
const { isTeacherOnly, getTeacherBatchIds, assertTeacherBatchAccess } = require('../../utils/accessScope');
const { authenticate } = require('../../middleware/authenticate');
const { requirePermissions } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');

const router = express.Router();
router.use(authenticate, requireTenantContext);

function computeGrade(pct) {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 45) return 'C';
  if (pct >= 35) return 'D';
  return 'F';
}

// GET /api/v1/exams
router.get(
  '/',
  requirePermissions('exams.view'),
  asyncHandler(async (req, res) => {
    let sql = `SELECT e.*, b.name AS batch_name, c.name AS course_name,
        (SELECT COUNT(*) FROM exam_results er WHERE er.exam_id = e.id) AS results_count
       FROM exams e
       LEFT JOIN batches b ON b.id = e.batch_id
       LEFT JOIN courses c ON c.id = e.course_id
       WHERE e.tenant_id = ?`;
    const params = [req.tenantId];

    if (isTeacherOnly(req)) {
      const teacherBatches = await getTeacherBatchIds(req);
      if (teacherBatches.length > 0) {
        sql += ` AND (e.batch_id IS NULL OR e.batch_id IN (${teacherBatches.map(() => '?').join(',')}))`;
        params.push(...teacherBatches);
      } else {
        sql += ' AND e.batch_id IS NULL';
      }
    }

    sql += ' ORDER BY e.exam_date DESC, e.id DESC';
    const exams = await db.query(sql, params);
    const subjects = await db.query('SELECT * FROM exam_subjects WHERE tenant_id = ?', [req.tenantId]);
    const subjMap = new Map();
    for (const s of subjects) {
      if (!subjMap.has(s.exam_id)) subjMap.set(s.exam_id, []);
      subjMap.get(s.exam_id).push(s);
    }

    res.json({
      success: true,
      data: exams.map((e) => ({ ...e, subjects: subjMap.get(e.id) || [] })),
    });
  })
);

// POST /api/v1/exams
router.post(
  '/',
  requirePermissions('exams.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      batch_id: optionalId(),
      course_id: optionalId(),
      title: z.string().min(2),
      exam_type: z.enum(['unit_test', 'mid_term', 'final', 'mock_test', 'weekly_test']).default('unit_test'),
      exam_date: z.string(),
      subjects: z
        .array(
          z.object({
            subject_name: z.string().min(2),
            max_marks: z.coerce.number().positive().default(100),
            passing_marks: z.coerce.number().min(0).default(35),
          })
        )
        .min(1),
    });
    const body = schema.parse(req.body);

    if (body.batch_id) {
      const b = await db.queryOne('SELECT id FROM batches WHERE id = ? AND tenant_id = ?', [
        body.batch_id,
        req.tenantId,
      ]);
      if (!b) throw new AppError('Batch not found', 404, 'NOT_FOUND');
      await assertTeacherBatchAccess(req, body.batch_id);
    }

    const examId = await db.withTransaction(async (tx) => {
      const exRes = await tx.query(
        `INSERT INTO exams (tenant_id, batch_id, course_id, title, exam_type, exam_date, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, 'scheduled', ?)`,
        [req.tenantId, body.batch_id || null, body.course_id || null, body.title, body.exam_type, body.exam_date, req.user.id]
      );
      for (const s of body.subjects) {
        await tx.query(
          `INSERT INTO exam_subjects (tenant_id, exam_id, subject_name, max_marks, passing_marks)
           VALUES (?, ?, ?, ?, ?)`,
          [req.tenantId, exRes.insertId, s.subject_name, s.max_marks, s.passing_marks]
        );
      }
      return exRes.insertId;
    });

    res.status(201).json({ success: true, data: { id: examId } });
  })
);

// GET /api/v1/exams/:id/marks
router.get(
  '/:id/marks',
  requirePermissions('exams.view'),
  asyncHandler(async (req, res) => {
    const examId = Number(req.params.id);
    const exam = await db.queryOne('SELECT * FROM exams WHERE id = ? AND tenant_id = ?', [
      examId,
      req.tenantId,
    ]);
    if (!exam) throw new AppError('Exam not found', 404, 'NOT_FOUND');
    if (exam.batch_id) await assertTeacherBatchAccess(req, exam.batch_id);

    const subjects = await db.query('SELECT * FROM exam_subjects WHERE exam_id = ? AND tenant_id = ?', [
      examId,
      req.tenantId,
    ]);
    const students = await db.query(
      `SELECT id, enrollment_id, name, batch_id FROM students
       WHERE tenant_id = ? AND status = 'active' ${exam.batch_id ? 'AND batch_id = ?' : ''}
       ORDER BY name ASC`,
      exam.batch_id ? [req.tenantId, exam.batch_id] : [req.tenantId]
    );
    const marks = await db.query('SELECT * FROM exam_marks WHERE exam_id = ? AND tenant_id = ?', [
      examId,
      req.tenantId,
    ]);

    res.json({ success: true, data: { exam, subjects, students, marks } });
  })
);

// POST /api/v1/exams/:id/marks
router.post(
  '/:id/marks',
  requirePermissions('exams.manage'),
  asyncHandler(async (req, res) => {
    const examId = Number(req.params.id);
    const schema = z.object({
      entries: z.array(
        z.object({
          student_id: z.coerce.number(),
          exam_subject_id: z.coerce.number(),
          marks_obtained: z.coerce.number().min(0),
          is_absent: z.boolean().optional().default(false),
          remarks: z.string().optional(),
        })
      ),
    });
    const body = schema.parse(req.body);

    const exam = await db.queryOne('SELECT id, batch_id FROM exams WHERE id = ? AND tenant_id = ?', [
      examId,
      req.tenantId,
    ]);
    if (!exam) throw new AppError('Exam not found', 404, 'NOT_FOUND');
    if (exam.batch_id) await assertTeacherBatchAccess(req, exam.batch_id);

    if (body.entries.length > 0) {
      const stuIds = [...new Set(body.entries.map((e) => e.student_id))];
      const stuRows = await db.query(
        `SELECT id, batch_id FROM students WHERE tenant_id = ? AND id IN (${stuIds.map(() => '?').join(',')})`,
        [req.tenantId, ...stuIds]
      );
      if (stuRows.length !== stuIds.length) {
        throw new AppError('Invalid or cross-tenant student_id in marks entries', 403, 'CROSS_TENANT_FORBIDDEN');
      }
      if (isTeacherOnly(req)) {
        for (const sRow of stuRows) {
          await assertTeacherBatchAccess(req, sRow.batch_id);
        }
      }

      const subjIds = [...new Set(body.entries.map((e) => e.exam_subject_id))];
      const subjRows = await db.query(
        `SELECT id FROM exam_subjects WHERE tenant_id = ? AND exam_id = ? AND id IN (${subjIds.map(() => '?').join(',')})`,
        [req.tenantId, examId, ...subjIds]
      );
      if (subjRows.length !== subjIds.length) {
        throw new AppError('Invalid exam_subject_id for this exam', 400, 'INVALID_SUBJECT');
      }
    }

    await db.withTransaction(async (tx) => {
      for (const e of body.entries) {
        await tx.query(
          `INSERT INTO exam_marks (tenant_id, exam_id, exam_subject_id, student_id, marks_obtained, is_absent, remarks, entered_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             marks_obtained = VALUES(marks_obtained),
             is_absent = VALUES(is_absent),
             remarks = VALUES(remarks),
             entered_by = VALUES(entered_by)`,
          [req.tenantId, examId, e.exam_subject_id, e.student_id, e.is_absent ? 0 : e.marks_obtained, e.is_absent ? 1 : 0, e.remarks || null, req.user.id]
        );
      }
      await tx.query("UPDATE exams SET status = 'marks_entry' WHERE id = ? AND status = 'scheduled'", [
        examId,
      ]);
    });

    res.json({ success: true, data: { savedCount: body.entries.length } });
  })
);

// POST /api/v1/exams/:id/publish (Calculate Totals, Grades & Exam Ranks + Notify Parents)
router.post(
  '/:id/publish',
  requirePermissions('exams.manage'),
  asyncHandler(async (req, res) => {
    const examId = Number(req.params.id);
    const exam = await db.queryOne('SELECT * FROM exams WHERE id = ? AND tenant_id = ?', [
      examId,
      req.tenantId,
    ]);
    if (!exam) throw new AppError('Exam not found', 404, 'NOT_FOUND');
    if (exam.batch_id) await assertTeacherBatchAccess(req, exam.batch_id);

    const subjects = await db.query('SELECT * FROM exam_subjects WHERE exam_id = ? AND tenant_id = ?', [
      examId,
      req.tenantId,
    ]);
    const marksRows = await db.query('SELECT * FROM exam_marks WHERE exam_id = ? AND tenant_id = ?', [
      examId,
      req.tenantId,
    ]);

    const subjMap = new Map(subjects.map((s) => [s.id, s]));
    const byStudent = new Map();

    for (const m of marksRows) {
      if (!byStudent.has(m.student_id)) {
        byStudent.set(m.student_id, { studentId: m.student_id, total: 0, maxTotal: 0, failed: false });
      }
      const entry = byStudent.get(m.student_id);
      const subj = subjMap.get(m.exam_subject_id);
      if (!subj) continue;
      entry.maxTotal += Number(subj.max_marks);
      if (m.is_absent || Number(m.marks_obtained) < Number(subj.passing_marks)) {
        entry.failed = true;
      }
      entry.total += m.is_absent ? 0 : Number(m.marks_obtained);
    }

    const calculated = Array.from(byStudent.values()).map((st) => {
      const pct = st.maxTotal > 0 ? Number(((st.total / st.maxTotal) * 100).toFixed(2)) : 0;
      return {
        ...st,
        pct,
        grade: computeGrade(pct),
        resultStatus: st.failed ? 'fail' : 'pass',
      };
    });

    calculated.sort((a, b) => b.total - a.total);

    await db.withTransaction(async (tx) => {
      let currentRank = 0;
      let prevScore = null;
      for (let i = 0; i < calculated.length; i++) {
        const item = calculated[i];
        if (prevScore === null || item.total < prevScore) {
          currentRank = i + 1;
          prevScore = item.total;
        }
        await tx.query(
          `INSERT INTO exam_results (tenant_id, exam_id, student_id, total_marks, max_total_marks, percentage, grade, rank_in_exam, result_status, published_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
           ON DUPLICATE KEY UPDATE
             total_marks = VALUES(total_marks),
             max_total_marks = VALUES(max_total_marks),
             percentage = VALUES(percentage),
             grade = VALUES(grade),
             rank_in_exam = VALUES(rank_in_exam),
             result_status = VALUES(result_status),
             published_at = NOW()`,
          [
            req.tenantId,
            examId,
            item.studentId,
            item.total,
            item.maxTotal,
            item.pct,
            item.grade,
            currentRank,
            item.resultStatus,
          ]
        );
      }

      await tx.query("UPDATE exams SET status = 'published' WHERE id = ? AND tenant_id = ?", [
        examId,
        req.tenantId,
      ]);
    });

    res.json({ success: true, data: { publishedStudents: calculated.length } });
  })
);

// GET /api/v1/exams/:id/results
router.get(
  '/:id/results',
  requirePermissions('exams.view'),
  asyncHandler(async (req, res) => {
    const examId = Number(req.params.id);
    const exam = await db.queryOne('SELECT * FROM exams WHERE id = ? AND tenant_id = ?', [
      examId,
      req.tenantId,
    ]);
    if (!exam) throw new AppError('Exam not found', 404, 'NOT_FOUND');
    if (exam.batch_id) await assertTeacherBatchAccess(req, exam.batch_id);

    const results = await db.query(
      `SELECT er.*, s.name AS student_name, s.enrollment_id, b.name AS batch_name
       FROM exam_results er
       JOIN students s ON s.id = er.student_id
       LEFT JOIN batches b ON b.id = s.batch_id
       WHERE er.exam_id = ? AND er.tenant_id = ?
       ORDER BY er.rank_in_exam ASC, er.total_marks DESC`,
      [examId, req.tenantId]
    );
    res.json({ success: true, data: { exam, results } });
  })
);

// GET /api/v1/exams/:id/students/:studentId/rank-card.pdf
router.get(
  '/:id/students/:studentId/rank-card.pdf',
  asyncHandler(async (req, res) => {
    const examId = Number(req.params.id);
    const studentId = Number(req.params.studentId);

    // Enforce authorization for staff OR student/parent owning this studentId
    const isStaff = req.user.permissions.includes('exams.view');
    let allowed = isStaff;
    if (!allowed && req.user.roles.includes('student')) {
      const s = await db.queryOne('SELECT id FROM students WHERE id = ? AND user_id = ? AND tenant_id = ?', [
        studentId,
        req.user.id,
        req.tenantId,
      ]);
      allowed = Boolean(s);
    }
    if (!allowed && req.user.roles.includes('parent')) {
      const p = await db.queryOne(
        `SELECT sp.student_id FROM parents p JOIN student_parents sp ON sp.parent_id = p.id
         WHERE p.user_id = ? AND sp.student_id = ? AND p.tenant_id = ?`,
        [req.user.id, studentId, req.tenantId]
      );
      allowed = Boolean(p);
    }
    if (!allowed) throw new AppError('Forbidden', 403, 'FORBIDDEN');

    const tenant = await db.queryOne('SELECT * FROM tenants WHERE id = ?', [req.tenantId]);
    const exam = await db.queryOne('SELECT * FROM exams WHERE id = ? AND tenant_id = ?', [
      examId,
      req.tenantId,
    ]);
    const student = await db.queryOne(
      `SELECT s.*, b.name AS batch_name FROM students s LEFT JOIN batches b ON b.id = s.batch_id
       WHERE s.id = ? AND s.tenant_id = ?`,
      [studentId, req.tenantId]
    );
    const result = await db.queryOne(
      'SELECT * FROM exam_results WHERE exam_id = ? AND student_id = ? AND tenant_id = ?',
      [examId, studentId, req.tenantId]
    );
    const marks = await db.query(
      `SELECT es.subject_name, es.max_marks, es.passing_marks, em.marks_obtained, em.is_absent
       FROM exam_subjects es
       LEFT JOIN exam_marks em ON em.exam_subject_id = es.id AND em.student_id = ?
       WHERE es.exam_id = ? AND es.tenant_id = ?`,
      [studentId, examId, req.tenantId]
    );

    if (!exam || !student) throw new AppError('Exam or student not found', 404, 'NOT_FOUND');
    if (isTeacherOnly(req) && !req.user.roles.includes('super_admin')) {
      await assertTeacherBatchAccess(req, student.batch_id);
    }
    streamRankCardPdf(res, { tenant, exam, student, result, marks });
  })
);

module.exports = router;
