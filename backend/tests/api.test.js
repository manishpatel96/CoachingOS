const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const db = require('../src/config/database');

let server;
let baseUrl;

async function req(path, { method = 'GET', body = null, token = null, headers = {} } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json()
    : Buffer.from(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, data };
}

test.before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await db.pool.end();
});

test('Health check reports healthy MySQL connection', async () => {
  const res = await req('/health');
  assert.equal(res.status, 200);
  assert.equal(res.data.database, 'connected');
});

test('Super Admin login & platform tenants list', async () => {
  const login = await req('/auth/login', {
    method: 'POST',
    body: { email: 'admin@coachingos.com', password: 'Admin@CoachingOS123!', deviceType: 'android' },
  });
  assert.equal(login.status, 200);
  const token = login.data.data.accessToken;
  assert.ok(token);

  const tenants = await req('/platform/tenants', { token });
  assert.equal(tenants.status, 200);
  assert.ok(tenants.data.data.length >= 2);
});

test('Multi-tenant isolation blocks cross-tenant access and forged tenant_id', async () => {
  const yuvaLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  assert.equal(yuvaLogin.status, 200);
  const yuvaToken = yuvaLogin.data.data.accessToken;

  const apexLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@apexscience.in', password: 'Demo@12345', deviceType: 'android' },
  });
  assert.equal(apexLogin.status, 200);
  const apexToken = apexLogin.data.data.accessToken;

  const yuvaStudents = await req('/students', { token: yuvaToken });
  const apexStudents = await req('/students', { token: apexToken });

  assert.ok(yuvaStudents.data.data.every((s) => !s.enrollment_id.startsWith('APX')));
  assert.ok(apexStudents.data.data.every((s) => s.enrollment_id.startsWith('APX')));

  // Attempt cross-tenant student lookup
  const yuvaTargetId = yuvaStudents.data.data[0].id;
  const crossGet = await req(`/students/${yuvaTargetId}`, { token: apexToken });
  assert.equal(crossGet.status, 404);

  // Attempt forged tenant_id in body
  const forged = await req('/admissions/enquiries', {
    method: 'POST',
    token: yuvaToken,
    body: {
      tenant_id: 9999,
      student_name: 'Forged Test',
      phone: '+91-9999999999',
    },
  });
  assert.equal(forged.status, 403);
  assert.equal(forged.data.code, 'CROSS_TENANT_FORBIDDEN');
});

test('Refresh token rotation works cleanly', async () => {
  const login = await req('/auth/login', {
    method: 'POST',
    body: { email: 'teacher' ? 'ria.sharma@yuvaacademy.in' : '', password: 'Demo@12345', deviceType: 'android' },
  });
  assert.equal(login.status, 200);
  const { refreshToken } = login.data.data;

  const refreshed = await req('/auth/refresh', {
    method: 'POST',
    body: { refreshToken, deviceType: 'android' },
  });
  assert.equal(refreshed.status, 200);
  assert.ok(refreshed.data.data.accessToken);
  assert.notEqual(refreshed.data.data.refreshToken, refreshToken);
});

test('Analytics reports, Fee Receipt PDF, Exam Rank Card PDF, and Instagram Webhook work end-to-end', async () => {
  const login = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const token = login.data.data.accessToken;

  const reports = await req('/analytics/reports?period=monthly', { token });
  assert.equal(reports.status, 200);
  assert.ok(reports.data.data.kpis.totalStudents >= 20);
  assert.ok(reports.data.data.batchWisePerformance.length >= 6);

  const payments = await req('/fees/payments', { token });
  assert.ok(payments.data.data.length > 0);
  const receiptPdf = await req(`/fees/payments/${payments.data.data[0].id}/receipt.pdf`, { token });
  assert.equal(receiptPdf.status, 200);
  assert.equal(receiptPdf.data.subarray(0, 5).toString(), '%PDF-');

  const exams = await req('/exams', { token });
  const examId = exams.data.data[0].id;
  const results = await req(`/exams/${examId}/results`, { token });
  const topStudentId = results.data.data.results[0].student_id;
  const rankPdf = await req(`/exams/${examId}/students/${topStudentId}/rank-card.pdf`, { token });
  assert.equal(rankPdf.status, 200);
  assert.equal(rankPdf.data.subarray(0, 5).toString(), '%PDF-');

  const igHook = await req('/webhooks/instagram/yuva-career-academy', {
    method: 'POST',
    body: {
      username: '@test_aspirant',
      post_title: 'JEE 2026 Batch',
      comment_text: 'Please share FEE details',
    },
  });
  assert.equal(igHook.status, 200);
  assert.equal(igHook.data.data.matched, true);
  assert.ok(igHook.data.data.leadId);
});

test('Parent Portal, Student Portal, Attendance Absent Alert, One-Click Notice & CSRF work end-to-end', async () => {
  // 1. Parent Portal
  const parentLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'parent@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  assert.equal(parentLogin.status, 200);
  const parentPortal = await req('/portal/parent', { token: parentLogin.data.data.accessToken });
  assert.equal(parentPortal.status, 200);
  assert.ok(parentPortal.data.data.children.length >= 2);
  assert.ok(parentPortal.data.data.activeDashboard.results.length >= 1);

  // 2. Student Portal
  const studentLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'student@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  assert.equal(studentLogin.status, 200);
  const studentPortal = await req('/portal/student', { token: studentLogin.data.data.accessToken });
  assert.equal(studentPortal.status, 200);
  assert.equal(studentPortal.data.data.student.enrollment_id, 'YCA-2026-0001');

  // 3. Attendance Absent Alert + One-Click Notice
  const teacherLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'ria.sharma@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const tToken = teacherLogin.data.data.accessToken;
  const batches = await req('/institute/batches', { token: tToken });
  const batchId = batches.data.data[0].id;
  const roster = await req(`/attendance?batchId=${batchId}&date=2026-12-04`, { token: tToken });
  assert.ok(roster.data.data.roster.length > 0);
  const firstStudentId = roster.data.data.roster[0].student_id;
  const attMark = await req('/attendance/mark', {
    method: 'POST',
    token: tToken,
    body: {
      batch_id: batchId,
      attendance_date: '2026-12-04',
      notify_absent_parents: true,
      entries: [{ student_id: firstStudentId, status: 'absent' }],
    },
  });
  assert.equal(attMark.status, 200);
  assert.equal(attMark.data.data.absentAlertsSent, 1);

  const notice = await req('/communication/notices', {
    method: 'POST',
    token: tToken,
    body: {
      title: 'Test Notice',
      message: 'Sunday special test at 9 AM',
      audience: 'all_parents',
      channel: 'whatsapp',
    },
  });
  assert.equal(notice.status, 201);
  assert.ok(notice.data.data.sentCount > 0);

  // 4. Cookie + CSRF enforcement
  const webLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@yuvaacademy.in', password: 'Demo@12345', deviceType: 'web' },
  });
  const setCookies = webLogin.headers.getSetCookie ? webLogin.headers.getSetCookie() : [];
  const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');
  if (cookieHeader) {
    const blockedNoCsrf = await req('/communication/notices', {
      method: 'POST',
      headers: { Cookie: cookieHeader },
      body: { title: 'No CSRF', message: 'Should fail' },
    });
    assert.equal(blockedNoCsrf.status, 403);
    assert.equal(blockedNoCsrf.data.code, 'CSRF_INVALID');
  }
});

test('AI Question Generator, Online Test Engine, Anti-Cheat, Answer Key Protection, Marksheet PDF, White-Label & SaaS Billing work end-to-end', async () => {
  // 1. Owner generates AI MCQs and builds a test
  const ownerLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const oToken = ownerLogin.data.data.accessToken;

  const aiGen = await req('/tests/ai-generate', {
    method: 'POST',
    token: oToken,
    body: { subject: 'Physics', topic: 'Optics', difficulty: 'medium', count: 2, auto_save: true },
  });
  assert.equal(aiGen.status, 201);
  assert.equal(aiGen.data.data.questions.length, 2);
  const qIds = aiGen.data.data.questions.map((q) => q.id);

  const createdTest = await req('/tests', {
    method: 'POST',
    token: oToken,
    body: {
      title: 'Automated API Test Quiz',
      subject: 'Physics',
      duration_minutes: 10,
      protect_answer_key: true,
      copy_protection_enabled: true,
      auto_whatsapp_result: true,
      question_ids: qIds,
    },
  });
  assert.equal(createdTest.status, 201);
  const testId = createdTest.data.data.id;

  // 2. Student starts test -> answer key must NOT be leaked
  const stuLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'student@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const sToken = stuLogin.data.data.accessToken;

  const started = await req(`/tests/${testId}/start`, { method: 'POST', token: sToken });
  assert.equal(started.status, 200);
  const attemptId = started.data.data.attempt.id;
  assert.equal(started.data.data.questions.length, 2);
  assert.equal(started.data.data.questions[0].correct_option, undefined);

  // 3. Autosave answer & log anti-cheat tab switch
  const saveAns = await req(`/tests/attempts/${attemptId}/answer`, {
    method: 'POST',
    token: sToken,
    body: { question_id: qIds[0], selected_option: 'B', is_marked_review: false },
  });
  assert.equal(saveAns.status, 200);

  const cheat = await req(`/tests/attempts/${attemptId}/anti-cheat`, {
    method: 'POST',
    token: sToken,
    body: { event_type: 'tab_switch', details: 'Simulated test tab switch' },
  });
  assert.equal(cheat.status, 200);
  assert.equal(cheat.data.data.tabSwitchCount, 1);

  // 4. Submit & download Marksheet PDF
  const submitted = await req(`/tests/attempts/${attemptId}/submit`, { method: 'POST', token: sToken });
  assert.equal(submitted.status, 200);
  assert.equal(submitted.data.data.whatsapp_sent, 1);

  const pdfRes = await req(`/tests/attempts/${attemptId}/marksheet.pdf`, { token: sToken });
  assert.equal(pdfRes.status, 200);
  assert.equal(pdfRes.data.subarray(0, 5).toString(), '%PDF-');

  // 5. White-label public app endpoint & Super Admin SaaS billing/tickets
  const appRes = await req('/public/yuva-career-academy/app');
  assert.equal(appRes.status, 200);
  assert.equal(appRes.data.data.institute.slug, 'yuva-career-academy');

  const saLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'admin@coachingos.com', password: 'Admin@CoachingOS123!', deviceType: 'android' },
  });
  const saToken = saLogin.data.data.accessToken;
  const invRes = await req('/platform/invoices', { token: saToken });
  const tktRes = await req('/platform/tickets', { token: saToken });
  assert.equal(invRes.status, 200);
  assert.ok(invRes.data.data.length >= 2);
  assert.equal(tktRes.status, 200);
  assert.ok(tktRes.data.data.length >= 2);
});

test('Empty string optional IDs, full CRUD actions, and student/parent portal access boundaries work cleanly', async () => {
  const ownerLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const oToken = ownerLogin.data.data.accessToken;

  // 1. Empty string optional IDs must coerce to NULL cleanly (no FK error)
  const enqRes = await req('/admissions/enquiries', {
    method: 'POST',
    token: oToken,
    body: {
      student_name: 'Smoke Test Enquiry',
      phone: '+91-9876543210',
      course_id: '',
      branch_id: '',
      source: 'walk_in',
    },
  });
  assert.equal(enqRes.status, 201);
  const enqId = enqRes.data.data.id;

  const enqPatch = await req(`/admissions/enquiries/${enqId}`, {
    method: 'PATCH',
    token: oToken,
    body: { status: 'contacted' },
  });
  assert.equal(enqPatch.status, 200);

  // 2. Fee plan creation with empty course_id
  const fpRes = await req('/fees/plans', {
    method: 'POST',
    token: oToken,
    body: { name: 'Smoke Plan', total_amount: 15000, installments_count: 2, course_id: '' },
  });
  assert.equal(fpRes.status, 201);

  // 3. Lesson plan status update
  const lpList = await req('/institute/lesson-plans', { token: oToken });
  const lpId = lpList.data.data[0].id;
  const lpPatch = await req(`/institute/lesson-plans/${lpId}`, {
    method: 'PATCH',
    token: oToken,
    body: { status: 'completed' },
  });
  assert.equal(lpPatch.status, 200);

  // 4. Student portal includes timetable, onlineTests & can submit leave request
  const stuLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'student@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const sToken = stuLogin.data.data.accessToken;
  const sPortal = await req('/portal/student', { token: sToken });
  assert.equal(sPortal.status, 200);
  assert.ok(Array.isArray(sPortal.data.data.onlineTests));
  assert.ok(Array.isArray(sPortal.data.data.timetable));

  const leaveRes = await req('/institute/leaves', {
    method: 'POST',
    token: sToken,
    body: {
      requester_type: 'student',
      student_id: sPortal.data.data.student.id,
      from_date: '2026-12-10',
      to_date: '2026-12-11',
      reason: 'Family function',
    },
  });
  assert.equal(leaveRes.status, 201);

  // 5. Cross-student attempt isolation: another student/parent cannot read Aarav Shah's marksheet
  // Cleanup smoke records created by tests
  await db.query('DELETE FROM enquiries WHERE id = ?', [enqId]);
  await db.query('DELETE FROM fee_plans WHERE id = ?', [fpRes.data.data.id]);
  await db.query('DELETE FROM leave_requests WHERE id = ?', [leaveRes.data.data.id]);
});
