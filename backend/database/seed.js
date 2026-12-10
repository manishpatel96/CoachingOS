const bcrypt = require('bcryptjs');
const db = require('../src/config/database');
const { seedSuperAdmin } = require('./seedSuperAdmin');
const { provisionTenantRoles } = require('../src/modules/roles/rbacBootstrap');
const { seedAiTestSaasExtension } = require('./seedExtension');

async function seedDemoData() {
  await seedSuperAdmin();

  const existingYuva = await db.queryOne('SELECT id FROM tenants WHERE slug = ?', [
    'yuva-career-academy',
  ]);
  if (existingYuva) {
    console.log('Demo seed already exists (yuva-career-academy). Skipping duplicate insert.');
    return;
  }

  const demoPassHash = await bcrypt.hash('Demo@12345', 10);

  // =====================================
  // 1. TENANTS
  // =====================================
  const t1Res = await db.query(
    `INSERT INTO tenants (name, slug, email, phone, address, city, state, plan, status, subscription_ends_at, upi_id, whatsapp_enabled, sms_enabled, instagram_handle, settings_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'enterprise', 'active', DATE_ADD(NOW(), INTERVAL 365 DAY), ?, 1, 1, ?, ?)`,
    [
      'Yuva Career Academy',
      'yuva-career-academy',
      'info@yuvaacademy.in',
      '+91-9876501122',
      '304, Sapphire Complex, Navrangpura',
      'Ahmedabad',
      'Gujarat',
      'yuvaacademy@okicici',
      '@yuvacareeracademy',
      JSON.stringify({
        enrollmentPrefix: 'YCA',
        tagline: 'Excellence in Foundation, Board & Competitive Coaching',
        whatsappMode: 'sandbox',
        smsMode: 'sandbox',
        razorpayEnabled: true,
      }),
    ]
  );
  const t1Id = t1Res.insertId;

  const t2Res = await db.query(
    `INSERT INTO tenants (name, slug, email, phone, address, city, state, plan, status, subscription_ends_at, upi_id, whatsapp_enabled, sms_enabled, instagram_handle)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'growth', 'trial', DATE_ADD(NOW(), INTERVAL 30 DAY), ?, 1, 1, ?)`,
    [
      'Apex Science Institute',
      'apex-science',
      'contact@apexscience.in',
      '+91-9829011223',
      '12, Tonk Road, Gopalpura Bypass',
      'Jaipur',
      'Rajasthan',
      'apexscience@upi',
      '@apexsciencejaipur',
    ]
  );
  const t2Id = t2Res.insertId;

  // Provision RBAC roles for both tenants
  const t1Roles = await provisionTenantRoles(db, t1Id);
  const t2Roles = await provisionTenantRoles(db, t2Id);

  // =====================================
  // 2. BRANCHES & SESSIONS
  // =====================================
  const b1Res = await db.query(
    `INSERT INTO branches (tenant_id, name, code, address, city, phone, is_main, status)
     VALUES (?, 'Navrangpura Main Campus', 'AHM-MAIN', '304 Sapphire Complex, Navrangpura', 'Ahmedabad', '+91-9876501122', 1, 'active')`,
    [t1Id]
  );
  const b1Id = b1Res.insertId;

  const b2Res = await db.query(
    `INSERT INTO branches (tenant_id, name, code, address, city, phone, is_main, status)
     VALUES (?, 'Satellite Study Center', 'AHM-SAT', '212 Star Plaza, Satellite Road', 'Ahmedabad', '+91-9876501133', 0, 'active')`,
    [t1Id]
  );
  const b2Id = b2Res.insertId;

  const t2BranchRes = await db.query(
    `INSERT INTO branches (tenant_id, name, code, address, city, phone, is_main, status)
     VALUES (?, 'Gopalpura Center', 'JPR-MAIN', '12 Tonk Road, Gopalpura', 'Jaipur', '+91-9829011223', 1, 'active')`,
    [t2Id]
  );
  const t2BranchId = t2BranchRes.insertId;

  const s1Res = await db.query(
    `INSERT INTO academic_sessions (tenant_id, name, start_date, end_date, is_current, status)
     VALUES (?, '2025-26', '2025-04-01', '2026-03-31', 1, 'active')`,
    [t1Id]
  );
  const sess1Id = s1Res.insertId;

  await db.query(
    `INSERT INTO academic_sessions (tenant_id, name, start_date, end_date, is_current, status)
     VALUES (?, '2026-27', '2026-04-01', '2027-03-31', 0, 'active')`,
    [t1Id]
  );

  // =====================================
  // 3. STAFF USERS FOR TENANT 1 & TENANT 2
  // =====================================
  async function createUser({ tenantId, branchId = null, name, email, phone, designation, roleId }) {
    const res = await db.query(
      `INSERT INTO users (tenant_id, branch_id, name, email, phone, password_hash, designation, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
      [tenantId, branchId, name, email, phone, demoPassHash, designation]
    );
    await db.query('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [res.insertId, roleId]);
    return res.insertId;
  }

  const owner1Id = await createUser({
    tenantId: t1Id,
    branchId: b1Id,
    name: 'Rajesh Patel',
    email: 'owner@yuvaacademy.in',
    phone: '+91-9876500001',
    designation: 'Director & Institute Owner',
    roleId: t1Roles.institute_owner,
  });

  await createUser({
    tenantId: t1Id,
    branchId: b2Id,
    name: 'Karan Desai',
    email: 'branch@yuvaacademy.in',
    phone: '+91-9876500002',
    designation: 'Branch Head - Satellite',
    roleId: t1Roles.branch_admin,
  });

  const receptionistId = await createUser({
    tenantId: t1Id,
    branchId: b1Id,
    name: 'Priya Nair',
    email: 'reception@yuvaacademy.in',
    phone: '+91-9876500003',
    designation: 'Admission Counselor & Front Desk',
    roleId: t1Roles.receptionist,
  });

  const accountantId = await createUser({
    tenantId: t1Id,
    branchId: b1Id,
    name: 'Suresh Mehta',
    email: 'accounts@yuvaacademy.in',
    phone: '+91-9876500004',
    designation: 'Senior Accounts Officer',
    roleId: t1Roles.accountant,
  });

  // Teachers (matching screenshot!)
  const riaId = await createUser({
    tenantId: t1Id,
    branchId: b1Id,
    name: 'Ms. Ria Sharma',
    email: 'ria.sharma@yuvaacademy.in',
    phone: '+91-9876500011',
    designation: 'Mathematics Faculty',
    roleId: t1Roles.teacher,
  });

  const arunId = await createUser({
    tenantId: t1Id,
    branchId: b1Id,
    name: 'Mr. Arun Patel',
    email: 'arun.patel@yuvaacademy.in',
    phone: '+91-9876500012',
    designation: 'Physics Faculty',
    roleId: t1Roles.teacher,
  });

  const nehaId = await createUser({
    tenantId: t1Id,
    branchId: b1Id,
    name: 'Ms. Neha Singh',
    email: 'neha.singh@yuvaacademy.in',
    phone: '+91-9876500013',
    designation: 'Chemistry Faculty',
    roleId: t1Roles.teacher,
  });

  const vikramId = await createUser({
    tenantId: t1Id,
    branchId: b2Id,
    name: 'Mr. Vikram Joshi',
    email: 'vikram.joshi@yuvaacademy.in',
    phone: '+91-9876500014',
    designation: 'Biology Faculty',
    roleId: t1Roles.teacher,
  });

  const poojaId = await createUser({
    tenantId: t1Id,
    branchId: b2Id,
    name: 'Ms. Pooja Mehta',
    email: 'pooja.mehta@yuvaacademy.in',
    phone: '+91-9876500015',
    designation: 'English Faculty',
    roleId: t1Roles.teacher,
  });

  // Tenant 2 Owner (for multi-tenant isolation testing)
  await createUser({
    tenantId: t2Id,
    branchId: t2BranchId,
    name: 'Dr. Vivek Rathore',
    email: 'owner@apexscience.in',
    phone: '+91-9829000001',
    designation: 'Founder, Apex Science',
    roleId: t2Roles.institute_owner,
  });

  // =====================================
  // 4. COURSES, FEE PLANS & BATCHES
  // =====================================
  const c9Res = await db.query(
    `INSERT INTO courses (tenant_id, name, code, category, duration_months, default_fee, description)
     VALUES (?, 'Class 9 Foundation', 'FOUND-09', 'Foundation', 12, 32000.00, 'Maths, Science & Olympiad Foundation for Class 9')`,
    [t1Id]
  );
  const c10Res = await db.query(
    `INSERT INTO courses (tenant_id, name, code, category, duration_months, default_fee, description)
     VALUES (?, 'Class 10 Board + NTSE', 'BOARD-10', 'Board + Foundation', 12, 36000.00, 'Board Mastery with Intensive Test Series')`,
    [t1Id]
  );
  const c11Res = await db.query(
    `INSERT INTO courses (tenant_id, name, code, category, duration_months, default_fee, description)
     VALUES (?, 'Class 11 JEE / NEET Integrated', 'JEE-11', 'Competitive', 12, 54000.00, 'Physics, Chemistry, Maths/Biology JEE & NEET Track')`,
    [t1Id]
  );
  const c12Res = await db.query(
    `INSERT INTO courses (tenant_id, name, code, category, duration_months, default_fee, description)
     VALUES (?, 'Class 12 Target JEE / Board', 'JEE-12', 'Competitive', 12, 60000.00, 'Final Year Rank Booster & Board Mastery')`,
    [t1Id]
  );
  await db.query(
    `INSERT INTO courses (tenant_id, name, code, category, duration_months, default_fee, description, course_status, start_date, highlights, instructor_names, status)
     VALUES
       (?, 'Summer JEE / NEET Foundation Bootcamp', 'BOOT-2026', 'Upcoming Special', 3, 14500.00,
        'Fast-track conceptual bridge course with daily DPPs, AI mock tests, and doubt counters.',
        'upcoming', DATE_ADD(CURDATE(), INTERVAL 18 DAY),
        'Daily Practice Problems, Weekly AI CBT Test, Printed & PDF Notes, 1-on-1 Faculty Doubt Sessions',
        'Ms. Ria Sharma, Mr. Arun Patel', 'active'),
       (?, 'Class 12 Physics & Calculus Rankers Track', 'RANK-12U', 'Competitive', 6, 28000.00,
        'High-yield PYQ mastery and rank accelerator for board and competitive aspirants.',
        'upcoming', DATE_ADD(CURDATE(), INTERVAL 30 DAY),
        'Full Syllabus Revision, 20 Full-Length Rankers Tests, Personal Mentorship',
        'Mr. Arun Patel, Ms. Neha Singh', 'active')`,
    [t1Id, t1Id]
  );

  // Tenant 2 course + branch batch
  const t2CourseRes = await db.query(
    `INSERT INTO courses (tenant_id, name, code, category, duration_months, default_fee, description)
     VALUES (?, 'NEET Dropper Batch', 'APEX-NEET', 'Medical', 12, 75000.00, 'Full year NEET intensive')`,
    [t2Id]
  );
  await db.query(
    `INSERT INTO batches (tenant_id, branch_id, course_id, name, code, subject_focus, timing_label, room_no, max_capacity)
     VALUES (?, ?, ?, 'NEET Target Alpha', 'APEX-N1', 'Biology & Physics', 'Mon-Sat 08:00 AM - 01:00 PM', 'Room 101', 60)`,
    [t2Id, t2BranchId, t2CourseRes.insertId]
  );

  // Fee Plans for Tenant 1
  const fp9 = (
    await db.query(
      `INSERT INTO fee_plans (tenant_id, course_id, name, total_amount, installments_count, description)
       VALUES (?, ?, 'Class 9 Annual Plan (3 Installments)', 32000.00, 3, 'Payable in 3 quarterly installments')`,
      [t1Id, c9Res.insertId]
    )
  ).insertId;
  const fp10 = (
    await db.query(
      `INSERT INTO fee_plans (tenant_id, course_id, name, total_amount, installments_count, description)
       VALUES (?, ?, 'Class 10 Board Plan (3 Installments)', 36000.00, 3, 'Includes study modules & weekly mock tests')`,
      [t1Id, c10Res.insertId]
    )
  ).insertId;
  const fp11 = (
    await db.query(
      `INSERT INTO fee_plans (tenant_id, course_id, name, total_amount, installments_count, description)
       VALUES (?, ?, 'Class 11 JEE/NEET Plan (4 Installments)', 54000.00, 4, 'Quarterly fee structure')`,
      [t1Id, c11Res.insertId]
    )
  ).insertId;
  const fp12 = (
    await db.query(
      `INSERT INTO fee_plans (tenant_id, course_id, name, total_amount, installments_count, description)
       VALUES (?, ?, 'Class 12 Target Plan (3 Installments)', 60000.00, 3, 'Includes All-India Test Series')`,
      [t1Id, c12Res.insertId]
    )
  ).insertId;

  // Batches for Tenant 1 (matching screenshot)
  const batchesSpec = [
    { name: 'Class 9A - Mathematics', code: 'C9A-MAT', courseId: c9Res.insertId, branchId: b1Id, teacherId: riaId, subject: 'Mathematics', timing: 'Mon-Sat 03:30 PM - 05:00 PM', room: 'R-201', fpId: fp9, fee: 32000 },
    { name: 'Class 9B - Mathematics', code: 'C9B-MAT', courseId: c9Res.insertId, branchId: b1Id, teacherId: arunId, subject: 'Physics & Maths', timing: 'Mon-Sat 05:15 PM - 06:45 PM', room: 'R-202', fpId: fp9, fee: 32000 },
    { name: 'Class 10A - Mathematics', code: 'C10A-MAT', courseId: c10Res.insertId, branchId: b1Id, teacherId: riaId, subject: 'Mathematics', timing: 'Mon-Sat 04:00 PM - 05:45 PM', room: 'R-101', fpId: fp10, fee: 36000 },
    { name: 'Class 10B - Mathematics', code: 'C10B-MAT', courseId: c10Res.insertId, branchId: b2Id, teacherId: nehaId, subject: 'Science & Maths', timing: 'Mon-Sat 04:00 PM - 05:45 PM', room: 'S-104', fpId: fp10, fee: 36000 },
    { name: 'Class 11A - Mathematics', code: 'C11A-MAT', courseId: c11Res.insertId, branchId: b1Id, teacherId: vikramId, subject: 'PCM / PCB', timing: 'Mon-Sat 07:30 AM - 10:00 AM', room: 'R-301', fpId: fp11, fee: 54000 },
    { name: 'Class 12A - Mathematics', code: 'C12A-MAT', courseId: c12Res.insertId, branchId: b1Id, teacherId: poojaId, subject: 'JEE / Board', timing: 'Mon-Sat 06:00 PM - 08:15 PM', room: 'R-302', fpId: fp12, fee: 60000 },
  ];

  const batchIds = [];
  for (const b of batchesSpec) {
    const res = await db.query(
      `INSERT INTO batches (tenant_id, branch_id, course_id, session_id, name, code, subject_focus, teacher_user_id, timing_label, room_no, max_capacity, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 40, 'active')`,
      [t1Id, b.branchId, b.courseId, sess1Id, b.name, b.code, b.subject, b.teacherId, b.timing, b.room]
    );
    batchIds.push({ ...b, id: res.insertId });
  }

  // Timetable slots
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  for (const b of batchIds.slice(0, 4)) {
    for (let i = 0; i < 3; i++) {
      await db.query(
        `INSERT INTO timetable_slots (tenant_id, batch_id, teacher_user_id, day_of_week, start_time, end_time, subject_name, room_no)
         VALUES (?, ?, ?, ?, '16:00:00', '17:30:00', ?, ?)`,
        [t1Id, b.id, b.teacherId, days[i * 2], b.subject, b.room]
      );
    }
  }

  // Lesson plans & Assignments & Library & Leave requests
  await db.query(
    `INSERT INTO lesson_plans (tenant_id, batch_id, teacher_user_id, title, subject, chapter, plan_date, status, notes)
     VALUES
     (?, ?, ?, 'Quadratic Equations & Roots', 'Mathematics', 'Chapter 4', CURDATE(), 'completed', 'Solved NCERT + PYQ Set A'),
     (?, ?, ?, 'Trigonometric Identities Workshop', 'Mathematics', 'Chapter 8', DATE_ADD(CURDATE(), INTERVAL 1 DAY), 'in_progress', 'Focus on board 4-mark proofs'),
     (?, ?, ?, 'Laws of Motion Numericals', 'Physics', 'Chapter 5', DATE_ADD(CURDATE(), INTERVAL 2 DAY), 'planned', 'Bring HC Verma sheet 2')`,
    [
      t1Id, batchIds[2].id, riaId,
      t1Id, batchIds[2].id, riaId,
      t1Id, batchIds[4].id, arunId,
    ]
  );

  await db.query(
    `INSERT INTO assignments (tenant_id, batch_id, teacher_user_id, title, subject, description, due_date, max_marks, status)
     VALUES
     (?, ?, ?, 'Quadratic Equations Practice Sheet 3', 'Mathematics', 'Solve questions 1-25 from Workbook Module 2', DATE_ADD(CURDATE(), INTERVAL 4 DAY), 25, 'active'),
     (?, ?, ?, 'Coordinate Geometry Mock Worksheet', 'Mathematics', 'Complete all graph plotting problems', DATE_ADD(CURDATE(), INTERVAL 6 DAY), 30, 'active'),
     (?, ?, ?, 'Electrostatics Numerical Drill', 'Physics', 'Submit scanned PDF or notebook in class', DATE_ADD(CURDATE(), INTERVAL 3 DAY), 40, 'active')`,
    [
      t1Id, batchIds[2].id, riaId,
      t1Id, batchIds[0].id, riaId,
      t1Id, batchIds[4].id, arunId,
    ]
  );

  await db.query(
    `INSERT INTO library_resources (tenant_id, course_id, title, author, resource_type, isbn_or_code, total_copies, available_copies, status)
     VALUES
     (?, ?, 'RD Sharma Class 10 Mathematics Compendium', 'Dr. R.D. Sharma', 'book', 'LIB-101', 15, 11, 'available'),
     (?, ?, 'Class 10 Board Formula Handbook PDF', 'Ms. Ria Sharma', 'pdf_notes', 'PDF-204', 999, 999, 'available'),
     (?, ?, 'Concepts of Physics Vol 1', 'H.C. Verma', 'book', 'LIB-305', 20, 14, 'available')`,
    [t1Id, c10Res.insertId, t1Id, c10Res.insertId, t1Id, c11Res.insertId]
  );

  // =====================================
  // 5. STUDENTS, PARENTS & FEE ACCOUNTS
  // =====================================
  const studentNames = [
    ['Aarav Shah', 'Ramesh Shah', '+91-9825010001', 'male'],
    ['Diya Patel', 'Mahesh Patel', '+91-9825010002', 'female'],
    ['Kabir Verma', 'Sanjay Verma', '+91-9825010003', 'male'],
    ['Ananya Iyer', 'Subramanian Iyer', '+91-9825010004', 'female'],
    ['Rohan Kulkarni', 'Prakash Kulkarni', '+91-9825010005', 'male'],
    ['Meera Nair', 'Sreedhar Nair', '+91-9825010006', 'female'],
    ['Vivaan Desai', 'Nitin Desai', '+91-9825010007', 'male'],
    ['Ishita Joshi', 'Harish Joshi', '+91-9825010008', 'female'],
    ['Arjun Bhatt', 'Kishore Bhatt', '+91-9825010009', 'male'],
    ['Saanvi Chauhan', 'Vikram Chauhan', '+91-9825010010', 'female'],
    ['Devansh Modi', 'Hitesh Modi', '+91-9825010011', 'male'],
    ['Priyanshi Garg', 'Alok Garg', '+91-9825010012', 'female'],
    ['Kshitij Rao', 'Madhav Rao', '+91-9825010013', 'male'],
    ['Tanvi Trivedi', 'Paresh Trivedi', '+91-9825010014', 'female'],
    ['Yash Parmar', 'Dinesh Parmar', '+91-9825010015', 'male'],
    ['Nandini Tiwari', 'Rakesh Tiwari', '+91-9825010016', 'female'],
    ['Pranav Shukla', 'Anil Shukla', '+91-9825010017', 'male'],
    ['Khushi Solanki', 'Bharat Solanki', '+91-9825010018', 'female'],
    ['Siddharth Menon', 'Rajiv Menon', '+91-9825010019', 'male'],
    ['Rhea Kapoor', 'Manish Kapoor', '+91-9825010020', 'female'],
    ['Aditya Gohil', 'Kantibhai Gohil', '+91-9825010021', 'male'],
    ['Nitya Saxena', 'Pankaj Saxena', '+91-9825010022', 'female'],
    ['Harshvardhan Jadeja', 'Pratap Jadeja', '+91-9825010023', 'male'],
    ['Kavya Pandya', 'Jignesh Pandya', '+91-9825010024', 'female'],
  ];

  const createdStudents = [];
  for (let idx = 0; idx < studentNames.length; idx++) {
    const [sName, pName, phone, gender] = studentNames[idx];
    const batch = batchIds[idx % batchIds.length];
    const enrollId = `YCA-2026-${String(idx + 1).padStart(4, '0')}`;

    let studentUserId = null;
    let parentUserId = null;
    // Create dedicated portal demo logins for the first student & parent (and student 2)
    if (idx === 0) {
      studentUserId = await createUser({
        tenantId: t1Id,
        branchId: batch.branchId,
        name: sName,
        email: 'student@yuvaacademy.in',
        phone,
        designation: 'Student - ' + batch.name,
        roleId: t1Roles.student,
      });
      parentUserId = await createUser({
        tenantId: t1Id,
        branchId: batch.branchId,
        name: pName,
        email: 'parent@yuvaacademy.in',
        phone,
        designation: 'Parent of Aarav Shah',
        roleId: t1Roles.parent,
      });
    } else if (idx === 1) {
      // Second child linked to same demo parent so parent switcher works too!
      const pRow = await db.queryOne('SELECT id FROM users WHERE email = ?', ['parent@yuvaacademy.in']);
      parentUserId = pRow?.id || null;
    }

    const sRes = await db.query(
      `INSERT INTO students (tenant_id, user_id, branch_id, batch_id, course_id, enrollment_id, name, email, phone, dob, gender, address, school_name, admission_date, admission_mode, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '2010-06-15', ?, 'Navrangpura, Ahmedabad', 'Delhi Public School, Bopal', DATE_SUB(CURDATE(), INTERVAL ? DAY), ?, 'active')`,
      [
        t1Id,
        studentUserId,
        batch.branchId,
        batch.id,
        batch.courseId,
        enrollId,
        sName,
        `${sName.toLowerCase().replace(/\s+/g, '.')}@student.yuva.in`,
        phone,
        gender,
        120 - idx * 4,
        idx % 3 === 0 ? 'online' : 'walk_in',
      ]
    );
    const studentId = sRes.insertId;

    let parentId;
    if (idx === 1 && parentUserId) {
      const existingParent = await db.queryOne('SELECT id FROM parents WHERE user_id = ?', [parentUserId]);
      parentId = existingParent.id;
    } else {
      const pRes = await db.query(
        `INSERT INTO parents (tenant_id, user_id, name, phone, email, occupation, address, whatsapp_opt_in)
         VALUES (?, ?, ?, ?, ?, ?, 'Ahmedabad, Gujarat', 1)`,
        [
          t1Id,
          parentUserId,
          pName,
          phone,
          idx === 0 ? 'parent@yuvaacademy.in' : `${pName.toLowerCase().replace(/\s+/g, '.')}@gmail.com`,
          idx % 2 === 0 ? 'Business Owner' : 'Senior Engineer',
        ]
      );
      parentId = pRes.insertId;
    }

    await db.query(
      'INSERT INTO student_parents (student_id, parent_id, relationship, is_primary) VALUES (?, ?, ?, 1)',
      [studentId, parentId, 'father']
    );

    await db.query(
      `INSERT INTO student_history (tenant_id, student_id, event_type, title, description, actor_user_id)
       VALUES (?, ?, 'admission', 'Admission Confirmed', ?, ?)`,
      [t1Id, studentId, `Enrolled in ${batch.name} with Enrollment ID ${enrollId}`, receptionistId]
    );

    // Fee Account + 3 Installments + Payments
    const totalFee = batch.fee;
    const discount = idx % 5 === 0 ? 2000 : 0;
    const netFee = totalFee - discount;
    const instAmt = Math.round(netFee / 3);
    const instAmounts = [instAmt, instAmt, netFee - instAmt * 2];

    const paidRatio = idx % 4 === 0 ? 3 : idx % 4 === 1 ? 2 : idx % 4 === 2 ? 1 : 1;
    const isOverdue = idx % 4 === 3;
    const paidTotal = instAmounts.slice(0, paidRatio).reduce((a, b) => a + b, 0);
    const acctStatus = paidTotal >= netFee ? 'paid' : isOverdue ? 'overdue' : paidTotal > 0 ? 'partial' : 'unpaid';

    const sfaRes = await db.query(
      `INSERT INTO student_fee_accounts (tenant_id, student_id, fee_plan_id, total_fee, discount_amount, net_fee, paid_amount, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [t1Id, studentId, batch.fpId, totalFee, discount, netFee, paidTotal, acctStatus]
    );
    const sfaId = sfaRes.insertId;

    for (let i = 0; i < 3; i++) {
      const isPaidInst = i < paidRatio;
      const dueDateSql =
        i === 0
          ? 'DATE_SUB(CURDATE(), INTERVAL 90 DAY)'
          : i === 1
          ? isOverdue
            ? 'DATE_SUB(CURDATE(), INTERVAL 12 DAY)'
            : 'DATE_SUB(CURDATE(), INTERVAL 30 DAY)'
          : 'DATE_ADD(CURDATE(), INTERVAL 25 DAY)';
      const instStatus = isPaidInst ? 'paid' : isOverdue && i === 1 ? 'overdue' : 'pending';

      const fiRes = await db.query(
        `INSERT INTO fee_installments (tenant_id, student_fee_account_id, student_id, installment_no, title, amount, paid_amount, due_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ${dueDateSql}, ?)`,
        [t1Id, sfaId, studentId, i + 1, `Installment ${i + 1}`, instAmounts[i], isPaidInst ? instAmounts[i] : 0, instStatus]
      );

      if (isPaidInst) {
        const receiptNo = `RCPT-${2026000 + idx * 10 + i + 1}`;
        const monthsAgo = i === 0 ? 3 - (idx % 2) : idx % 2;
        await db.query(
          `INSERT INTO fee_payments (tenant_id, student_id, student_fee_account_id, installment_id, receipt_no, amount, payment_method, transaction_ref, upi_vpa, verification_status, verified_by, verified_at, paid_at, notes, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', ?, NOW(), DATE_SUB(NOW(), INTERVAL ? MONTH), 'Installment payment', ?)`,
          [
            t1Id,
            studentId,
            sfaId,
            fiRes.insertId,
            receiptNo,
            instAmounts[i],
            i % 2 === 0 ? 'upi' : 'razorpay',
            `UTR${Date.now().toString().slice(-6)}${idx}${i}`,
            'parent@okicici',
            accountantId,
            monthsAgo,
            accountantId,
          ]
        );
      }
    }

    // Pending UPI verification sample for idx === 2
    if (idx === 2) {
      await db.query(
        `INSERT INTO fee_payments (tenant_id, student_id, student_fee_account_id, installment_id, receipt_no, amount, payment_method, transaction_ref, upi_vpa, verification_status, paid_at, notes)
         VALUES (?, ?, ?, NULL, 'RCPT-PENDING-001', 6000.00, 'upi', 'UTR419882776109', 'sanjay.verma@okaxis', 'pending_verification', NOW(), 'Parent submitted UPI UTR via Parent Portal')`,
        [t1Id, studentId, sfaId]
      );
    }

    createdStudents.push({ id: studentId, name: sName, batchId: batch.id, parentId, parentName: pName, phone });
  }

  // Tenant 2 sample student for isolation tests
  const t2Batch = await db.queryOne('SELECT id, course_id FROM batches WHERE tenant_id = ? LIMIT 1', [t2Id]);
  await db.query(
    `INSERT INTO students (tenant_id, branch_id, batch_id, course_id, enrollment_id, name, email, phone, admission_date, status)
     VALUES (?, ?, ?, ?, 'APX-2026-0001', 'Raghav Shekhawat', 'raghav@apexscience.in', '+91-9829099887', CURDATE(), 'active')`,
    [t2Id, t2BranchId, t2Batch.id, t2Batch.course_id]
  );

  // Expenses
  await db.query(
    `INSERT INTO expenses (tenant_id, branch_id, category, title, amount, expense_date, payment_mode, notes, recorded_by)
     VALUES
     (?, ?, 'Rent', 'Navrangpura Campus Monthly Rent', 65000.00, DATE_SUB(CURDATE(), INTERVAL 10 DAY), 'bank_transfer', 'May 2026 lease payment', ?),
     (?, ?, 'Printing', 'Printed JEE & Foundation Modules', 18500.00, DATE_SUB(CURDATE(), INTERVAL 6 DAY), 'upi', '450 booklets printed', ?),
     (?, ?, 'Marketing', 'Instagram & Local Admission Campaign', 12000.00, DATE_SUB(CURDATE(), INTERVAL 3 DAY), 'card', 'Meta Ads lead campaign', ?)`,
    [t1Id, b1Id, accountantId, t1Id, b1Id, accountantId, t1Id, b1Id, accountantId]
  );

  // Leave requests
  await db.query(
    `INSERT INTO leave_requests (tenant_id, student_id, requester_name, requester_type, from_date, to_date, reason, status)
     VALUES
     (?, ?, 'Aarav Shah', 'student', DATE_ADD(CURDATE(), INTERVAL 2 DAY), DATE_ADD(CURDATE(), INTERVAL 3 DAY), 'Family wedding out of station', 'pending'),
     (?, ?, 'Ms. Neha Singh', 'staff', DATE_ADD(CURDATE(), INTERVAL 5 DAY), DATE_ADD(CURDATE(), INTERVAL 5 DAY), 'Personal medical checkup', 'pending'),
     (?, ?, 'Diya Patel', 'student', DATE_SUB(CURDATE(), INTERVAL 4 DAY), DATE_SUB(CURDATE(), INTERVAL 3 DAY), 'Viral fever', 'approved')`,
    [t1Id, createdStudents[0].id, t1Id, null, t1Id, createdStudents[1].id]
  );

  // =====================================
  // 6. ATTENDANCE RECORDS (Last 18 days)
  // =====================================
  for (let dayOffset = 18; dayOffset >= 0; dayOffset--) {
    if (dayOffset % 7 === 0) continue; // skip Sunday
    for (let sIdx = 0; sIdx < createdStudents.length; sIdx++) {
      const st = createdStudents[sIdx];
      const mod = (dayOffset + sIdx) % 13;
      const attStatus = mod === 0 ? 'absent' : mod === 6 ? 'leave' : mod === 9 ? 'late' : 'present';
      await db.query(
        `INSERT INTO attendance_records (tenant_id, batch_id, student_id, attendance_date, status, marked_by, parent_notified)
         VALUES (?, ?, ?, DATE_SUB(CURDATE(), INTERVAL ? DAY), ?, ?, ?)`,
        [t1Id, st.batchId, st.id, dayOffset, attStatus, riaId, attStatus === 'absent' ? 1 : 0]
      );
    }
  }

  // =====================================
  // 7. EXAMS, MARKS & COMPUTED RANKS
  // =====================================
  const examTitles = [
    { title: 'Unit Test 1 - Algebra & Mechanics', type: 'unit_test', daysAgo: 75 },
    { title: 'Mid Term Assessment', type: 'mid_term', daysAgo: 40 },
    { title: 'Pre-Board Evaluation Test', type: 'mock_test', daysAgo: 12 },
  ];

  for (const ex of examTitles) {
    const exRes = await db.query(
      `INSERT INTO exams (tenant_id, batch_id, course_id, title, exam_type, exam_date, status, created_by)
       VALUES (?, ?, ?, ?, ?, DATE_SUB(CURDATE(), INTERVAL ? DAY), 'published', ?)`,
      [t1Id, batchIds[2].id, c10Res.insertId, ex.title, ex.type, ex.daysAgo, riaId]
    );
    const examId = exRes.insertId;

    const subjNames = ['Mathematics', 'Science', 'English'];
    const subjIds = [];
    for (const sName of subjNames) {
      const esRes = await db.query(
        `INSERT INTO exam_subjects (tenant_id, exam_id, subject_name, max_marks, passing_marks)
         VALUES (?, ?, ?, 100, 35)`,
        [t1Id, examId, sName]
      );
      subjIds.push(esRes.insertId);
    }

    // Score all students in batch or top 12 students so rank card PDF is super rich
    const examStudents = createdStudents.slice(0, 12);
    const totals = [];
    for (let sIdx = 0; sIdx < examStudents.length; sIdx++) {
      const st = examStudents[sIdx];
      let total = 0;
      let failedAny = false;
      for (let j = 0; j < subjIds.length; j++) {
        const base = sIdx === 10 ? 29 : 68 + ((sIdx * 7 + j * 5 + ex.daysAgo) % 29);
        const marks = Math.min(99, base);
        if (marks < 35) failedAny = true;
        total += marks;
        await db.query(
          `INSERT INTO exam_marks (tenant_id, exam_id, exam_subject_id, student_id, marks_obtained, is_absent, entered_by)
           VALUES (?, ?, ?, ?, ?, 0, ?)`,
          [t1Id, examId, subjIds[j], st.id, marks, riaId]
        );
      }
      const pct = Number(((total / 300) * 100).toFixed(2));
      const grade = pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B+' : pct >= 60 ? 'B' : pct >= 35 ? 'C' : 'F';
      totals.push({
        studentId: st.id,
        total,
        pct,
        grade,
        status: failedAny ? 'fail' : 'pass',
      });
    }

    totals.sort((a, b) => b.total - a.total);
    for (let r = 0; r < totals.length; r++) {
      const row = totals[r];
      await db.query(
        `INSERT INTO exam_results (tenant_id, exam_id, student_id, total_marks, max_total_marks, percentage, grade, rank_in_exam, result_status, published_at)
         VALUES (?, ?, ?, ?, 300, ?, ?, ?, ?, NOW())`,
        [t1Id, examId, row.studentId, row.total, row.pct, row.grade, r + 1, row.status]
      );
    }
  }

  // =====================================
  // 8. ENQUIRIES & PARENT VISITS
  // =====================================
  const enq1 = (
    await db.query(
      `INSERT INTO enquiries (tenant_id, branch_id, course_id, student_name, parent_name, phone, email, source, status, assigned_to, follow_up_date, notes)
       VALUES (?, ?, ?, 'Reyansh Malhotra', 'Deepak Malhotra', '+91-9898123456', 'deepak.m@gmail.com', 'website', 'visit_scheduled', ?, DATE_ADD(CURDATE(), INTERVAL 1 DAY), 'Interested in Class 10A Maths Foundation batch')`,
      [t1Id, b1Id, c10Res.insertId, receptionistId]
    )
  ).insertId;

  await db.query(
    `INSERT INTO enquiries (tenant_id, branch_id, course_id, student_name, parent_name, phone, source, status, assigned_to, follow_up_date, notes, instagram_username)
     VALUES
     (?, ?, ?, 'Zoya Khan', 'Imran Khan', '+91-9898765432', 'instagram', 'new', ?, CURDATE(), 'Commented FEES on JEE Reels post', '@zoya_studies'),
     (?, ?, ?, 'Parth Trivedi', 'Nilesh Trivedi', '+91-9898445566', 'walk_in', 'demo_attended', ?, DATE_ADD(CURDATE(), INTERVAL 2 DAY), 'Attended Ms. Ria Sharma demo lecture, very positive', NULL)`,
    [t1Id, b1Id, c11Res.insertId, receptionistId, t1Id, b1Id, c10Res.insertId, receptionistId]
  );

  await db.query(
    `INSERT INTO parent_visits (tenant_id, branch_id, enquiry_id, student_id, parent_name, student_name, phone, visit_date, purpose, counselor_user_id, outcome, follow_up_date, status, notes)
     VALUES
     (?, ?, ?, NULL, 'Deepak Malhotra', 'Reyansh Malhotra', '+91-9898123456', DATE_ADD(NOW(), INTERVAL 1 DAY), 'Admission Counseling & Demo Class Tour', ?, 'Scheduled for 5 PM campus visit', DATE_ADD(CURDATE(), INTERVAL 1 DAY), 'scheduled', 'Father requested scholarship test details'),
     (?, ?, NULL, ?, 'Ramesh Shah', 'Aarav Shah', '+91-9825010001', DATE_SUB(NOW(), INTERVAL 2 DAY), 'Monthly Performance Review with Faculty', ?, 'Parent satisfied with 92% score; discussed Olympiad prep', DATE_ADD(CURDATE(), INTERVAL 15 DAY), 'completed', 'Recommended extra practice sheet')`,
    [t1Id, b1Id, enq1, receptionistId, t1Id, b1Id, createdStudents[0].id, riaId]
  );

  // =====================================
  // 9. NOTICES, COMM LOGS, AUTOMATION & INSTAGRAM
  // =====================================
  await db.query(
    `INSERT INTO notices (tenant_id, title, message, audience, channel, priority, sent_count, created_by)
     VALUES
     (?, 'Pre-Board Results & Rank Cards Published', 'Dear Parents, Pre-Board Evaluation Test results and downloadable Rank Card PDFs are now live on your Parent Dashboard.', 'all_parents', 'all', 'important', 24, ?),
     (?, 'Sunday Doubt Clearing Marathon (Class 10 & 12)', 'Special Mathematics & Physics doubt clinic this Sunday from 9:00 AM to 12:30 PM at Navrangpura Campus.', 'all_students', 'whatsapp', 'normal', 24, ?)`,
    [t1Id, owner1Id, t1Id, riaId]
  );

  await db.query(
    `INSERT INTO communication_logs (tenant_id, recipient_type, recipient_id, recipient_name, recipient_phone, channel, direction, subject, message, call_duration_sec, call_outcome, status, created_by)
     VALUES
     (?, 'parent', ?, 'Ramesh Shah', '+91-9825010001', 'whatsapp', 'outbound', 'Pre-Board Rank Card', 'Namaste Ramesh ji! Aarav Shah has secured Rank #1 in Pre-Board Evaluation Test with 93.3%. Download rank card from Parent Portal.', NULL, NULL, 'delivered', ?),
     (?, 'parent', ?, 'Ramesh Shah', '+91-9825010001', 'call', 'outbound', 'Monthly Academic Call', 'Discussed Aarav attendance (94%) and upcoming Olympiad batch registration.', 245, 'Positive - Interested in Olympiad', 'logged', ?),
     (?, 'parent', ?, 'Subramanian Iyer', '+91-9825010004', 'sms', 'outbound', 'Fee Reminder', 'Reminder: Installment 2 of Rs 12,000 is overdue for Ananya Iyer. Pay seamlessly via UPI on Parent Portal.', NULL, NULL, 'sent', ?)`,
    [
      t1Id, createdStudents[0].parentId, riaId,
      t1Id, createdStudents[0].parentId, riaId,
      t1Id, createdStudents[3].parentId, accountantId,
    ]
  );

  // Notifications for demo users
  await db.query(
    `INSERT INTO notifications (tenant_id, user_id, title, body, category, link)
     VALUES
     (?, ?, 'New Online UPI Payment Pending Verification', 'Parent of Kabir Verma submitted UTR419882776109 for Rs 6,000.', 'fees', '/fees'),
     (?, ?, 'Instagram Lead Auto-Captured', 'New lead @zoya_studies auto-replied and added to Enquiries.', 'automation', '/communication'),
     (?, ?, 'Rank Card Ready for Aarav Shah', 'Aarav scored 93.3% (Rank #1) in Pre-Board Evaluation Test.', 'results', '/parent-portal')`,
    [t1Id, owner1Id, t1Id, owner1Id, t1Id, createdStudents[0].parentId ? (await db.queryOne('SELECT id FROM users WHERE email = ?', ['parent@yuvaacademy.in'])).id : owner1Id]
  );

  // Automation Workflows
  const wf1 = (
    await db.query(
      `INSERT INTO automation_workflows (tenant_id, name, trigger_event, action_type, template_message, is_active, runs_count, last_run_at)
       VALUES (?, 'Instant Absent Alert to Parents', 'student_absent', 'send_whatsapp', 'Namaste {{parent_name}}, {{student_name}} was marked ABSENT today ({{date}}) in {{batch_name}}. Please contact office if unscheduled.', 1, 42, NOW())`,
      [t1Id]
    )
  ).insertId;

  await db.query(
    `INSERT INTO automation_workflows (tenant_id, name, trigger_event, action_type, template_message, is_active, runs_count, last_run_at)
     VALUES
     (?, 'Website Enquiry Welcome & Brochure', 'enquiry_created', 'send_whatsapp', 'Welcome to Yuva Career Academy! Thank you {{student_name}} for your enquiry. Our counselor will call you within 15 minutes.', 1, 28, NOW()),
     (?, 'Overdue Fee Installment Reminder', 'fee_overdue', 'send_sms', 'Dear {{parent_name}}, fee installment of Rs {{amount}} for {{student_name}} is due. Pay instantly via UPI on Parent Portal.', 1, 19, NOW()),
     (?, 'Exam Result & Rank Card Alert', 'exam_published', 'send_whatsapp', 'Congratulations! {{exam_title}} result is published. {{student_name}} scored {{percentage}}% (Rank #{{rank}}). Download PDF in Parent Portal.', 1, 12, NOW())`,
    [t1Id, t1Id, t1Id]
  );

  await db.query(
    `INSERT INTO automation_logs (tenant_id, workflow_id, trigger_event, payload_json, status, result_summary)
     VALUES (?, ?, 'student_absent', ?, 'success', 'Dispatched absent alert via WhatsApp sandbox to parent phone')`,
    [t1Id, wf1, JSON.stringify({ student: 'Kabir Verma', batch: 'Class 10A - Mathematics' })]
  );

  // Instagram Auto Comment Rules & Logs
  const igRule1 = (
    await db.query(
      `INSERT INTO instagram_rules (tenant_id, keyword, match_type, reply_template, auto_capture_lead, send_dm_link, is_active, triggers_count)
       VALUES (?, 'FEE', 'contains', 'Hi {{username}}! Thanks for reaching out to Yuva Career Academy. We have sent our 2026 Fee Structure & Scholarship details to your DM! Apply online: /apply/yuva-career-academy', 1, 1, 1, 18)`,
      [t1Id]
    )
  ).insertId;

  await db.query(
    `INSERT INTO instagram_rules (tenant_id, keyword, match_type, reply_template, auto_capture_lead, send_dm_link, is_active, triggers_count)
     VALUES
     (?, 'ADMISSION', 'contains', 'Hello {{username}}! Admissions for 2026-27 Foundation, JEE & NEET batches are open! Check your DM for free demo class booking.', 1, 1, 1, 24),
     (?, 'BATCH', 'contains', 'Hi {{username}}! Morning & Evening batches available at Navrangpura & Satellite. DM sent with timings!', 1, 1, 1, 11)`,
    [t1Id, t1Id]
  );

  await db.query(
    `INSERT INTO instagram_comment_logs (tenant_id, rule_id, instagram_username, post_title, comment_text, auto_reply_text, status)
     VALUES (?, ?, '@zoya_studies', 'JEE & Class 11 New Batch Reel', 'Please share FEE structure for Class 11 batch', 'Hi @zoya_studies! Thanks for reaching out to Yuva Career Academy. We have sent our 2026 Fee Structure & Scholarship details to your DM!', 'replied')`,
    [t1Id, igRule1]
  );

  // Report Exports
  await db.query(
    `INSERT INTO report_exports (tenant_id, title, report_type, format, file_size_label, generated_by)
     VALUES
     (?, 'Monthly Attendance Report', 'attendance', 'csv', '1.2 MB', ?),
     (?, 'Fee Collection Summary', 'fees', 'pdf', '980 KB', ?),
     (?, 'Batch Performance Report', 'batch_performance', 'csv', '1.5 MB', ?),
     (?, 'Exam Result Analysis', 'exams', 'pdf', '1.1 MB', ?),
     (?, 'Teacher Workload Report', 'teacher_workload', 'csv', '860 KB', ?)`,
    [t1Id, owner1Id, t1Id, accountantId, t1Id, riaId, t1Id, riaId, t1Id, owner1Id]
  );

  await seedAiTestSaasExtension();
  console.log('Full CoachingOS demo seed completed cleanly!');
}

if (require.main === module) {
  seedDemoData()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Demo seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seedDemoData };
