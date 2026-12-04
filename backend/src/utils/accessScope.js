const db = require('../config/database');
const AppError = require('./AppError');

const STAFF_ROLE_SLUGS = [
  'super_admin',
  'institute_owner',
  'branch_admin',
  'receptionist',
  'teacher',
  'accountant',
];

const INSTITUTE_ADMIN_ROLES = ['super_admin', 'institute_owner', 'branch_admin'];

function isStaffUser(req) {
  return Boolean(req.user?.roles?.some((r) => STAFF_ROLE_SLUGS.includes(r)));
}

function isPortalOnlyUser(req) {
  return Boolean(req.user) && !isStaffUser(req);
}

function isTeacherOnly(req) {
  if (!req.user?.roles) return false;
  if (req.user.roles.some((r) => INSTITUTE_ADMIN_ROLES.includes(r))) return false;
  return req.user.roles.includes('teacher');
}

function requireStaff(req, _res, next) {
  if (!req.user) {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }
  if (!isStaffUser(req)) {
    return next(new AppError('Forbidden: staff privileges required', 403, 'FORBIDDEN_ROLE'));
  }
  next();
}

async function getTeacherBatchIds(req) {
  if (Array.isArray(req._teacherBatchIds)) return req._teacherBatchIds;
  const rows = await db.query(
    `SELECT DISTINCT batch_id FROM (
       SELECT id AS batch_id FROM batches WHERE tenant_id = ? AND teacher_user_id = ?
       UNION
       SELECT batch_id FROM timetable_slots WHERE tenant_id = ? AND teacher_user_id = ?
     ) assigned`,
    [req.tenantId, req.user.id, req.tenantId, req.user.id]
  );
  req._teacherBatchIds = rows.map((r) => Number(r.batch_id));
  return req._teacherBatchIds;
}

async function assertTeacherBatchAccess(req, batchId) {
  if (!isTeacherOnly(req)) return true;
  if (!batchId) return false;
  const allowedIds = await getTeacherBatchIds(req);
  if (!allowedIds.includes(Number(batchId))) {
    throw new AppError('Forbidden: you are not assigned to this batch', 403, 'FORBIDDEN_BATCH_SCOPE');
  }
  return true;
}

async function getAccessibleStudentIds(req) {
  if (!req.user || !req.tenantId) return [];
  if (req.user.roles.includes('student')) {
    const rows = await db.query('SELECT id FROM students WHERE user_id = ? AND tenant_id = ?', [
      req.user.id,
      req.tenantId,
    ]);
    return rows.map((r) => Number(r.id));
  }
  if (req.user.roles.includes('parent')) {
    const rows = await db.query(
      `SELECT DISTINCT sp.student_id
       FROM parents p
       JOIN student_parents sp ON sp.parent_id = p.id
       JOIN students s ON s.id = sp.student_id
       WHERE p.user_id = ? AND p.tenant_id = ? AND s.tenant_id = ?`,
      [req.user.id, req.tenantId, req.tenantId]
    );
    return rows.map((r) => Number(r.student_id));
  }
  return [];
}

module.exports = {
  STAFF_ROLE_SLUGS,
  INSTITUTE_ADMIN_ROLES,
  isStaffUser,
  isPortalOnlyUser,
  isTeacherOnly,
  requireStaff,
  getTeacherBatchIds,
  assertTeacherBatchAccess,
  getAccessibleStudentIds,
};
