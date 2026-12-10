const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const asyncHandler = require('../../utils/asyncHandler');
const { hashPassword } = require('../../utils/password');
const { hashToken } = require('../../utils/jwt');
const { parseTenantSettings } = require('../../utils/crypto');
const { sendAccountInvite, getSandboxMessageStatus } = require('../../services/messagingService');
const { recordAuditLog } = require('../../utils/audit');
const { optionalId } = require('../../utils/validators');
const { authenticate } = require('../../middleware/authenticate');
const { requirePermissions } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');

const router = express.Router();
const publicAdmissionsRouter = express.Router();

async function provisionInvitedUser(tx, { tenantId, branchId, name, email, phone, designation, roleSlug }) {
  const emailLower = email.trim().toLowerCase();
  const existingU = await tx.queryOne('SELECT id FROM users WHERE email = ?', [emailLower]);
  if (existingU) {
    return { userId: existingU.id, invited: false, email: emailLower };
  }

  const role = await tx.queryOne('SELECT id FROM roles WHERE tenant_id = ? AND slug = ?', [
    tenantId,
    roleSlug,
  ]);
  if (!role) return { userId: null, invited: false, email: emailLower };

  // Never assign a static default password: set unguessable random hash + 48h hashed invite token
  const randomPasswordHash = await hashPassword(crypto.randomBytes(32).toString('hex'));
  const rawInviteToken = crypto.randomBytes(24).toString('hex');
  const inviteTokenHash = hashToken(rawInviteToken);
  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

  const uRes = await tx.query(
    `INSERT INTO users (tenant_id, branch_id, name, email, phone, password_hash, designation, status, must_set_password, invite_token_hash, invite_token_expires_at, invited_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 1, ?, ?, NOW())`,
    [tenantId, branchId, name, emailLower, phone || null, randomPasswordHash, designation, inviteTokenHash, expiresAt]
  );

  await tx.query('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [
    uRes.insertId,
    role.id,
  ]);

  return { userId: uRes.insertId, invited: true, email: emailLower };
}

// Helper to admit a student + create parent + portal logins + fee account + installments
async function performAdmission({
  tenantId,
  branchId,
  courseId,
  batchId,
  feePlanId,
  discountAmount = 0,
  studentName,
  studentEmail,
  studentPhone,
  dob,
  gender,
  address,
  schoolName,
  parentName,
  parentPhone,
  parentEmail,
  relationship = 'father',
  admissionMode = 'walk_in',
  enquiryId = null,
  actorUserId = null,
}) {
  const tenant = await db.queryOne('SELECT id, name, slug, settings_json FROM tenants WHERE id = ?', [
    tenantId,
  ]);
  if (!tenant) throw new AppError('Institute not found', 404, 'TENANT_NOT_FOUND');

  // Resolve branch if omitted
  let finalBranchId = branchId;
  if (!finalBranchId) {
    const mainBranch = await db.queryOne(
      'SELECT id FROM branches WHERE tenant_id = ? ORDER BY is_main DESC, id ASC LIMIT 1',
      [tenantId]
    );
    finalBranchId = mainBranch?.id;
  }
  if (!finalBranchId) throw new AppError('No branch configured for institute', 400, 'NO_BRANCH');

  const settings = parseTenantSettings(tenant.settings_json);
  const prefix = settings.enrollmentPrefix || tenant.slug.slice(0, 3).toUpperCase();

  let studentInvite = null;
  let parentInvite = null;

  const outcome = await db.withTransaction(async (tx) => {
    const countRow = await tx.queryOne('SELECT COUNT(*) AS cnt FROM students WHERE tenant_id = ?', [
      tenantId,
    ]);
    const seq = Number(countRow?.cnt || 0) + 1;
    const enrollmentId = `${prefix}-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}-${Math.floor(10 + Math.random() * 89)}`;

    // Create optional student portal user with secure single-use invitation token
    let studentUserId = null;
    if (studentEmail) {
      const sProvision = await provisionInvitedUser(tx, {
        tenantId,
        branchId: finalBranchId,
        name: studentName,
        email: studentEmail,
        phone: studentPhone,
        designation: 'Student',
        roleSlug: 'student',
      });
      studentUserId = sProvision.userId;
      if (sProvision.invited) studentInvite = { email: sProvision.email, name: studentName };
    }

    const stRes = await tx.query(
      `INSERT INTO students (tenant_id, user_id, branch_id, batch_id, course_id, enrollment_id, name, email, phone, dob, gender, address, school_name, admission_date, admission_mode, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), ?, 'active')`,
      [
        tenantId,
        studentUserId,
        finalBranchId,
        batchId || null,
        courseId || null,
        enrollmentId,
        studentName,
        studentEmail ? studentEmail.trim().toLowerCase() : null,
        studentPhone,
        dob || null,
        gender || null,
        address || null,
        schoolName || null,
        admissionMode,
      ]
    );
    const studentId = stRes.insertId;

    // Parent record + optional parent portal user with secure invitation token
    let parentRow = await tx.queryOne(
      'SELECT id, user_id FROM parents WHERE tenant_id = ? AND phone = ?',
      [tenantId, parentPhone]
    );
    let parentId = parentRow?.id;
    if (!parentId) {
      let parentUserId = null;
      if (parentEmail) {
        const pProvision = await provisionInvitedUser(tx, {
          tenantId,
          branchId: finalBranchId,
          name: parentName,
          email: parentEmail,
          phone: parentPhone,
          designation: 'Parent',
          roleSlug: 'parent',
        });
        parentUserId = pProvision.userId;
        if (pProvision.invited) parentInvite = { email: pProvision.email, name: parentName };
      }
      const pRes = await tx.query(
        `INSERT INTO parents (tenant_id, user_id, name, phone, email, address, whatsapp_opt_in)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [tenantId, parentUserId, parentName, parentPhone, parentEmail || null, address || null]
      );
      parentId = pRes.insertId;
    }

    await tx.query(
      'INSERT IGNORE INTO student_parents (student_id, parent_id, relationship, is_primary) VALUES (?, ?, ?, 1)',
      [studentId, parentId, relationship]
    );

    await tx.query(
      `INSERT INTO student_history (tenant_id, student_id, event_type, title, description, actor_user_id)
       VALUES (?, ?, 'admission', 'Admission Confirmed', ?, ?)`,
      [tenantId, studentId, `Admitted (${admissionMode}) with Enrollment ID ${enrollmentId}`, actorUserId]
    );

    // Fee account & installments
    let plan = null;
    if (feePlanId) {
      plan = await tx.queryOne('SELECT * FROM fee_plans WHERE id = ? AND tenant_id = ?', [
        feePlanId,
        tenantId,
      ]);
    } else if (courseId) {
      plan = await tx.queryOne(
        'SELECT * FROM fee_plans WHERE course_id = ? AND tenant_id = ? LIMIT 1',
        [courseId, tenantId]
      );
    }

    let totalFee = Number(plan?.total_amount || 0);
    if (!totalFee && courseId) {
      const courseRow = await tx.queryOne('SELECT default_fee FROM courses WHERE id = ? AND tenant_id = ?', [
        courseId,
        tenantId,
      ]);
      totalFee = Number(courseRow?.default_fee || 0);
    }

    if (totalFee > 0) {
      const netFee = Math.max(0, totalFee - Number(discountAmount || 0));
      const instCount = Number(plan?.installments_count || 2);
      const sfaRes = await tx.query(
        `INSERT INTO student_fee_accounts (tenant_id, student_id, fee_plan_id, total_fee, discount_amount, net_fee, paid_amount, status)
         VALUES (?, ?, ?, ?, ?, ?, 0, 'unpaid')`,
        [tenantId, studentId, plan?.id || null, totalFee, discountAmount || 0, netFee]
      );
      const baseAmt = Math.floor(netFee / instCount);
      for (let i = 0; i < instCount; i++) {
        const amt = i === instCount - 1 ? netFee - baseAmt * (instCount - 1) : baseAmt;
        await tx.query(
          `INSERT INTO fee_installments (tenant_id, student_fee_account_id, student_id, installment_no, title, amount, paid_amount, due_date, status)
           VALUES (?, ?, ?, ?, ?, ?, 0, DATE_ADD(CURDATE(), INTERVAL ? MONTH), 'pending')`,
          [tenantId, sfaRes.insertId, studentId, i + 1, `Installment ${i + 1}`, amt, i * 3]
        );
      }
    }

    if (enquiryId) {
      await tx.query("UPDATE enquiries SET status = 'admitted' WHERE id = ? AND tenant_id = ?", [
        enquiryId,
        tenantId,
      ]);
    }

    // Log welcome WhatsApp notification
    await tx.query(
      `INSERT INTO communication_logs (tenant_id, recipient_type, recipient_id, recipient_name, recipient_phone, channel, direction, subject, message, status, created_by)
       VALUES (?, 'parent', ?, ?, ?, 'whatsapp', 'outbound', 'Admission Confirmation', ?, ?, ?)`,
      [
        tenantId,
        parentId,
        parentName,
        parentPhone,
        `Welcome to ${tenant.name}! Admission confirmed for ${studentName}. Enrollment ID: ${enrollmentId}.`,
        getSandboxMessageStatus(),
        actorUserId,
      ]
    );

    return {
      studentId,
      parentId,
      enrollmentId,
      studentInviteSent: Boolean(studentInvite),
      parentInviteSent: Boolean(parentInvite),
    };
  });

  if (studentInvite) {
    await sendAccountInvite({
      to: studentInvite.email,
      name: studentInvite.name,
      roleLabel: 'Student',
      instituteName: tenant.name,
    });
  }
  if (parentInvite) {
    await sendAccountInvite({
      to: parentInvite.email,
      name: parentInvite.name,
      roleLabel: 'Parent',
      instituteName: tenant.name,
    });
  }

  return outcome;
}

// ==========================================
// AUTHENTICATED ENQUIRIES, VISITS & ADMISSIONS
// ==========================================
router.use(authenticate, requireTenantContext);

router.get(
  '/enquiries',
  requirePermissions('admissions.view'),
  asyncHandler(async (req, res) => {
    const rows = await db.query(
      `SELECT e.*, c.name AS course_name, b.name AS branch_name, u.name AS assigned_name
       FROM enquiries e
       LEFT JOIN courses c ON c.id = e.course_id
       LEFT JOIN branches b ON b.id = e.branch_id
       LEFT JOIN users u ON u.id = e.assigned_to
       WHERE e.tenant_id = ?
       ORDER BY e.created_at DESC`,
      [req.tenantId]
    );
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/enquiries',
  requirePermissions('admissions.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      branch_id: optionalId(),
      course_id: optionalId(),
      student_name: z.string().min(2),
      parent_name: z.string().optional(),
      phone: z.string().min(8),
      email: z.string().email().optional().or(z.literal('')),
      source: z.enum(['walk_in', 'website', 'instagram', 'whatsapp', 'call', 'referral']).default('walk_in'),
      follow_up_date: z.string().optional().nullable(),
      notes: z.string().optional(),
    });
    const body = schema.parse(req.body);
    const r = await db.query(
      `INSERT INTO enquiries (tenant_id, branch_id, course_id, student_name, parent_name, phone, email, source, status, assigned_to, follow_up_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?)`,
      [
        req.tenantId,
        body.branch_id || null,
        body.course_id || null,
        body.student_name,
        body.parent_name || null,
        body.phone,
        body.email || null,
        body.source,
        req.user.id,
        body.follow_up_date || null,
        body.notes || null,
      ]
    );
    const created = await db.queryOne('SELECT * FROM enquiries WHERE id = ?', [r.insertId]);
    res.status(201).json({ success: true, data: created });
  })
);

router.patch(
  '/enquiries/:id',
  requirePermissions('admissions.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      status: z.enum(['new', 'contacted', 'visit_scheduled', 'demo_attended', 'admitted', 'lost']).optional(),
      follow_up_date: z.string().optional().nullable(),
      notes: z.string().optional(),
    });
    const body = schema.parse(req.body);
    await db.query(
      `UPDATE enquiries
       SET status = COALESCE(?, status),
           follow_up_date = COALESCE(?, follow_up_date),
           notes = COALESCE(?, notes)
       WHERE id = ? AND tenant_id = ?`,
      [body.status || null, body.follow_up_date || null, body.notes || null, Number(req.params.id), req.tenantId]
    );
    res.json({ success: true, message: 'Enquiry updated' });
  })
);

// Parent Visits & Follow-up Tracking
router.get(
  '/visits',
  requirePermissions('admissions.view'),
  asyncHandler(async (req, res) => {
    const rows = await db.query(
      `SELECT pv.*, u.name AS counselor_name, b.name AS branch_name
       FROM parent_visits pv
       LEFT JOIN users u ON u.id = pv.counselor_user_id
       LEFT JOIN branches b ON b.id = pv.branch_id
       WHERE pv.tenant_id = ?
       ORDER BY pv.visit_date DESC`,
      [req.tenantId]
    );
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/visits',
  requirePermissions('admissions.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      branch_id: optionalId(),
      enquiry_id: optionalId(),
      student_id: optionalId(),
      parent_name: z.string().min(2),
      student_name: z.string().optional(),
      phone: z.string().min(8),
      visit_date: z.string(),
      purpose: z.string().min(2),
      follow_up_date: z.string().optional().nullable(),
      status: z.enum(['scheduled', 'completed', 'follow_up_pending', 'converted', 'cancelled']).default('scheduled'),
      notes: z.string().optional(),
    });
    const body = schema.parse(req.body);
    const r = await db.query(
      `INSERT INTO parent_visits (tenant_id, branch_id, enquiry_id, student_id, parent_name, student_name, phone, visit_date, purpose, counselor_user_id, follow_up_date, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.tenantId,
        body.branch_id || null,
        body.enquiry_id || null,
        body.student_id || null,
        body.parent_name,
        body.student_name || null,
        body.phone,
        body.visit_date,
        body.purpose,
        req.user.id,
        body.follow_up_date || null,
        body.status,
        body.notes || null,
      ]
    );
    const created = await db.queryOne('SELECT * FROM parent_visits WHERE id = ?', [r.insertId]);
    res.status(201).json({ success: true, data: created });
  })
);

router.patch(
  '/visits/:id',
  requirePermissions('admissions.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      status: z.enum(['scheduled', 'completed', 'follow_up_pending', 'converted', 'cancelled']).optional(),
      outcome: z.string().optional(),
      follow_up_date: z.string().optional().nullable(),
      notes: z.string().optional(),
    });
    const body = schema.parse(req.body);
    await db.query(
      `UPDATE parent_visits
       SET status = COALESCE(?, status),
           outcome = COALESCE(?, outcome),
           follow_up_date = COALESCE(?, follow_up_date),
           notes = COALESCE(?, notes)
       WHERE id = ? AND tenant_id = ?`,
      [body.status || null, body.outcome || null, body.follow_up_date || null, body.notes || null, Number(req.params.id), req.tenantId]
    );
    res.json({ success: true, message: 'Parent visit updated' });
  })
);

// Confirm Admission (internal receptionist/admin)
const admissionSchema = z.object({
  branch_id: optionalId(),
  course_id: optionalId(),
  batch_id: optionalId(),
  fee_plan_id: optionalId(),
  discount_amount: z.coerce.number().min(0).optional().default(0),
  student_name: z.string().min(2),
  student_email: z.string().email().optional().or(z.literal('')),
  student_phone: z.string().min(8),
  dob: z.string().optional().nullable(),
  gender: z.enum(['male', 'female', 'other']).optional().nullable(),
  address: z.string().optional(),
  school_name: z.string().optional(),
  parent_name: z.string().min(2),
  parent_phone: z.string().min(8),
  parent_email: z.string().email().optional().or(z.literal('')),
  relationship: z.enum(['father', 'mother', 'guardian']).optional().default('father'),
  enquiry_id: optionalId(),
});

router.post(
  '/admit',
  requirePermissions('admissions.manage'),
  asyncHandler(async (req, res) => {
    const body = admissionSchema.parse(req.body);
    const result = await performAdmission({
      tenantId: req.tenantId,
      branchId: body.branch_id,
      courseId: body.course_id,
      batchId: body.batch_id,
      feePlanId: body.fee_plan_id,
      discountAmount: body.discount_amount,
      studentName: body.student_name,
      studentEmail: body.student_email || null,
      studentPhone: body.student_phone,
      dob: body.dob,
      gender: body.gender,
      address: body.address,
      schoolName: body.school_name,
      parentName: body.parent_name,
      parentPhone: body.parent_phone,
      parentEmail: body.parent_email || null,
      relationship: body.relationship,
      admissionMode: 'walk_in',
      enquiryId: body.enquiry_id,
      actorUserId: req.user.id,
    });

    await recordAuditLog({
      tenantId: req.tenantId,
      userId: req.user.id,
      action: 'admissions.confirmed',
      entityType: 'student',
      entityId: result.studentId,
      details: { enrollmentId: result.enrollmentId },
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, data: result });
  })
);

// ==========================================
// PUBLIC ONLINE ADMISSION & WHITE-LABEL APP (/api/v1/public/:tenantSlug)
// ==========================================
publicAdmissionsRouter.get(
  '/:tenantSlug/app',
  asyncHandler(async (req, res) => {
    const tenant = await db.queryOne(
      'SELECT id, name, slug, city, state, phone, email, address, logo_url, primary_color, secondary_color, tagline, instagram_handle FROM tenants WHERE slug = ? AND status != ?',
      [req.params.tenantSlug, 'suspended']
    );
    if (!tenant) throw new AppError('Institute app not found', 404, 'NOT_FOUND');

    const tests = await db.query(
      `SELECT id, title, subject, duration_minutes, total_marks, status,
              (SELECT COUNT(*) FROM online_test_questions otq WHERE otq.test_id = online_tests.id) AS question_count
       FROM online_tests
       WHERE tenant_id = ? AND status IN ('live', 'scheduled', 'completed')
       ORDER BY FIELD(status, 'live', 'scheduled', 'completed'), created_at DESC LIMIT 8`,
      [tenant.id]
    );
    const courses = await db.query(
      `SELECT id, name, category, default_fee, duration_months, description, course_status, start_date, highlights, instructor_names
       FROM courses
       WHERE tenant_id = ? AND status = 'active'
       ORDER BY FIELD(course_status, 'ongoing', 'upcoming', 'completed'), id ASC`,
      [tenant.id]
    );
    res.json({ success: true, data: { institute: tenant, tests, courses } });
  })
);

publicAdmissionsRouter.get(
  '/:tenantSlug/website',
  asyncHandler(async (req, res) => {
    const tenant = await db.queryOne(
      'SELECT id, name, slug, city, state, phone, email, address, logo_url, primary_color, secondary_color, tagline, instagram_handle FROM tenants WHERE slug = ? AND status != ?',
      [req.params.tenantSlug, 'suspended']
    );
    if (!tenant) throw new AppError('Coaching institute website not found', 404, 'NOT_FOUND');

    const branches = await db.query(
      "SELECT id, name, code, address, city, phone, is_main FROM branches WHERE tenant_id = ? AND status = 'active' ORDER BY is_main DESC, name ASC",
      [tenant.id]
    );
    const courses = await db.query(
      `SELECT id, name, code, category, default_fee, duration_months, description, course_status, start_date, highlights, instructor_names
       FROM courses
       WHERE tenant_id = ? AND status = 'active'
       ORDER BY FIELD(course_status, 'ongoing', 'upcoming', 'completed'), id ASC`,
      [tenant.id]
    );
    const batches = await db.query(
      `SELECT b.id, b.course_id, b.branch_id, b.name, b.code, b.subject_focus, b.timing_label, b.status,
              u.name AS teacher_name, br.name AS branch_name
       FROM batches b
       LEFT JOIN users u ON u.id = b.teacher_user_id
       LEFT JOIN branches br ON br.id = b.branch_id
       WHERE b.tenant_id = ? AND b.status IN ('active', 'upcoming')
       ORDER BY FIELD(b.status, 'active', 'upcoming'), b.id ASC`,
      [tenant.id]
    );

    const faculty = await db.query(
      `SELECT u.id, u.name, u.designation, u.avatar_url, u.qualification, u.experience_years, u.bio,
              GROUP_CONCAT(DISTINCT b.subject_focus ORDER BY b.id SEPARATOR ', ') AS subjects
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id AND r.slug = 'teacher'
       LEFT JOIN batches b ON b.teacher_user_id = u.id AND b.tenant_id = u.tenant_id
       WHERE u.tenant_id = ? AND u.status = 'active'
       GROUP BY u.id
       ORDER BY u.id ASC`,
      [tenant.id]
    );

    const tests = await db.query(
      `SELECT id, title, subject, duration_minutes, total_marks, status,
              (SELECT COUNT(*) FROM online_test_questions otq WHERE otq.test_id = online_tests.id) AS question_count
       FROM online_tests
       WHERE tenant_id = ? AND status IN ('live', 'scheduled')
       ORDER BY FIELD(status, 'live', 'scheduled'), created_at DESC LIMIT 6`,
      [tenant.id]
    );

    const stuCnt = await db.queryOne(
      "SELECT COUNT(*) AS cnt FROM students WHERE tenant_id = ? AND status = 'active'",
      [tenant.id]
    );

    res.json({
      success: true,
      data: {
        institute: tenant,
        branches,
        ongoingCourses: courses.filter((c) => c.course_status !== 'upcoming' && c.course_status !== 'completed'),
        upcomingCourses: courses.filter((c) => c.course_status === 'upcoming'),
        courses,
        batches,
        faculty,
        tests,
        stats: {
          activeStudents: Number(stuCnt?.cnt || 0),
          coursesCount: courses.length,
          upcomingCount: courses.filter((c) => c.course_status === 'upcoming').length,
          facultyCount: faculty.length,
          branchesCount: branches.length,
        },
      },
    });
  })
);

publicAdmissionsRouter.get(
  '/:tenantSlug/info',
  asyncHandler(async (req, res) => {
    const tenant = await db.queryOne(
      'SELECT id, name, slug, city, state, phone, email, address FROM tenants WHERE slug = ? AND status != ?',
      [req.params.tenantSlug, 'suspended']
    );
    if (!tenant) throw new AppError('Coaching institute not found', 404, 'NOT_FOUND');

    const branches = await db.query(
      "SELECT id, name, city FROM branches WHERE tenant_id = ? AND status = 'active'",
      [tenant.id]
    );
    const courses = await db.query(
      "SELECT id, name, category, default_fee, duration_months, course_status, start_date FROM courses WHERE tenant_id = ? AND status = 'active' ORDER BY FIELD(course_status, 'ongoing', 'upcoming', 'completed'), id ASC",
      [tenant.id]
    );
    const batches = await db.query(
      "SELECT id, course_id, branch_id, name, timing_label FROM batches WHERE tenant_id = ? AND status = 'active'",
      [tenant.id]
    );

    res.json({ success: true, data: { institute: tenant, branches, courses, batches } });
  })
);

publicAdmissionsRouter.post(
  '/:tenantSlug/enquiry',
  asyncHandler(async (req, res) => {
    const tenant = await db.queryOne('SELECT id, name FROM tenants WHERE slug = ? AND status != ?', [
      req.params.tenantSlug,
      'suspended',
    ]);
    if (!tenant) throw new AppError('Institute not found', 404, 'NOT_FOUND');

    const schema = z.object({
      student_name: z.string().min(2),
      parent_name: z.string().optional(),
      phone: z.string().min(8),
      email: z.string().email().optional().or(z.literal('')),
      course_id: optionalId(),
      notes: z.string().optional(),
    });
    const body = schema.parse(req.body);

    const r = await db.query(
      `INSERT INTO enquiries (tenant_id, course_id, student_name, parent_name, phone, email, source, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, 'website', 'new', ?)`,
      [tenant.id, body.course_id || null, body.student_name, body.parent_name || null, body.phone, body.email || null, body.notes || 'Submitted via website form']
    );

    // Trigger welcome automation log
    await db.query(
      `INSERT INTO communication_logs (tenant_id, recipient_type, recipient_id, recipient_name, recipient_phone, channel, direction, subject, message, status)
       VALUES (?, 'enquiry', ?, ?, ?, 'whatsapp', 'outbound', 'Website Enquiry Auto-Reply', ?, ?)`,
      [tenant.id, r.insertId, body.student_name, body.phone, `Thank you ${body.student_name} for enquiring at ${tenant.name}! Our counselor will reach out shortly.`, getSandboxMessageStatus()]
    );

    res.status(201).json({ success: true, data: { enquiryId: r.insertId, message: 'Enquiry submitted successfully' } });
  })
);

publicAdmissionsRouter.post(
  '/:tenantSlug/admission',
  asyncHandler(async (req, res) => {
    const tenant = await db.queryOne('SELECT id, name FROM tenants WHERE slug = ? AND status != ?', [
      req.params.tenantSlug,
      'suspended',
    ]);
    if (!tenant) throw new AppError('Institute not found', 404, 'NOT_FOUND');

    const body = admissionSchema.parse(req.body);
    const result = await performAdmission({
      tenantId: tenant.id,
      branchId: body.branch_id,
      courseId: body.course_id,
      batchId: body.batch_id,
      feePlanId: body.fee_plan_id,
      studentName: body.student_name,
      studentEmail: body.student_email || null,
      studentPhone: body.student_phone,
      dob: body.dob,
      gender: body.gender,
      address: body.address,
      schoolName: body.school_name,
      parentName: body.parent_name,
      parentPhone: body.parent_phone,
      parentEmail: body.parent_email || null,
      relationship: body.relationship,
      admissionMode: 'online',
    });

    res.status(201).json({
      success: true,
      data: {
        ...result,
        instituteName: tenant.name,
        confirmationMessage: `Admission confirmed! Your Enrollment ID is ${result.enrollmentId}`,
      },
    });
  })
);

module.exports = { admissionsRouter: router, publicAdmissionsRouter, performAdmission };
