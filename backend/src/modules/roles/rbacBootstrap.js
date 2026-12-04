const SYSTEM_PERMISSIONS = [
  { slug: 'platform.tenants.manage', name: 'Manage All Institutes', module: 'platform', description: 'Create, suspend, activate coaching institutes' },
  { slug: 'platform.subscriptions.manage', name: 'Manage Subscriptions', module: 'platform', description: 'Manage SaaS plans and billing status' },
  { slug: 'institute.manage', name: 'Manage Institute Settings', module: 'institute', description: 'Edit institute profile and integrations' },
  { slug: 'branches.manage', name: 'Manage Branches', module: 'institute', description: 'Create and update branches and sessions' },
  { slug: 'users.manage', name: 'Manage Staff & Users', module: 'users', description: 'Invite and manage staff user accounts' },
  { slug: 'roles.manage', name: 'Manage Roles & Permissions', module: 'roles', description: 'Configure dynamic role permissions' },
  { slug: 'academics.view', name: 'View Academics & Batches', module: 'academics', description: 'View courses, batches, timetable, lesson plans' },
  { slug: 'academics.manage', name: 'Manage Academics & Batches', module: 'academics', description: 'Create/edit courses, batches, timetable, assignments, library' },
  { slug: 'admissions.view', name: 'View Enquiries & Visits', module: 'admissions', description: 'View enquiries and parent visits' },
  { slug: 'admissions.manage', name: 'Manage Admissions & Visits', module: 'admissions', description: 'Handle enquiries, parent visits, and confirm admissions' },
  { slug: 'students.view', name: 'View Students', module: 'students', description: 'View student profiles, parents, and history' },
  { slug: 'students.manage', name: 'Manage Students', module: 'students', description: 'Create/edit student records and documents' },
  { slug: 'fees.view', name: 'View Fees & Receipts', module: 'fees', description: 'View fee accounts, installments, and payments' },
  { slug: 'fees.manage', name: 'Manage Fees & Expenses', module: 'fees', description: 'Collect fees, verify UPI, create fee plans and expenses' },
  { slug: 'attendance.view', name: 'View Attendance', module: 'attendance', description: 'View daily and monthly attendance reports' },
  { slug: 'attendance.manage', name: 'Mark Attendance', module: 'attendance', description: 'Mark daily batch attendance and trigger absent alerts' },
  { slug: 'exams.view', name: 'View Exams & Results', module: 'exams', description: 'View exam schedules and published results' },
  { slug: 'exams.manage', name: 'Manage Exams & Marks', module: 'exams', description: 'Create exams, enter marks, calculate ranks and publish' },
  { slug: 'communication.view', name: 'View Notices & Logs', module: 'communication', description: 'View notices, WhatsApp/SMS and call logs' },
  { slug: 'communication.manage', name: 'Send Notices & Messages', module: 'communication', description: 'Send one-click notices, WhatsApp, SMS, and log calls' },
  { slug: 'automation.manage', name: 'Manage Automations & Instagram', module: 'automation', description: 'Configure workflows and Instagram auto comments' },
  { slug: 'analytics.view', name: 'View Reports & Analytics', module: 'analytics', description: 'View analytics dashboards and download exports' },
  { slug: 'portal.student', name: 'Student Portal Access', module: 'portal', description: 'Access student self-service portal' },
  { slug: 'portal.parent', name: 'Parent Portal Access', module: 'portal', description: 'Access parent child-monitoring portal' },
];

const TENANT_ROLE_TEMPLATES = [
  {
    slug: 'institute_owner',
    name: 'Institute Owner',
    description: 'Full control of coaching institute, branches, staff, finances, and automations',
    permissions: [
      'institute.manage', 'branches.manage', 'users.manage', 'roles.manage',
      'academics.view', 'academics.manage', 'admissions.view', 'admissions.manage',
      'students.view', 'students.manage', 'fees.view', 'fees.manage',
      'attendance.view', 'attendance.manage', 'exams.view', 'exams.manage',
      'communication.view', 'communication.manage', 'automation.manage', 'analytics.view',
    ],
  },
  {
    slug: 'branch_admin',
    name: 'Branch Admin',
    description: 'Manages branch operations, batches, staff, admissions, fees, and reports',
    permissions: [
      'branches.manage', 'users.manage',
      'academics.view', 'academics.manage', 'admissions.view', 'admissions.manage',
      'students.view', 'students.manage', 'fees.view', 'fees.manage',
      'attendance.view', 'attendance.manage', 'exams.view', 'exams.manage',
      'communication.view', 'communication.manage', 'automation.manage', 'analytics.view',
    ],
  },
  {
    slug: 'receptionist',
    name: 'Receptionist',
    description: 'Handles enquiries, parent visits, follow-ups, and new student admissions',
    permissions: [
      'academics.view', 'admissions.view', 'admissions.manage',
      'students.view', 'students.manage', 'fees.view',
      'attendance.view', 'communication.view', 'communication.manage', 'automation.manage',
    ],
  },
  {
    slug: 'teacher',
    name: 'Teacher',
    description: 'Marks daily attendance, manages lesson plans, assignments, and exam marks',
    permissions: [
      'academics.view', 'academics.manage', 'students.view',
      'attendance.view', 'attendance.manage', 'exams.view', 'exams.manage',
      'communication.view', 'communication.manage', 'analytics.view',
    ],
  },
  {
    slug: 'accountant',
    name: 'Accountant',
    description: 'Collects fees, verifies UPI/Razorpay payments, sends reminders, tracks expenses',
    permissions: [
      'academics.view', 'students.view', 'fees.view', 'fees.manage',
      'communication.view', 'communication.manage', 'analytics.view',
    ],
  },
  {
    slug: 'student',
    name: 'Student',
    description: 'Views own batches, timetable, attendance, fees, assignments, and results',
    permissions: ['academics.view', 'portal.student'],
  },
  {
    slug: 'parent',
    name: 'Parent',
    description: 'Monitors child attendance, fees/UPI payments, results, rank cards, and notices',
    permissions: ['academics.view', 'portal.parent'],
  },
];

async function ensureSystemPermissionsAndSuperAdminRole(db) {
  for (const perm of SYSTEM_PERMISSIONS) {
    await db.query(
      `INSERT INTO permissions (slug, name, module, description)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), module = VALUES(module), description = VALUES(description)`,
      [perm.slug, perm.name, perm.module, perm.description]
    );
  }

  let superRole = await db.queryOne(
    'SELECT id FROM roles WHERE tenant_id IS NULL AND slug = ?',
    ['super_admin']
  );

  if (!superRole) {
    const res = await db.query(
      'INSERT INTO roles (tenant_id, name, slug, description, is_system) VALUES (NULL, ?, ?, ?, 1)',
      ['Platform Super Admin', 'super_admin', 'Manages all SaaS coaching institutes and subscriptions']
    );
    superRole = { id: res.insertId };
  }

  const platPerms = await db.query(
    "SELECT id FROM permissions WHERE slug IN ('platform.tenants.manage', 'platform.subscriptions.manage')"
  );
  for (const p of platPerms) {
    await db.query(
      'INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)',
      [superRole.id, p.id]
    );
  }

  return superRole.id;
}

async function provisionTenantRoles(db, tenantId) {
  const allPerms = await db.query('SELECT id, slug FROM permissions');
  const permBySlug = new Map(allPerms.map((p) => [p.slug, p.id]));
  const roleMap = {};

  for (const tpl of TENANT_ROLE_TEMPLATES) {
    let existing = await db.queryOne(
      'SELECT id FROM roles WHERE tenant_id = ? AND slug = ?',
      [tenantId, tpl.slug]
    );
    if (!existing) {
      const res = await db.query(
        'INSERT INTO roles (tenant_id, name, slug, description, is_system) VALUES (?, ?, ?, ?, 1)',
        [tenantId, tpl.name, tpl.slug, tpl.description]
      );
      existing = { id: res.insertId };
    }
    roleMap[tpl.slug] = existing.id;

    for (const pSlug of tpl.permissions) {
      const permId = permBySlug.get(pSlug);
      if (permId) {
        await db.query(
          'INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)',
          [existing.id, permId]
        );
      }
    }
  }

  return roleMap;
}

module.exports = {
  SYSTEM_PERMISSIONS,
  TENANT_ROLE_TEMPLATES,
  ensureSystemPermissionsAndSuperAdminRole,
  provisionTenantRoles,
};
