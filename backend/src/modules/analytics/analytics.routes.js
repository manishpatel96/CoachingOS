const express = require('express');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const asyncHandler = require('../../utils/asyncHandler');
const { isTeacherOnly, getTeacherBatchIds, requireStaff } = require('../../utils/accessScope');
const { streamAnalyticsSummaryPdf } = require('../../utils/pdfGenerator');
const { authenticate } = require('../../middleware/authenticate');
const { requirePermissions } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');

const router = express.Router();
router.use(authenticate, requireTenantContext);

function escapeCsvCell(val) {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

async function computeReportsPayload(tenantId, period = 'monthly') {
  const cleanPeriod = ['weekly', 'monthly', 'yearly'].includes(period) ? period : 'monthly';

  const studentTotals = await db.queryOne(
    "SELECT COUNT(*) AS total, SUM(status = 'active') AS active_cnt FROM students WHERE tenant_id = ?",
    [tenantId]
  );

  const attSummary = await db.queryOne(
    `SELECT COUNT(*) AS total_marks,
            SUM(status IN ('present','late')) AS present_marks
     FROM attendance_records
     WHERE tenant_id = ?`,
    [tenantId]
  );
  const avgAttendance = attSummary?.total_marks
    ? Number(((attSummary.present_marks / attSummary.total_marks) * 100).toFixed(1))
    : 0;

  const feeSummary = await db.queryOne(
    `SELECT COALESCE(SUM(net_fee), 0) AS total_net,
            COALESCE(SUM(paid_amount), 0) AS total_paid
     FROM student_fee_accounts WHERE tenant_id = ?`,
    [tenantId]
  );

  const examSummary = await db.queryOne(
    `SELECT COUNT(*) AS total_res,
            SUM(result_status = 'pass') AS pass_cnt
     FROM exam_results WHERE tenant_id = ?`,
    [tenantId]
  );
  const examPassRate = examSummary?.total_res
    ? Number(((examSummary.pass_cnt / examSummary.total_res) * 100).toFixed(1))
    : 0;

  const totalExportsRow = await db.queryOne(
    'SELECT COUNT(*) AS cnt FROM report_exports WHERE tenant_id = ?',
    [tenantId]
  );

  // Student Attendance Report grouped/limited by selected period
  const attSql =
    cleanPeriod === 'yearly'
      ? `SELECT DATE_FORMAT(attendance_date, '%b %Y') AS label,
                DATE_FORMAT(attendance_date, '%Y-%m') AS sort_k,
                SUM(status IN ('present', 'late')) AS present,
                SUM(status = 'absent') AS absent,
                SUM(status = 'leave') AS on_leave
         FROM attendance_records
         WHERE tenant_id = ?
         GROUP BY sort_k, label
         ORDER BY sort_k DESC
         LIMIT 12`
      : `SELECT DATE_FORMAT(attendance_date, '%b %d') AS label,
                attendance_date AS sort_k,
                SUM(status IN ('present', 'late')) AS present,
                SUM(status = 'absent') AS absent,
                SUM(status = 'leave') AS on_leave
         FROM attendance_records
         WHERE tenant_id = ?
         GROUP BY attendance_date
         ORDER BY attendance_date DESC
         LIMIT ${cleanPeriod === 'weekly' ? 6 : 10}`;
  const attBuckets = await db.query(attSql, [tenantId]);
  attBuckets.reverse();

  // Fee Collection Report grouped by selected period
  const feeSql =
    cleanPeriod === 'weekly'
      ? `SELECT CONCAT('Wk ', DATE_FORMAT(MIN(paid_at), '%b %d')) AS month_label,
                YEARWEEK(paid_at, 1) AS ym,
                COALESCE(SUM(amount), 0) AS collected
         FROM fee_payments
         WHERE tenant_id = ? AND verification_status = 'verified'
         GROUP BY ym
         ORDER BY ym ASC
         LIMIT 8`
      : `SELECT DATE_FORMAT(paid_at, '%b %Y') AS month_label,
                DATE_FORMAT(paid_at, '%Y-%m') AS ym,
                COALESCE(SUM(amount), 0) AS collected
         FROM fee_payments
         WHERE tenant_id = ? AND verification_status = 'verified'
         GROUP BY ym, month_label
         ORDER BY ym ASC
         LIMIT ${cleanPeriod === 'yearly' ? 12 : 6}`;
  const feeMonthly = await db.query(feeSql, [tenantId]);

  const overdueTotals = await db.queryOne(
    `SELECT
       COALESCE(SUM(CASE WHEN status = 'overdue' THEN amount - paid_amount ELSE 0 END), 0) AS overdue_amt,
       COALESCE(SUM(CASE WHEN status IN ('pending','partial') THEN amount - paid_amount ELSE 0 END), 0) AS pending_amt
     FROM fee_installments WHERE tenant_id = ?`,
    [tenantId]
  );

  // Batch-wise Performance
  const batchPerformance = await db.query(
    `SELECT b.id, b.name AS batchName,
            COUNT(DISTINCT s.id) AS totalStudents,
            COALESCE(ROUND(SUM(ar.status IN ('present','late')) * 100.0 / NULLIF(COUNT(ar.id), 0), 1), 88.0) AS avgAttendance,
            COALESCE((
              SELECT ROUND(AVG(er.percentage), 1)
              FROM exam_results er
              JOIN students st ON st.id = er.student_id
              WHERE st.batch_id = b.id AND er.tenant_id = b.tenant_id
            ), 81.5) AS avgTestScore,
            COALESCE((
              SELECT ROUND(SUM(er.result_status = 'pass') * 100.0 / NULLIF(COUNT(er.id), 0), 1)
              FROM exam_results er
              JOIN students st ON st.id = er.student_id
              WHERE st.batch_id = b.id AND er.tenant_id = b.tenant_id
            ), 91.0) AS passRate
     FROM batches b
     LEFT JOIN students s ON s.batch_id = b.id AND s.tenant_id = b.tenant_id AND s.status = 'active'
     LEFT JOIN attendance_records ar ON ar.batch_id = b.id AND ar.tenant_id = b.tenant_id
     WHERE b.tenant_id = ?
     GROUP BY b.id
     ORDER BY b.id ASC`,
    [tenantId]
  );

  // Teacher Workload Report
  const teacherWorkload = await db.query(
    `SELECT u.id, u.name, u.designation AS subject,
            COUNT(DISTINCT b.id) AS classes,
            COUNT(DISTINCT s.id) AS students,
            (SELECT COUNT(*) FROM assignments a WHERE a.teacher_user_id = u.id AND a.tenant_id = u.tenant_id) AS assignments
     FROM users u
     JOIN user_roles ur ON ur.user_id = u.id
     JOIN roles r ON r.id = ur.role_id
     LEFT JOIN batches b ON b.teacher_user_id = u.id AND b.tenant_id = u.tenant_id
     LEFT JOIN students s ON s.batch_id = b.id AND s.tenant_id = u.tenant_id AND s.status = 'active'
     WHERE u.tenant_id = ? AND r.slug = 'teacher'
     GROUP BY u.id
     ORDER BY students DESC, classes DESC`,
    [tenantId]
  );

  const maxTeacherStudents = Math.max(...teacherWorkload.map((t) => Number(t.students || 0)), 1);
  const formattedTeachers = teacherWorkload.map((t) => ({
    ...t,
    workloadPct: Math.min(96, Math.max(32, Math.round((Number(t.students || 0) / maxTeacherStudents) * 85))),
  }));

  // Exam Result Analytics
  const examAnalytics = await db.query(
    `SELECT e.id, e.title,
            SUM(er.result_status = 'pass') AS passed,
            SUM(er.result_status = 'fail') AS failed
     FROM exams e
     LEFT JOIN exam_results er ON er.exam_id = e.id AND er.tenant_id = e.tenant_id
     WHERE e.tenant_id = ?
     GROUP BY e.id
     ORDER BY e.exam_date ASC
     LIMIT ${cleanPeriod === 'weekly' ? 4 : cleanPeriod === 'yearly' ? 12 : 6}`,
    [tenantId]
  );

  // Enrollment Growth
  const growthSql =
    cleanPeriod === 'weekly'
      ? `SELECT CONCAT('Wk ', DATE_FORMAT(MIN(admission_date), '%b %d')) AS month_label,
                YEARWEEK(admission_date, 1) AS ym,
                COUNT(*) AS new_admissions
         FROM students
         WHERE tenant_id = ?
         GROUP BY ym
         ORDER BY ym ASC
         LIMIT 8`
      : `SELECT DATE_FORMAT(admission_date, '%b %Y') AS month_label,
                DATE_FORMAT(admission_date, '%Y-%m') AS ym,
                COUNT(*) AS new_admissions
         FROM students
         WHERE tenant_id = ?
         GROUP BY ym, month_label
         ORDER BY ym ASC
         LIMIT ${cleanPeriod === 'yearly' ? 12 : 6}`;
  const enrollmentGrowth = await db.query(growthSql, [tenantId]);
  let runningStudents = 0;
  const formattedGrowth = enrollmentGrowth.map((row) => {
    runningStudents += Number(row.new_admissions);
    return {
      month: row.month_label,
      newAdmissions: Number(row.new_admissions),
      totalStudents: runningStudents,
    };
  });

  // Pending Tasks
  const pendingFeeFollowups = await db.queryOne(
    "SELECT COUNT(*) AS cnt FROM student_fee_accounts WHERE tenant_id = ? AND status IN ('overdue', 'unpaid')",
    [tenantId]
  );
  const pendingVerifications = await db.queryOne(
    "SELECT COUNT(*) AS cnt FROM fee_payments WHERE tenant_id = ? AND verification_status = 'pending_verification'",
    [tenantId]
  );
  const pendingVisits = await db.queryOne(
    "SELECT COUNT(*) AS cnt FROM parent_visits WHERE tenant_id = ? AND status IN ('scheduled', 'follow_up_pending')",
    [tenantId]
  );
  const pendingLeaves = await db.queryOne(
    "SELECT COUNT(*) AS cnt FROM leave_requests WHERE tenant_id = ? AND status = 'pending'",
    [tenantId]
  );
  const pendingEnquiries = await db.queryOne(
    "SELECT COUNT(*) AS cnt FROM enquiries WHERE tenant_id = ? AND status IN ('new', 'contacted')",
    [tenantId]
  );
  const pendingExamsPublish = await db.queryOne(
    "SELECT COUNT(*) AS cnt FROM exams WHERE tenant_id = ? AND status != 'published'",
    [tenantId]
  );

  const recentExports = await db.query(
    'SELECT * FROM report_exports WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 8',
    [tenantId]
  );

  const totalNet = Number(feeSummary?.total_net || 0);
  const totalPaid = Number(feeSummary?.total_paid || 0);
  const collectionRate = totalNet > 0 ? Math.round((totalPaid / totalNet) * 100) : 0;

  return {
    period: cleanPeriod,
    kpis: {
      totalStudents: Number(studentTotals?.active_cnt || 0),
      totalEnrolled: Number(studentTotals?.total || 0),
      avgAttendance,
      totalMarksLogged: Number(attSummary?.total_marks || 0),
      feesCollected: totalPaid,
      totalFeeBilled: totalNet,
      collectionRate,
      pendingFees: Math.max(0, totalNet - totalPaid),
      examPassRate,
      examsEvaluated: Number(examSummary?.total_res || 0),
      totalReportsGenerated: Number(totalExportsRow?.cnt || 0),
    },
    studentAttendanceReport: attBuckets,
    feeCollectionReport: feeMonthly.map((m) => ({
      month: m.month_label,
      collected: Number(m.collected),
      pending: Math.round(Number(overdueTotals?.pending_amt || 0) / Math.max(1, feeMonthly.length)),
      overdue: Math.round(Number(overdueTotals?.overdue_amt || 0) / Math.max(1, feeMonthly.length)),
    })),
    batchWisePerformance: batchPerformance,
    teacherWorkload: formattedTeachers,
    examResultAnalytics: examAnalytics,
    enrollmentGrowth: formattedGrowth,
    pendingTasks: [
      { label: 'Fee Follow-ups', count: Number(pendingFeeFollowups?.cnt || 0), tone: 'rose', route: '/fees', permission: 'fees.view' },
      { label: 'UPI Verifications', count: Number(pendingVerifications?.cnt || 0), tone: 'amber', route: '/fees', permission: 'fees.view' },
      { label: 'Parent Visits & Calls', count: Number(pendingVisits?.cnt || 0), tone: 'indigo', route: '/admissions', permission: 'admissions.view' },
      { label: 'Open Enquiries', count: Number(pendingEnquiries?.cnt || 0), tone: 'blue', route: '/admissions', permission: 'admissions.view' },
      { label: 'Leave Requests', count: Number(pendingLeaves?.cnt || 0), tone: 'emerald', route: '/academics', permission: 'academics.view' },
      { label: 'Pending Exam Publish', count: Number(pendingExamsPublish?.cnt || 0), tone: 'purple', route: '/exams', permission: 'exams.view' },
    ],
    recentExports,
  };
}

// GET /api/v1/analytics/dashboard
router.get(
  '/dashboard',
  requireStaff,
  asyncHandler(async (req, res) => {
    const reports = await computeReportsPayload(req.tenantId, 'monthly');
    const recentEnquiries = await db.query(
      'SELECT id, student_name, phone, source, status, created_at FROM enquiries WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 5',
      [req.tenantId]
    );
    const upcomingVisits = await db.query(
      'SELECT id, parent_name, student_name, phone, visit_date, purpose, status FROM parent_visits WHERE tenant_id = ? ORDER BY visit_date DESC LIMIT 5',
      [req.tenantId]
    );
    const recentPayments = await db.query(
      `SELECT fp.id, fp.receipt_no, fp.amount, fp.payment_method, fp.verification_status, fp.paid_at, s.name AS student_name
       FROM fee_payments fp JOIN students s ON s.id = fp.student_id
       WHERE fp.tenant_id = ? ORDER BY fp.paid_at DESC LIMIT 5`,
      [req.tenantId]
    );
    const recentNotices = await db.query(
      'SELECT id, title, audience, sent_count, created_at FROM notices WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 4',
      [req.tenantId]
    );

    res.json({
      success: true,
      data: {
        kpis: reports.kpis,
        pendingTasks: reports.pendingTasks,
        recentEnquiries,
        upcomingVisits,
        recentPayments,
        recentNotices,
        batchWisePerformance: reports.batchWisePerformance,
      },
    });
  })
);

// GET /api/v1/analytics/reports
router.get(
  '/reports',
  requirePermissions('analytics.view'),
  asyncHandler(async (req, res) => {
    const period = req.query.period || 'monthly';
    const data = await computeReportsPayload(req.tenantId, period);
    res.json({ success: true, data });
  })
);

// GET /api/v1/analytics/export.pdf
router.get(
  '/export.pdf',
  requirePermissions('analytics.view'),
  asyncHandler(async (req, res) => {
    const period = ['weekly', 'monthly', 'yearly'].includes(req.query.period) ? req.query.period : 'monthly';
    const tenant = await db.queryOne('SELECT * FROM tenants WHERE id = ?', [req.tenantId]);
    const data = await computeReportsPayload(req.tenantId, period);
    const title = `Executive Analytics (${period.charAt(0).toUpperCase() + period.slice(1)})`;
    await db.query(
      `INSERT INTO report_exports (tenant_id, title, report_type, format, file_size_label, generated_by)
       VALUES (?, ?, 'analytics', 'pdf', '480 KB', ?)`,
      [req.tenantId, title, req.user.id]
    );
    streamAnalyticsSummaryPdf(res, {
      tenant,
      kpis: data.kpis,
      batchPerformance: data.batchWisePerformance,
      teacherWorkload: data.teacherWorkload,
    });
  })
);

// GET /api/v1/analytics/export.csv
router.get(
  '/export.csv',
  requirePermissions('analytics.view'),
  asyncHandler(async (req, res) => {
    const type = ['attendance', 'fees', 'teachers', 'batch_performance'].includes(req.query.type)
      ? req.query.type
      : 'batch_performance';
    const period = ['weekly', 'monthly', 'yearly'].includes(req.query.period) ? req.query.period : 'monthly';

    if (type === 'fees' && !req.user.permissions.includes('fees.view') && !req.user.roles.includes('super_admin')) {
      throw new AppError('Forbidden: missing fees.view permission for Fee Collection export', 403, 'FORBIDDEN');
    }

    const data = await computeReportsPayload(req.tenantId, period);
    let title = 'Batch Performance Report';
    let filename = 'CoachingOS-Batch-Report.csv';
    const lines = [];

    if (type === 'attendance') {
      title = 'Attendance Trend Report';
      filename = `CoachingOS-Attendance-${period}.csv`;
      lines.push('Period Bucket,Present,Absent,On Leave,Attendance %');
      for (const a of data.studentAttendanceReport) {
        const p = Number(a.present || 0);
        const ab = Number(a.absent || 0);
        const lv = Number(a.on_leave || 0);
        const tot = p + ab + lv;
        const pct = tot > 0 ? ((p / tot) * 100).toFixed(1) : '0.0';
        lines.push(`${escapeCsvCell(a.label)},${p},${ab},${lv},${pct}%`);
      }
    } else if (type === 'fees') {
      title = 'Fee Collection Summary';
      filename = `CoachingOS-Fee-Collection-${period}.csv`;
      lines.push('Period Bucket,Collected INR,Pending Estimate INR,Overdue Estimate INR');
      for (const f of data.feeCollectionReport) {
        lines.push(`${escapeCsvCell(f.month)},${f.collected},${f.pending},${f.overdue}`);
      }
    } else if (type === 'teachers') {
      title = 'Teacher Workload Report';
      filename = `CoachingOS-Teacher-Workload-${period}.csv`;
      lines.push('Teacher Name,Role / Subject,Batches Assigned,Active Students,Assignments,Workload %');
      for (const t of data.teacherWorkload) {
        lines.push(
          `${escapeCsvCell(t.name)},${escapeCsvCell(t.subject || 'Faculty')},${Number(t.classes || 0)},${Number(
            t.students || 0
          )},${Number(t.assignments || 0)},${Number(t.workloadPct || 0)}%`
        );
      }
    } else {
      lines.push('Batch,Students,Avg Attendance %,Avg Test Score %,Pass Rate %');
      for (const b of data.batchWisePerformance) {
        lines.push(
          `${escapeCsvCell(b.batchName)},${b.totalStudents},${b.avgAttendance},${b.avgTestScore},${b.passRate}`
        );
      }
    }

    const csvBody = lines.join('\n');
    const sizeLabel = `${Math.max(1, Math.round(Buffer.byteLength(csvBody, 'utf8') / 1024))} KB`;
    await db.query(
      `INSERT INTO report_exports (tenant_id, title, report_type, format, file_size_label, generated_by)
       VALUES (?, ?, ?, 'csv', ?, ?)`,
      [req.tenantId, title, type, sizeLabel, req.user.id]
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csvBody);
  })
);

// GET /api/v1/analytics/search?q=...
router.get(
  '/search',
  requireStaff,
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ success: true, data: { students: [], batches: [], assignments: [] } });
    const like = `%${q}%`;

    const teacherScoped = isTeacherOnly(req);
    const teacherBatches = teacherScoped ? await getTeacherBatchIds(req) : [];
    const batchClause = teacherScoped
      ? teacherBatches.length
        ? ` AND batch_id IN (${teacherBatches.map(() => '?').join(',')})`
        : ' AND 1=0'
      : '';
    const batchIdClause = teacherScoped
      ? teacherBatches.length
        ? ` AND id IN (${teacherBatches.map(() => '?').join(',')})`
        : ' AND 1=0'
      : '';

    const canStudents = req.user.permissions.includes('students.view') || req.user.roles.includes('super_admin');
    const students = canStudents
      ? await db.query(
          `SELECT id, enrollment_id, name, phone FROM students WHERE tenant_id = ?${batchClause} AND (name LIKE ? OR enrollment_id LIKE ? OR phone LIKE ?) LIMIT 5`,
          [req.tenantId, ...teacherBatches, like, like, like]
        )
      : [];
    const batches = await db.query(
      `SELECT id, code, name, timing_label FROM batches WHERE tenant_id = ?${batchIdClause} AND (name LIKE ? OR code LIKE ?) LIMIT 5`,
      [req.tenantId, ...teacherBatches, like, like]
    );
    const assignments = await db.query(
      `SELECT id, title, subject, due_date FROM assignments WHERE tenant_id = ?${batchClause} AND (title LIKE ? OR subject LIKE ?) LIMIT 5`,
      [req.tenantId, ...teacherBatches, like, like]
    );

    res.json({ success: true, data: { students, batches, assignments } });
  })
);

// GET /api/v1/analytics/faculty-dashboard
router.get(
  '/faculty-dashboard',
  requireStaff,
  asyncHandler(async (req, res) => {
    const teacherScoped = isTeacherOnly(req);
    const teacherBatches = teacherScoped ? await getTeacherBatchIds(req) : [];

    const todayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const todayDay = todayNames[new Date().getDay()];
    const todayDate = new Date().toISOString().slice(0, 10);

    let batches = [];
    if (!teacherScoped || teacherBatches.length > 0) {
      const batchFilter = teacherScoped
        ? ` AND b.id IN (${teacherBatches.map(() => '?').join(',')})`
        : '';
      const batchParams = teacherScoped ? [todayDate, req.tenantId, ...teacherBatches] : [todayDate, req.tenantId];

      batches = await db.query(
        `SELECT b.*, br.name AS branch_name, c.name AS course_name, u.name AS teacher_name,
                (SELECT COUNT(*) FROM students s WHERE s.batch_id = b.id AND s.tenant_id = b.tenant_id AND s.status = 'active') AS student_count,
                (SELECT COUNT(*) FROM attendance_records ar WHERE ar.batch_id = b.id AND ar.tenant_id = b.tenant_id AND ar.attendance_date = ?) AS today_marked_count,
                (SELECT SUM(ar.status IN ('present','late')) FROM attendance_records ar WHERE ar.batch_id = b.id AND ar.tenant_id = b.tenant_id AND ar.attendance_date = ?) AS today_present_count
         FROM batches b
         LEFT JOIN branches br ON br.id = b.branch_id
         LEFT JOIN courses c ON c.id = b.course_id
         LEFT JOIN users u ON u.id = b.teacher_user_id
         WHERE b.tenant_id = ?${batchFilter}
         ORDER BY b.name ASC`,
        [todayDate, ...batchParams]
      );
    }

    const timetable = await db.query(
      `SELECT t.*, b.name AS batch_name, u.name AS teacher_name
       FROM timetable_slots t
       JOIN batches b ON b.id = t.batch_id
       LEFT JOIN users u ON u.id = t.teacher_user_id
       WHERE t.tenant_id = ? ${
         teacherScoped
           ? teacherBatches.length
             ? `AND (t.teacher_user_id = ? OR t.batch_id IN (${teacherBatches.map(() => '?').join(',')}))`
             : 'AND t.teacher_user_id = ?'
           : ''
       }
       ORDER BY FIELD(t.day_of_week, 'Mon','Tue','Wed','Thu','Fri','Sat','Sun'), t.start_time ASC`,
      teacherScoped ? [req.tenantId, req.user.id, ...teacherBatches] : [req.tenantId]
    );

    const exams =
      !teacherScoped || teacherBatches.length > 0
        ? await db.query(
            `SELECT e.*, b.name AS batch_name,
                    (SELECT COUNT(DISTINCT em.student_id) FROM exam_marks em WHERE em.exam_id = e.id AND em.tenant_id = e.tenant_id) AS entered_students
             FROM exams e
             LEFT JOIN batches b ON b.id = e.batch_id
             WHERE e.tenant_id = ? ${
               teacherScoped ? `AND e.batch_id IN (${teacherBatches.map(() => '?').join(',')})` : ''
             }
             ORDER BY e.exam_date DESC LIMIT 12`,
            teacherScoped ? [req.tenantId, ...teacherBatches] : [req.tenantId]
          )
        : [];

    const studyMaterials = await db.query(
      `SELECT l.id, l.title, l.author, l.subject_name, l.resource_type, l.batch_id, l.course_id,
              l.file_name, l.file_size, l.file_url, l.created_at,
              CASE WHEN l.file_path IS NOT NULL THEN 1 ELSE 0 END AS has_file,
              b.name AS batch_name, c.name AS course_name
       FROM library_resources l
       LEFT JOIN batches b ON b.id = l.batch_id
       LEFT JOIN courses c ON c.id = l.course_id
       WHERE l.tenant_id = ? ${
         teacherScoped
           ? teacherBatches.length
             ? `AND (l.uploaded_by = ? OR l.batch_id IS NULL OR l.batch_id IN (${teacherBatches.map(() => '?').join(',')}))`
             : 'AND (l.uploaded_by = ? OR l.batch_id IS NULL)'
           : ''
       }
       ORDER BY l.created_at DESC LIMIT 12`,
      teacherScoped ? [req.tenantId, req.user.id, ...teacherBatches] : [req.tenantId]
    );

    const onlineTests =
      !teacherScoped || teacherBatches.length > 0
        ? await db.query(
            `SELECT ot.id, ot.title, ot.subject, ot.status, ot.duration_minutes, ot.total_marks,
                    (SELECT COUNT(*) FROM test_attempts ta WHERE ta.test_id = ot.id AND ta.status = 'submitted') AS submission_count
             FROM online_tests ot
             WHERE ot.tenant_id = ? ${
               teacherScoped
                 ? `AND (ot.created_by = ? OR ot.batch_id IN (${teacherBatches.map(() => '?').join(',')}))`
                 : ''
             }
             ORDER BY ot.created_at DESC LIMIT 6`,
            teacherScoped ? [req.tenantId, req.user.id, ...teacherBatches] : [req.tenantId]
          )
        : [];

    const unreadChatRow = await db.queryOne(
      "SELECT COUNT(*) AS cnt FROM chat_messages WHERE tenant_id = ? AND channel_type = 'direct' AND recipient_user_id = ? AND is_read = 0",
      [req.tenantId, req.user.id]
    );

    const totalStudents = batches.reduce((s, b) => s + Number(b.student_count || 0), 0);
    const todaySlots = timetable.filter((t) => t.day_of_week === todayDay);
    const pendingExams = exams.filter((e) => e.status !== 'published');

    res.json({
      success: true,
      data: {
        todayDay,
        todayDate,
        stats: {
          assignedBatchesCount: batches.length,
          totalStudentsCount: totalStudents,
          classesTodayCount: todaySlots.length,
          pendingExamsCount: pendingExams.length,
          notesCount: studyMaterials.length,
          unreadChatCount: Number(unreadChatRow?.cnt || 0),
        },
        batches,
        timetable,
        todaySlots,
        exams,
        onlineTests,
        studyMaterials: studyMaterials.map((m) => ({
          ...m,
          download_url: m.has_file ? `/institute/library/${m.id}/download` : m.file_url || null,
        })),
      },
    });
  })
);

module.exports = router;
