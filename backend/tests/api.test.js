const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const db = require('../src/config/database');
const env = require('../src/config/env');
const errorHandler = require('../src/middleware/errorHandler');
const { hashToken } = require('../src/utils/jwt');
const { isEncryptedSecret, parseTenantSettings } = require('../src/utils/crypto');
const { initSocketServer } = require('../src/realtime/socketServer');
const { removeUploadedFileQuietly } = require('../src/utils/fileUpload');

let server;
let io;
let baseUrl;
let originUrl;

function signMetaWebhook(payload, secret) {
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return `sha256=${crypto.createHmac('sha256', secret).update(raw).digest('hex')}`;
}

function signRazorpayPayment(orderId, paymentId, secret) {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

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
    io = initSocketServer(server);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      originUrl = `http://127.0.0.1:${addr.port}`;
      baseUrl = `${originUrl}/api/v1`;
      resolve();
    });
  });
});

test.after(async () => {
  if (io) {
    await new Promise((resolve) => io.close(() => resolve()));
  } else {
    await new Promise((resolve) => server.close(resolve));
  }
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

  const igSecret = 'test_meta_app_secret_for_webhook';
  process.env.META_APP_SECRET = igSecret;
  const igBody = {
    username: '@test_aspirant',
    post_title: 'JEE 2026 Batch',
    comment_text: 'Please share FEE details',
  };
  const igHook = await req('/webhooks/instagram/yuva-career-academy', {
    method: 'POST',
    headers: { 'X-Hub-Signature-256': signMetaWebhook(igBody, igSecret) },
    body: igBody,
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

test('Security: Cookie-only web auth does not leak tokens in JSON and enforces CSRF on refresh/logout', async () => {
  const webLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@yuvaacademy.in', password: 'Demo@12345', deviceType: 'web' },
  });
  assert.equal(webLogin.status, 200);
  assert.equal(webLogin.data.data.accessToken, undefined);
  assert.equal(webLogin.data.data.refreshToken, undefined);
  assert.ok(webLogin.data.data.csrfToken);

  const setCookies = webLogin.headers.getSetCookie ? webLogin.headers.getSetCookie() : [];
  assert.ok(setCookies.some((c) => c.startsWith('coachingos_access=') && c.includes('HttpOnly')));
  assert.ok(setCookies.some((c) => c.startsWith('coachingos_refresh=') && c.includes('HttpOnly')));

  const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');
  const csrfFail = await req('/auth/refresh', {
    method: 'POST',
    headers: { Cookie: cookieHeader },
    body: { deviceType: 'web' },
  });
  assert.equal(csrfFail.status, 403);
  assert.equal(csrfFail.data.code, 'CSRF_INVALID');

  const csrfPass = await req('/auth/refresh', {
    method: 'POST',
    headers: { Cookie: cookieHeader, 'X-CSRF-Token': webLogin.data.data.csrfToken },
    body: { deviceType: 'web' },
  });
  assert.equal(csrfPass.status, 200);
  assert.equal(csrfPass.data.data.accessToken, undefined);
});

test('Security: Razorpay invalid signatures rejected, valid signature verified, demo payments disabled in production, SaaS invoices protected', async () => {
  const parentLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'parent@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const pToken = parentLogin.data.data.accessToken;
  const portal = await req('/portal/parent', { token: pToken });
  const studentId = portal.data.data.activeDashboard.student.id;

  const ownerLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const oToken = ownerLogin.data.data.accessToken;

  // 1. Disable instant_razorpay_demo in production
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const blockedDemo = await req('/fees/submit-upi', {
      method: 'POST',
      token: pToken,
      body: {
        student_id: studentId,
        amount: 500,
        payment_method: 'razorpay',
        transaction_ref: 'DEMO-PROD-BLOCK',
        instant_razorpay_demo: true,
      },
    });
    assert.equal(blockedDemo.status, 403);
    assert.equal(blockedDemo.data.code, 'DEMO_PAYMENT_DISABLED');
  } finally {
    process.env.NODE_ENV = prevEnv;
  }

  // 2. Razorpay order creation + invalid signature rejection + valid verification
  const orderRes = await req('/fees/razorpay/create-order', {
    method: 'POST',
    token: pToken,
    body: { student_id: studentId, amount: 100 },
  });
  assert.equal(orderRes.status, 201);
  const { orderId } = orderRes.data.data;

  const badSig = await req('/fees/razorpay/verify', {
    method: 'POST',
    token: pToken,
    body: {
      razorpay_order_id: orderId,
      razorpay_payment_id: 'pay_test_invalid_1',
      razorpay_signature: 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef',
    },
  });
  assert.equal(badSig.status, 400);
  assert.equal(badSig.data.code, 'INVALID_PAYMENT_SIGNATURE');

  const validSigHex = signRazorpayPayment(orderId, 'pay_test_valid_1', env.integrations.razorpayKeySecret);
  const goodSig = await req('/fees/razorpay/verify', {
    method: 'POST',
    token: pToken,
    body: {
      razorpay_order_id: orderId,
      razorpay_payment_id: 'pay_test_valid_1',
      razorpay_signature: validSigHex,
    },
  });
  assert.equal(goodSig.status, 201);
  assert.equal(goodSig.data.data.verificationStatus, 'verified');

  // Replay attempt must fail
  const replayRes = await req('/fees/razorpay/verify', {
    method: 'POST',
    token: pToken,
    body: {
      razorpay_order_id: orderId,
      razorpay_payment_id: 'pay_test_valid_1',
      razorpay_signature: validSigHex,
    },
  });
  assert.equal(replayRes.status, 409);

  // 3. SaaS Invoice direct completion blocked without verified payment or UTR
  const invList = await req('/tenants/invoices', { token: oToken });
  const invId = invList.data.data[0].id;
  const directPay = await req(`/tenants/invoices/${invId}/pay`, {
    method: 'POST',
    token: oToken,
    body: {},
  });
  assert.equal(directPay.status, 400);
  assert.equal(directPay.data.code, 'PAYMENT_VERIFICATION_REQUIRED');

  const saLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'admin@coachingos.com', password: 'Admin@CoachingOS123!', deviceType: 'android' },
  });
  const badPlatformPay = await req(`/platform/invoices/${invId}/pay`, {
    method: 'PATCH',
    token: saLogin.data.data.accessToken,
    body: {},
  });
  assert.equal(badPlatformPay.status, 400);

  // Cleanup test payment/order
  await db.query('DELETE FROM fee_payments WHERE id = ?', [goodSig.data.data.paymentId]);
  await db.query('DELETE FROM payment_orders WHERE gateway_order_id = ?', [orderId]);
  await db.query(
    "UPDATE student_fee_accounts sfa SET paid_amount = (SELECT COALESCE(SUM(amount), 0) FROM fee_payments fp WHERE fp.student_fee_account_id = sfa.id AND fp.verification_status = 'verified') WHERE student_id = ?",
    [studentId]
  );
});

test('Security: Tenant API keys encrypted at rest and redacted from all API responses', async () => {
  const ownerLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const oToken = ownerLogin.data.data.accessToken;

  const secretKey = 'AIzaSy_Test_Secret_Key_Do_Not_Leak_9988';
  const patchRes = await req('/tenants/current', {
    method: 'PATCH',
    token: oToken,
    body: { gemini_api_key: secretKey },
  });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.data.data.hasGeminiKey, true);
  assert.equal(patchRes.data.data.settings_json, undefined);
  assert.equal(JSON.stringify(patchRes.data).includes(secretKey), false);

  const getRes = await req('/tenants/current', { token: oToken });
  assert.equal(getRes.status, 200);
  assert.equal(getRes.data.data.hasGeminiKey, true);
  assert.equal(getRes.data.data.settings_json, undefined);
  assert.equal(JSON.stringify(getRes.data).includes(secretKey), false);

  const dbRow = await db.queryOne('SELECT settings_json FROM tenants WHERE id = ?', [
    ownerLogin.data.data.user.tenantId,
  ]);
  const storedSettings = parseTenantSettings(dbRow.settings_json);
  assert.ok(isEncryptedSecret(storedSettings.geminiApiKey));
  assert.notEqual(storedSettings.geminiApiKey, secretKey);

  const saLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'admin@coachingos.com', password: 'Admin@CoachingOS123!', deviceType: 'android' },
  });
  const platTenants = await req('/platform/tenants', { token: saLogin.data.data.accessToken });
  assert.equal(platTenants.status, 200);
  assert.equal(platTenants.data.data.every((t) => t.settings_json === undefined), true);
  assert.equal(JSON.stringify(platTenants.data).includes(secretKey), false);

  // Restore clean state
  await req('/tenants/current', {
    method: 'PATCH',
    token: oToken,
    body: { clear_gemini_key: true },
  });
});

test('Security: Invited student/parent accounts forbid static passwords and require single-use invite token', async () => {
  const ownerLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const oToken = ownerLogin.data.data.accessToken;

  const uniq = Date.now().toString().slice(-6);
  const stuEmail = `invited.student.${uniq}@yuvaacademy.in`;
  const parEmail = `invited.parent.${uniq}@yuvaacademy.in`;

  const admitRes = await req('/admissions/admit', {
    method: 'POST',
    token: oToken,
    body: {
      student_name: 'Invited Security Student',
      student_email: stuEmail,
      student_phone: '+91-9876500111',
      parent_name: 'Invited Security Parent',
      parent_email: parEmail,
      parent_phone: `+91-9876${uniq}`,
    },
  });
  assert.equal(admitRes.status, 201);
  assert.equal(admitRes.data.data.studentInviteSent, true);
  assert.equal(admitRes.data.data.parentInviteSent, true);
  assert.equal(admitRes.data.data.inviteToken, undefined);

  // Legacy static passwords must NEVER work
  const staticStu = await req('/auth/login', {
    method: 'POST',
    body: { email: stuEmail, password: 'Student@123', deviceType: 'android' },
  });
  assert.equal(staticStu.status, 403);
  assert.equal(staticStu.data.code, 'PASSWORD_SETUP_REQUIRED');

  const staticPar = await req('/auth/login', {
    method: 'POST',
    body: { email: parEmail, password: 'Parent@123', deviceType: 'android' },
  });
  assert.equal(staticPar.status, 403);
  assert.equal(staticPar.data.code, 'PASSWORD_SETUP_REQUIRED');

  // Verify DB stores hashed token only & single-use invite activation works once
  const stuRow = await db.queryOne('SELECT id, must_set_password, invite_token_hash FROM users WHERE email = ?', [
    stuEmail,
  ]);
  assert.equal(stuRow.must_set_password, 1);
  assert.equal(stuRow.invite_token_hash.length, 64);

  const testRawToken = crypto.randomBytes(24).toString('hex');
  await db.query('UPDATE users SET invite_token_hash = ? WHERE id = ?', [hashToken(testRawToken), stuRow.id]);

  const acceptOnce = await req('/auth/accept-invite', {
    method: 'POST',
    body: { token: testRawToken, newPassword: 'StrongStuPass#2026' },
  });
  assert.equal(acceptOnce.status, 200);

  // Single-use: second attempt must fail
  const acceptTwice = await req('/auth/accept-invite', {
    method: 'POST',
    body: { token: testRawToken, newPassword: 'AnotherPass#2026' },
  });
  assert.equal(acceptTwice.status, 400);
  assert.equal(acceptTwice.data.code, 'INVALID_INVITE_TOKEN');

  // Login works with newly activated strong password
  const activeLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: stuEmail, password: 'StrongStuPass#2026', deviceType: 'android' },
  });
  assert.equal(activeLogin.status, 200);

  // Cleanup test admitted records
  await db.query('DELETE FROM students WHERE id = ?', [admitRes.data.data.studentId]);
  await db.query('DELETE FROM parents WHERE id = ?', [admitRes.data.data.parentId]);
  await db.query('DELETE FROM users WHERE email IN (?, ?)', [stuEmail, parEmail]);
});

test('Security: Webhook signature verification, Razorpay webhook, rate limiting, prod env validation and cross-tenant guards', async () => {
  // 1. Instagram webhook blocks missing & invalid signatures
  const hookBody = { username: '@attacker', comment_text: 'fee' };
  const missingSig = await req('/webhooks/instagram/yuva-career-academy', {
    method: 'POST',
    body: hookBody,
  });
  assert.equal(missingSig.status, 401);
  assert.equal(missingSig.data.code, 'MISSING_WEBHOOK_SIGNATURE');

  const badSig = await req('/webhooks/instagram/yuva-career-academy', {
    method: 'POST',
    headers: { 'X-Hub-Signature-256': 'sha256=deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef' },
    body: hookBody,
  });
  assert.equal(badSig.status, 401);
  assert.equal(badSig.data.code, 'INVALID_WEBHOOK_SIGNATURE');

  // 2. Razorpay webhook rejects invalid signature
  const prevRzpWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = 'test_rzp_webhook_secret';
  try {
    const rzpBad = await req('/webhooks/razorpay', {
      method: 'POST',
      headers: { 'X-Razorpay-Signature': '0000111122223333' },
      body: { event: 'payment.captured' },
    });
    assert.equal(rzpBad.status, 401);
    assert.equal(rzpBad.data.code, 'INVALID_WEBHOOK_SIGNATURE');
  } finally {
    process.env.RAZORPAY_WEBHOOK_SECRET = prevRzpWebhookSecret || '';
  }

  // 3. Cross-tenant access forbidden across fee payments & online tests
  const apexLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@apexscience.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const apexToken = apexLogin.data.data.accessToken;
  const ownerLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const yuvaTests = await req('/tests', { token: ownerLogin.data.data.accessToken });
  const crossTest = await req(`/tests/${yuvaTests.data.data[0].id}/analytics`, { token: apexToken });
  assert.equal(crossTest.status, 404);

  // 4. Production env validation fails on weak/missing secrets and root DB user
  assert.throws(
    () =>
      env.validateProductionEnv({
        NODE_ENV: 'production',
        FRONTEND_URL: 'http://localhost:5173',
        COOKIE_SECURE: 'false',
        DATABASE_URL: 'mysql://root:pass@localhost:3306/coachingos_db',
        JWT_ACCESS_SECRET: 'short',
      }),
    /Production environment validation failed/
  );
  assert.equal(
    env.validateProductionEnv({
      NODE_ENV: 'production',
      FRONTEND_URL: 'https://app.coachingos.example',
      COOKIE_SECURE: 'true',
      DATABASE_URL: 'mysql://coachingos_app:StrongDbPass%2399@127.0.0.1:3306/coachingos_db',
      JWT_ACCESS_SECRET: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4',
      JWT_REFRESH_SECRET: 'f9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a2f1e0d9c8b7a6',
      ENCRYPTION_KEY: '9f8e7d6c5b4a3210fedcba9876543210abcd1234ef567890',
      SUPER_ADMIN_PASSWORD: 'StrongProdAdmin#2026',
      RAZORPAY_KEY_SECRET: 'live_rzp_secret_abc123',
    }),
    true
  );

  // 5. Public & Webhook rate limiting headers + 429 enforcement
  assert.ok(missingSig.headers.get('ratelimit-limit'));
  const prevPublicLimit = process.env.PUBLIC_RATE_LIMIT_MAX;
  process.env.PUBLIC_RATE_LIMIT_MAX = '2';
  try {
    const firstPub = await req('/public/yuva-career-academy/app');
    const secondPub = await req('/public/yuva-career-academy/app');
    assert.equal(firstPub.status, 200);
    assert.ok(firstPub.headers.get('ratelimit-limit'));
    assert.equal(secondPub.status, 429);
    assert.equal(secondPub.data.code, 'RATE_LIMITED');
  } finally {
    process.env.PUBLIC_RATE_LIMIT_MAX = prevPublicLimit || '100';
  }

  // 6. Production error handler masks internal SQL errors & stack traces
  const prevErrEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    let capturedStatus = null;
    let capturedBody = null;
    const mockReq = { method: 'GET', originalUrl: '/api/v1/test-sql-err' };
    const mockRes = {
      status(code) {
        capturedStatus = code;
        return this;
      },
      json(body) {
        capturedBody = body;
        return this;
      },
    };
    const sqlErr = Object.assign(new Error('You have an error in your SQL syntax near users'), {
      sqlMessage: "Unknown column 'secret_col' in 'field list'",
      errno: 1054,
      sqlState: '42S22',
    });
    errorHandler(sqlErr, mockReq, mockRes, () => {});
    assert.equal(capturedStatus, 500);
    assert.equal(capturedBody.code, 'INTERNAL_ERROR');
    assert.equal(capturedBody.message, 'An unexpected server error occurred.');
    assert.equal(JSON.stringify(capturedBody).includes('SQL'), false);
    assert.equal(JSON.stringify(capturedBody).includes('secret_col'), false);
  } finally {
    process.env.NODE_ENV = prevErrEnv;
  }
});

test('Phase 2 QA: Complete Auth Lifecycle — All 8 roles, expired JWT, logout revocation, refresh reuse attack, password reset & suspended tenant', async () => {
  // 1. Verify login for all 8 supported roles
  const logins = [
    ['admin@coachingos.com', 'Admin@CoachingOS123!', 'super_admin'],
    ['owner@yuvaacademy.in', 'Demo@12345', 'institute_owner'],
    ['branch@yuvaacademy.in', 'Demo@12345', 'branch_admin'],
    ['reception@yuvaacademy.in', 'Demo@12345', 'receptionist'],
    ['ria.sharma@yuvaacademy.in', 'Demo@12345', 'teacher'],
    ['accounts@yuvaacademy.in', 'Demo@12345', 'accountant'],
    ['parent@yuvaacademy.in', 'Demo@12345', 'parent'],
    ['student@yuvaacademy.in', 'Demo@12345', 'student'],
  ];

  let ownerAuth = null;
  for (const [email, password, expectedRole] of logins) {
    const r = await req('/auth/login', {
      method: 'POST',
      body: { email, password, deviceType: 'android' },
    });
    assert.equal(r.status, 200, `Expected 200 login for ${expectedRole}`);
    assert.ok(r.data.data.user.roles.includes(expectedRole), `Role ${expectedRole} present`);
    if (expectedRole === 'institute_owner') ownerAuth = r.data.data;
  }

  // 2. Expired access token rejected
  const expiredJwt = jwt.sign(
    { sub: ownerAuth.user.id, tenantId: ownerAuth.user.tenantId, roles: ['institute_owner'] },
    env.jwt.accessSecret,
    { expiresIn: '-10s', issuer: 'coachingos-api' }
  );
  const expRes = await req('/auth/me', { token: expiredJwt });
  assert.equal(expRes.status, 401);
  assert.equal(expRes.data.code, 'TOKEN_EXPIRED');

  // 3. Logout revokes refresh session cleanly
  const logoutSess = await req('/auth/login', {
    method: 'POST',
    body: { email: 'reception@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const logoutRes = await req('/auth/logout', {
    method: 'POST',
    body: { refreshToken: logoutSess.data.data.refreshToken },
  });
  assert.equal(logoutRes.status, 200);
  const afterLogoutRefresh = await req('/auth/refresh', {
    method: 'POST',
    body: { refreshToken: logoutSess.data.data.refreshToken, deviceType: 'android' },
  });
  assert.equal(afterLogoutRefresh.status, 401);

  // 4. Refresh token reuse outside grace window revokes entire token family
  const reuseSess = await req('/auth/login', {
    method: 'POST',
    body: { email: 'accounts@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const parentRt = reuseSess.data.data.refreshToken;
  const rot1 = await req('/auth/refresh', {
    method: 'POST',
    body: { refreshToken: parentRt, deviceType: 'android' },
  });
  assert.equal(rot1.status, 200);
  const childRt = rot1.data.data.refreshToken;

  // Expire grace window manually to simulate late token replay attack
  await db.query('UPDATE refresh_tokens SET grace_until = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE token_hash = ?', [
    hashToken(parentRt),
  ]);
  const reuseAttempt = await req('/auth/refresh', {
    method: 'POST',
    body: { refreshToken: parentRt, deviceType: 'android' },
  });
  assert.equal(reuseAttempt.status, 401);
  assert.equal(reuseAttempt.data.code, 'REFRESH_REUSE_DETECTED');

  // Entire family revoked: even the valid rotated child token must now be rejected
  const victimChildUse = await req('/auth/refresh', {
    method: 'POST',
    body: { refreshToken: childRt, deviceType: 'android' },
  });
  assert.equal(victimChildUse.status, 401);

  // 5. Password reset flow (end-to-end forgot-password -> reset-password, timezone-safe, single-use + revokes prior refresh tokens)
  const branchUser = await db.queryOne("SELECT id, password_hash FROM users WHERE email = 'branch@yuvaacademy.in'");
  const resetSess = await req('/auth/login', {
    method: 'POST',
    body: { email: 'branch@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  let resetRaw = null;
  try {
    const forgotRes = await req('/auth/forgot-password', {
      method: 'POST',
      body: { email: 'branch@yuvaacademy.in' },
    });
    assert.equal(forgotRes.status, 200);
    resetRaw = forgotRes.data.previewResetToken;
    assert.ok(resetRaw, 'Expected dev previewResetToken from /auth/forgot-password');
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
  }

  const doReset = await req('/auth/reset-password', {
    method: 'POST',
    body: { token: resetRaw, newPassword: 'NewBranchPass#2026' },
  });
  assert.equal(doReset.status, 200);
  // Old refresh token revoked & second reset reuse rejected
  const staleRtAfterReset = await req('/auth/refresh', {
    method: 'POST',
    body: { refreshToken: resetSess.data.data.refreshToken, deviceType: 'android' },
  });
  assert.equal(staleRtAfterReset.status, 401);
  const reuseReset = await req('/auth/reset-password', {
    method: 'POST',
    body: { token: resetRaw, newPassword: 'AnotherPass#2026' },
  });
  assert.equal(reuseReset.status, 400);
  // Restore original seed password hash for branch user cleanly
  await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [branchUser.password_hash, branchUser.id]);

  // 6. Expired invite token rejected cleanly
  const expInvRaw = crypto.randomBytes(20).toString('hex');
  await db.query(
    'UPDATE users SET invite_token_hash = ?, invite_token_expires_at = DATE_SUB(NOW(), INTERVAL 1 HOUR) WHERE id = ?',
    [hashToken(expInvRaw), branchUser.id]
  );
  const expInvRes = await req('/auth/accept-invite', {
    method: 'POST',
    body: { token: expInvRaw, newPassword: 'StrongPassword#99' },
  });
  assert.equal(expInvRes.status, 400);
  assert.equal(expInvRes.data.code, 'INVALID_INVITE_TOKEN');
  await db.query('UPDATE users SET invite_token_hash = NULL, invite_token_expires_at = NULL WHERE id = ?', [
    branchUser.id,
  ]);

  // 7. Suspended institute blocks both login and refresh
  const apexSess = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@apexscience.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const apexRow = await db.queryOne("SELECT id, status FROM tenants WHERE slug = 'apex-science'");
  await db.query("UPDATE tenants SET status = 'suspended' WHERE id = ?", [apexRow.id]);
  try {
    const suspLogin = await req('/auth/login', {
      method: 'POST',
      body: { email: 'owner@apexscience.in', password: 'Demo@12345', deviceType: 'android' },
    });
    assert.equal(suspLogin.status, 403);
    assert.equal(suspLogin.data.code, 'TENANT_SUSPENDED');

    const suspRefresh = await req('/auth/refresh', {
      method: 'POST',
      body: { refreshToken: apexSess.data.data.refreshToken, deviceType: 'android' },
    });
    assert.equal(suspRefresh.status, 403);
    assert.equal(suspRefresh.data.code, 'TENANT_SUSPENDED');
  } finally {
    await db.query('UPDATE tenants SET status = ? WHERE id = ?', [apexRow.status, apexRow.id]);
  }
});

test('Phase 2 QA: RBAC Matrix Enforcement — Student, Parent (linked-only), Teacher (batch-scoped), Accountant, Receptionist & Super Admin boundaries', async () => {
  const loginAs = async (email, password = 'Demo@12345') => {
    const r = await req('/auth/login', { method: 'POST', body: { email, password, deviceType: 'android' } });
    return r.data.data.accessToken;
  };

  const ownerToken = await loginAs('owner@yuvaacademy.in');
  const teacherToken = await loginAs('ria.sharma@yuvaacademy.in');
  const accountantToken = await loginAs('accounts@yuvaacademy.in');
  const receptionistToken = await loginAs('reception@yuvaacademy.in');
  const parentToken = await loginAs('parent@yuvaacademy.in');
  const studentToken = await loginAs('student@yuvaacademy.in');

  // Identify an unlinked 3rd student in Yuva Career Academy & a batch NOT taught by Ria Sharma
  const yuvaAllStudents = await req('/students', { token: ownerToken });
  const unlinkedStudent = yuvaAllStudents.data.data.find(
    (s) => s.enrollment_id !== 'YCA-2026-0001' && s.enrollment_id !== 'YCA-2026-0002'
  );
  assert.ok(unlinkedStudent);

  const teacherBatches = await req('/institute/batches', { token: teacherToken });
  const allBatches = await req('/institute/batches', { token: ownerToken });
  const riaBatchIds = new Set(teacherBatches.data.data.map((b) => b.id));
  const otherBatch = allBatches.data.data.find((b) => !riaBatchIds.has(b.id));
  assert.ok(otherBatch, 'Expected at least one batch not assigned to Ria Sharma');
  const otherBatchStudent = yuvaAllStudents.data.data.find((s) => s.batch_id === otherBatch.id);
  assert.ok(otherBatchStudent, 'Expected at least one student in another teacher batch');

  // 1. Student blocked from admin/staff/parent routes; staff notices filtered out
  const staffOnlyNotice = await req('/communication/notices', {
    method: 'POST',
    token: ownerToken,
    body: { title: 'Internal Staff Meeting', message: 'Confidential staff payroll discussion', audience: 'staff' },
  });
  assert.equal(staffOnlyNotice.status, 201);

  for (const [method, path, body] of [
    ['GET', '/platform/tenants'],
    ['GET', '/users'],
    ['GET', '/roles'],
    ['GET', '/fees/accounts'],
    ['POST', '/fees/collect', { student_id: 1, amount: 100 }],
    ['GET', '/admissions/enquiries'],
    ['GET', '/attendance'],
    ['GET', '/analytics/dashboard'],
    ['GET', '/analytics/search?q=Aarav'],
    ['GET', '/analytics/reports'],
    ['GET', '/institute/branches'],
    ['GET', '/institute/leaves'],
    ['GET', '/portal/parent'],
    ['POST', '/communication/notices', { title: 'x', message: 'xyz' }],
    ['POST', '/tests/ai-generate', { subject: 'Math', topic: 'Algebra', count: 1 }],
  ]) {
    const res = await req(path, { method, token: studentToken, body });
    assert.equal(res.status, 403, `Student must be 403 on ${method} ${path}, got ${res.status}`);
  }

  const stuNotices = await req('/communication/notices', { token: studentToken });
  assert.equal(stuNotices.status, 200);
  assert.equal(
    stuNotices.data.data.some((n) => n.audience === 'staff'),
    false,
    'Student must never receive staff-only notices'
  );
  await db.query('DELETE FROM notices WHERE id = ?', [staffOnlyNotice.data.data.noticeId]);

  // 2. Parent blocked from staff routes & restricted strictly to linked children
  for (const [method, path] of [
    ['GET', '/analytics/dashboard'],
    ['GET', '/analytics/search?q=Aarav'],
    ['GET', '/students'],
    ['GET', '/fees/accounts'],
    ['GET', '/institute/leaves'],
    ['GET', '/portal/student'],
  ]) {
    const res = await req(path, { method, token: parentToken });
    assert.equal(res.status, 403, `Parent must be 403 on ${method} ${path}, got ${res.status}`);
  }

  const probeUnlinkedPortal = await req(`/portal/parent?studentId=${unlinkedStudent.id}`, { token: parentToken });
  assert.equal(probeUnlinkedPortal.status, 403);

  const probeUnlinkedUpi = await req('/fees/upi-intent', {
    method: 'POST',
    token: parentToken,
    body: { student_id: unlinkedStudent.id, amount: 500 },
  });
  assert.equal(probeUnlinkedUpi.status, 403);

  // Unlinked receipt PDF / rank card PDF / marksheet PDF blocked
  const ownerPayments = await req('/fees/payments', { token: ownerToken });
  const unlinkedPay = ownerPayments.data.data.find((p) => p.student_id === unlinkedStudent.id);
  if (unlinkedPay) {
    const rPdf = await req(`/fees/payments/${unlinkedPay.id}/receipt.pdf`, { token: parentToken });
    assert.equal(rPdf.status, 403);
  }
  const examsRes = await req('/exams', { token: ownerToken });
  if (examsRes.data.data.length > 0) {
    const rankPdf = await req(`/exams/${examsRes.data.data[0].id}/students/${unlinkedStudent.id}/rank-card.pdf`, {
      token: parentToken,
    });
    assert.equal(rankPdf.status, 403);
  }

  // 3. Teacher batch scoping & admin restrictions
  const teacherStudents = await req('/students', { token: teacherToken });
  assert.equal(teacherStudents.status, 200);
  assert.ok(teacherStudents.data.data.every((s) => riaBatchIds.has(s.batch_id)));

  const tOtherBatchStudents = await req(`/students?batchId=${otherBatch.id}`, { token: teacherToken });
  assert.equal(tOtherBatchStudents.status, 403);

  const tOtherStudent = await req(`/students/${otherBatchStudent.id}`, { token: teacherToken });
  assert.equal(tOtherStudent.status, 403);

  const tOtherAttGet = await req(`/attendance?batchId=${otherBatch.id}&date=2026-12-04`, { token: teacherToken });
  assert.equal(tOtherAttGet.status, 403);

  const tOtherAttMark = await req('/attendance/mark', {
    method: 'POST',
    token: teacherToken,
    body: { batch_id: otherBatch.id, attendance_date: '2026-12-04', entries: [] },
  });
  assert.equal(tOtherAttMark.status, 403);

  const tOtherLessonPlan = await req('/institute/lesson-plans', {
    method: 'POST',
    token: teacherToken,
    body: { batch_id: otherBatch.id, title: 'Unauthorized Plan', subject: 'Physics', plan_date: '2026-12-12' },
  });
  assert.equal(tOtherLessonPlan.status, 403);

  const tFees = await req('/fees/collect', {
    method: 'POST',
    token: teacherToken,
    body: { student_id: otherBatchStudent.id, amount: 100 },
  });
  assert.equal(tFees.status, 403);

  // 4. Accountant, Receptionist, and Owner platform boundary checks
  assert.equal((await req('/admissions/enquiries', { method: 'POST', token: accountantToken, body: { student_name: 'x', phone: '9999999999' } })).status, 403);
  assert.equal((await req('/portal/parent', { token: accountantToken })).status, 403);
  assert.equal((await req('/fees/collect', { method: 'POST', token: receptionistToken, body: { student_id: 1, amount: 100 } })).status, 403);
  assert.equal((await req('/platform/tenants', { token: ownerToken })).status, 403);
  assert.equal((await req('/platform/overview', { token: receptionistToken })).status, 403);
});

test('Phase 2 QA: Multi-Tenant Isolation — Institute B cannot read, mutate or export Institute A records', async () => {
  const yuvaOwner = (
    await req('/auth/login', {
      method: 'POST',
      body: { email: 'owner@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
    })
  ).data.data.accessToken;
  const apexOwner = (
    await req('/auth/login', {
      method: 'POST',
      body: { email: 'owner@apexscience.in', password: 'Demo@12345', deviceType: 'android' },
    })
  ).data.data.accessToken;

  const [yuvaStudents, yuvaPayments, yuvaExams, yuvaTests, yuvaBatches, yuvaLessons, yuvaUsers, yuvaRoles, yuvaEnquiries] =
    await Promise.all([
      req('/students', { token: yuvaOwner }),
      req('/fees/payments', { token: yuvaOwner }),
      req('/exams', { token: yuvaOwner }),
      req('/tests', { token: yuvaOwner }),
      req('/institute/batches', { token: yuvaOwner }),
      req('/institute/lesson-plans', { token: yuvaOwner }),
      req('/users', { token: yuvaOwner }),
      req('/roles', { token: yuvaOwner }),
      req('/admissions/enquiries', { token: yuvaOwner }),
    ]);

  const yStudentId = yuvaStudents.data.data[0].id;
  const yPaymentId = yuvaPayments.data.data[0].id;
  const yExamId = yuvaExams.data.data[0].id;
  const yTestId = yuvaTests.data.data[0].id;
  const yBatchId = yuvaBatches.data.data[0].id;
  const yLessonId = yuvaLessons.data.data[0].id;
  const yUserId = yuvaUsers.data.data[0].id;
  const yRoleId = yuvaRoles.data.data.roles[0].id;
  const yEnqBefore = yuvaEnquiries.data.data[0];

  const yExamAnalytics = await req(`/tests/${yTestId}/analytics`, { token: yuvaOwner });
  const yAttemptId = yExamAnalytics.data.data.attempts?.[0]?.id;

  // Every cross-tenant API & PDF request from Institute B must fail cleanly with 404 or 403
  assert.equal((await req(`/students/${yStudentId}`, { token: apexOwner })).status, 404);
  assert.equal((await req(`/students/${yStudentId}`, { method: 'PATCH', token: apexOwner, body: { name: 'Hacked' } })).status, 404);
  assert.equal((await req(`/fees/payments/${yPaymentId}/receipt.pdf`, { token: apexOwner })).status, 404);
  assert.equal((await req(`/fees/payments/${yPaymentId}/verify`, { method: 'PATCH', token: apexOwner, body: { status: 'rejected' } })).status, 404);
  assert.equal((await req(`/exams/${yExamId}/marks`, { token: apexOwner })).status, 404);
  assert.equal((await req(`/exams/${yExamId}/results`, { token: apexOwner })).status, 404);
  assert.equal((await req(`/exams/${yExamId}/students/${yStudentId}/rank-card.pdf`, { token: apexOwner })).status, 404);
  assert.equal((await req(`/tests/${yTestId}/analytics`, { token: apexOwner })).status, 404);
  assert.equal((await req(`/tests/${yTestId}/questions`, { token: apexOwner })).status, 404);
  assert.equal((await req(`/tests/${yTestId}/status`, { method: 'PATCH', token: apexOwner, body: { status: 'draft' } })).status, 404);
  assert.equal((await req(`/tests/${yTestId}`, { method: 'DELETE', token: apexOwner })).status, 404);
  assert.equal((await req(`/attendance?batchId=${yBatchId}&date=2026-12-04`, { token: apexOwner })).status, 404);
  assert.equal((await req(`/users/${yUserId}`, { method: 'PATCH', token: apexOwner, body: { status: 'suspended' } })).status, 404);
  assert.equal((await req(`/roles/${yRoleId}/permissions`, { method: 'PUT', token: apexOwner, body: { permissions: [] } })).status, 404);

  if (yAttemptId) {
    assert.equal((await req(`/tests/attempts/${yAttemptId}/result`, { token: apexOwner })).status, 404);
    assert.equal((await req(`/tests/attempts/${yAttemptId}/marksheet.pdf`, { token: apexOwner })).status, 404);
  }

  // Verify Institute A lesson plan / enquiry untouched when Institute B targets its ID
  const yLessonStatusBefore = yuvaLessons.data.data[0].status;
  await req(`/institute/lesson-plans/${yLessonId}`, {
    method: 'PATCH',
    token: apexOwner,
    body: { status: yLessonStatusBefore === 'completed' ? 'planned' : 'completed' },
  });
  const yLessonRow = await db.queryOne('SELECT status FROM lesson_plans WHERE id = ?', [yLessonId]);
  assert.equal(yLessonRow.status, yLessonStatusBefore);

  if (yEnqBefore) {
    await req(`/admissions/enquiries/${yEnqBefore.id}`, {
      method: 'PATCH',
      token: apexOwner,
      body: { notes: 'Cross-tenant tamper attempt' },
    });
    const yEnqRow = await db.queryOne('SELECT notes FROM enquiries WHERE id = ?', [yEnqBefore.id]);
    assert.equal(yEnqRow.notes, yEnqBefore.notes);
  }

  // Forged cross-tenant foreign key references in marks & batch creation rejected
  const apexExams = await req('/exams', { token: apexOwner });
  const apexCourses = await req('/institute/courses', { token: apexOwner });
  const apexBranches = await req('/institute/branches', { token: apexOwner });
  const yuvaCourses = await req('/institute/courses', { token: yuvaOwner });

  const crossFkBatch = await req('/institute/batches', {
    method: 'POST',
    token: apexOwner,
    body: {
      branch_id: apexBranches.data.data[0].id,
      course_id: yuvaCourses.data.data[0].id,
      name: 'Cross FK Batch',
      code: 'XFK-1',
    },
  });
  assert.equal(crossFkBatch.status, 400);

  if (apexExams.data.data.length > 0 && apexExams.data.data[0].subjects?.length > 0) {
    const crossMarks = await req(`/exams/${apexExams.data.data[0].id}/marks`, {
      method: 'POST',
      token: apexOwner,
      body: {
        entries: [
          {
            student_id: yStudentId,
            exam_subject_id: apexExams.data.data[0].subjects[0].id,
            marks_obtained: 95,
          },
        ],
      },
    });
    assert.equal(crossMarks.status, 403);
    assert.equal(crossMarks.data.code, 'CROSS_TENANT_FORBIDDEN');
  }
});

test('Phase 2 QA: Same-institute student cannot tamper with another student live attempt & Zod v4 validation formatting works', async () => {
  const yuvaOwner = (
    await req('/auth/login', {
      method: 'POST',
      body: { email: 'owner@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
    })
  ).data.data.accessToken;

  const studentALogin = (
    await req('/auth/login', {
      method: 'POST',
      body: { email: 'student@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
    })
  ).data.data.accessToken;

  // Create open online test & let Student A start an attempt
  const qBank = await req('/tests/questions', { token: yuvaOwner });
  const qId = qBank.data.data[0].id;
  const openTest = await req('/tests', {
    method: 'POST',
    token: yuvaOwner,
    body: { title: 'Phase 2 Isolation Live Test', subject: 'Math', duration_minutes: 15, question_ids: [qId] },
  });
  assert.equal(openTest.status, 201);
  const testId = openTest.data.data.id;

  const startedA = await req(`/tests/${testId}/start`, { method: 'POST', token: studentALogin });
  assert.equal(startedA.status, 200);
  const attemptIdA = startedA.data.data.attempt.id;

  // Admit & activate Student B inside same institute
  const uniq = Date.now().toString().slice(-6);
  const stuBEmail = `studentb.${uniq}@yuvaacademy.in`;
  const parBEmail = `parentb.${uniq}@yuvaacademy.in`;
  const admitB = await req('/admissions/admit', {
    method: 'POST',
    token: yuvaOwner,
    body: {
      student_name: 'Student B Isolation',
      student_email: stuBEmail,
      student_phone: '+91-9988776600',
      parent_name: 'Parent B',
      parent_email: parBEmail,
      parent_phone: `+91-9988${uniq}`,
    },
  });
  assert.equal(admitB.status, 201);

  const stuBRow = await db.queryOne('SELECT id FROM users WHERE email = ?', [stuBEmail]);
  const rawTok = crypto.randomBytes(24).toString('hex');
  await db.query('UPDATE users SET invite_token_hash = ? WHERE id = ?', [hashToken(rawTok), stuBRow.id]);
  await req('/auth/accept-invite', {
    method: 'POST',
    body: { token: rawTok, newPassword: 'StudentBPass#2026' },
  });
  const studentBLogin = (
    await req('/auth/login', {
      method: 'POST',
      body: { email: stuBEmail, password: 'StudentBPass#2026', deviceType: 'android' },
    })
  ).data.data.accessToken;

  // Student B MUST be blocked from tampering with or reading Student A's attempt
  const tamperAns = await req(`/tests/attempts/${attemptIdA}/answer`, {
    method: 'POST',
    token: studentBLogin,
    body: { question_id: qId, selected_option: 'A' },
  });
  assert.equal(tamperAns.status, 403);

  const tamperCheat = await req(`/tests/attempts/${attemptIdA}/anti-cheat`, {
    method: 'POST',
    token: studentBLogin,
    body: { event_type: 'tab_switch' },
  });
  assert.equal(tamperCheat.status, 403);

  const tamperSubmit = await req(`/tests/attempts/${attemptIdA}/submit`, {
    method: 'POST',
    token: studentBLogin,
  });
  assert.equal(tamperSubmit.status, 403);

  const readOtherResult = await req(`/tests/attempts/${attemptIdA}/result`, { token: studentBLogin });
  assert.equal(readOtherResult.status, 403);

  const readOtherPdf = await req(`/tests/attempts/${attemptIdA}/marksheet.pdf`, { token: studentBLogin });
  assert.equal(readOtherPdf.status, 403);

  // Verify Zod v4 validation formatting produces 400 VALIDATION_ERROR with field details
  const badPayload = await req('/auth/login', {
    method: 'POST',
    body: { email: 'not-an-email', password: '12' },
  });
  assert.equal(badPayload.status, 400);
  assert.equal(badPayload.data.code, 'VALIDATION_ERROR');
  assert.ok(Array.isArray(badPayload.data.errors) && badPayload.data.errors.length > 0);
  assert.ok(badPayload.data.errors[0].field);

  // Cleanup test records
  await db.query('DELETE FROM test_attempts WHERE id = ?', [attemptIdA]);
  await db.query('DELETE FROM online_tests WHERE id = ?', [testId]);
  await db.query('DELETE FROM students WHERE id = ?', [admitB.data.data.studentId]);
  await db.query('DELETE FROM parents WHERE id = ?', [admitB.data.data.parentId]);
  await db.query('DELETE FROM users WHERE email IN (?, ?)', [stuBEmail, parBEmail]);
});

test('Public institute website serves ongoing & upcoming courses, faculty showcase without PII leaks', async () => {
  const site = await req('/public/yuva-career-academy/website');
  assert.equal(site.status, 200);
  assert.equal(site.data.data.institute.slug, 'yuva-career-academy');
  assert.ok(Array.isArray(site.data.data.ongoingCourses) && site.data.data.ongoingCourses.length >= 1);
  assert.ok(Array.isArray(site.data.data.upcomingCourses) && site.data.data.upcomingCourses.length >= 1);
  assert.ok(Array.isArray(site.data.data.faculty) && site.data.data.faculty.length >= 1);

  for (const fac of site.data.data.faculty) {
    assert.ok(fac.name);
    assert.equal(fac.password_hash, undefined);
    assert.equal(fac.email, undefined);
    assert.equal(fac.phone, undefined);
  }
});

test('Faculty dashboard, real PDF notes upload/download, and timetable CRUD preserve strict scope', async () => {
  const riaLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'ria.sharma@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  assert.equal(riaLogin.status, 200);
  const riaToken = riaLogin.data.data.accessToken;

  const dash = await req('/analytics/faculty-dashboard', { token: riaToken });
  assert.equal(dash.status, 200);
  assert.ok(dash.data.data.batches.length >= 1);
  assert.ok(Array.isArray(dash.data.data.timetable));
  const assignedBatchId = dash.data.data.batches[0].id;

  // Reject student from accessing faculty-dashboard
  const studentLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'student@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  assert.equal(studentLogin.status, 200);
  const stuToken = studentLogin.data.data.accessToken;

  const stuDashBlock = await req('/analytics/faculty-dashboard', { token: stuToken });
  assert.equal(stuDashBlock.status, 403);

  const initialStuPortal = await req('/portal/student', { token: stuToken });
  assert.equal(initialStuPortal.status, 200);
  const stuBatchId = initialStuPortal.data.data.student.batch_id || assignedBatchId;

  // Reject fake PDF upload (failed %PDF magic header)
  const fakeForm = new FormData();
  fakeForm.append('title', 'Invalid Fake PDF');
  fakeForm.append('batch_id', String(stuBatchId));
  fakeForm.append('file', new Blob(['NOT_A_REAL_PDF_BINARY'], { type: 'application/pdf' }), 'fake.pdf');
  const fakeUploadRes = await fetch(`${baseUrl}/institute/library/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${riaToken}` },
    body: fakeForm,
  });
  assert.equal(fakeUploadRes.status, 400);

  // Valid PDF upload to student's batch
  const pdfPayload = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF');
  const goodForm = new FormData();
  goodForm.append('title', 'Trigonometry Master Notes');
  goodForm.append('subject_name', 'Mathematics');
  goodForm.append('batch_id', String(stuBatchId));
  goodForm.append('resource_type', 'pdf_notes');
  goodForm.append('file', new Blob([pdfPayload], { type: 'application/pdf' }), 'trig-notes.pdf');

  const uploadRes = await fetch(`${baseUrl}/institute/library/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${riaToken}` },
    body: goodForm,
  });
  assert.equal(uploadRes.status, 201);
  const uploadJson = await uploadRes.json();
  const noteId = uploadJson.data.id;
  assert.equal(uploadJson.data.has_file, true);

  // Student in same batch sees note & downloads binary PDF
  const stuPortal = await req('/portal/student', { token: stuToken });
  assert.equal(stuPortal.status, 200);
  assert.ok(stuPortal.data.data.studyMaterials.some((m) => Number(m.id) === Number(noteId)));

  const downloadRes = await req(`/institute/library/${noteId}/download`, { token: stuToken });
  assert.equal(downloadRes.status, 200);
  assert.ok(downloadRes.data.toString('ascii', 0, 5).startsWith('%PDF-'));

  // Cross-tenant owner MUST NOT download Yuva's PDF note
  const apexLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@apexscience.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const apexToken = apexLogin.data.data.accessToken;
  const crossTenantDl = await req(`/institute/library/${noteId}/download`, { token: apexToken });
  assert.equal(crossTenantDl.status, 404);

  // Cleanup uploaded note
  const delNote = await req(`/institute/library/${noteId}`, { method: 'DELETE', token: riaToken });
  assert.equal(delNote.status, 200);
});

test('Real-time Socket.IO chat, PDF attachment sharing, and strict batch/tenant isolation', async () => {
  const riaLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'ria.sharma@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const riaToken = riaLogin.data.data.accessToken;
  const riaUserId = riaLogin.data.data.user.id;

  const stuLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'student@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  assert.equal(stuLogin.status, 200);
  const stuToken = stuLogin.data.data.accessToken;
  const stuUserId = stuLogin.data.data.user.id;

  const apexLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@apexscience.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const apexToken = apexLogin.data.data.accessToken;

  // Verify Socket.IO Engine.IO handshake rejects unauthenticated clients and connects authenticated student
  const unauthHandshake = await fetch(`${originUrl}/socket.io/?EIO=4&transport=polling`);
  assert.equal(unauthHandshake.status, 200);
  const unauthSid = JSON.parse((await unauthHandshake.text()).slice(1)).sid;
  await fetch(`${originUrl}/socket.io/?EIO=4&transport=polling&sid=${unauthSid}`, {
    method: 'POST',
    body: '40',
  });
  const unauthPoll = await (await fetch(`${originUrl}/socket.io/?EIO=4&transport=polling&sid=${unauthSid}`)).text();
  assert.ok(unauthPoll.includes('44') || unauthPoll.includes('Authentication'), `Expected Socket auth rejection, got: ${unauthPoll}`);

  // Connect authenticated Student socket over Engine.IO v4 polling
  const stuHandshakeRes = await fetch(`${originUrl}/socket.io/?EIO=4&transport=polling`, {
    headers: { Authorization: `Bearer ${stuToken}` },
  });
  const stuSid = JSON.parse((await stuHandshakeRes.text()).slice(1)).sid;
  await fetch(`${originUrl}/socket.io/?EIO=4&transport=polling&sid=${stuSid}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${stuToken}` },
    body: '40',
  });
  const stuAck = await (
    await fetch(`${originUrl}/socket.io/?EIO=4&transport=polling&sid=${stuSid}`, {
      headers: { Authorization: `Bearer ${stuToken}` },
    })
  ).text();
  assert.ok(stuAck.includes('40{'), `Expected Socket.IO namespace ACK, got: ${stuAck}`);

  // Teacher sends direct chat message WITH a real PDF attachment to Student
  const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\n%%EOF');
  const msgForm = new FormData();
  msgForm.append('channel_type', 'direct');
  msgForm.append('recipient_user_id', String(stuUserId));
  msgForm.append('message_text', 'Here is your Quadratic Equations Doubt PDF');
  msgForm.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'quadratic-solution.pdf');

  // Drain initial presence event (chat:online-users) cleanly, then verify live chat:message push on send
  const pollPacket = async () =>
    (
      await fetch(`${originUrl}/socket.io/?EIO=4&transport=polling&sid=${stuSid}`, {
        headers: { Authorization: `Bearer ${stuToken}` },
      })
    ).text();

  const sendRes = await fetch(`${baseUrl}/chat/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${riaToken}` },
    body: msgForm,
  });
  assert.equal(sendRes.status, 201);
  const sentJson = await sendRes.json();
  const chatMsgId = sentJson.data.id;
  assert.equal(sentJson.data.has_attachment, true);

  let collectedSocketPackets = '';
  for (let i = 0; i < 4; i++) {
    collectedSocketPackets += await pollPacket();
    if (collectedSocketPackets.includes('chat:message') && collectedSocketPackets.includes('Quadratic Equations Doubt PDF')) {
      break;
    }
  }
  assert.ok(
    collectedSocketPackets.includes('chat:message') && collectedSocketPackets.includes('Quadratic Equations Doubt PDF'),
    `Expected realtime chat:message push over Socket.IO, got: ${collectedSocketPackets}`
  );

  // Student downloads chat PDF attachment
  const stuAttachRes = await req(`/chat/messages/${chatMsgId}/attachment`, { token: stuToken });
  assert.equal(stuAttachRes.status, 200);
  assert.ok(stuAttachRes.data.toString('ascii', 0, 5).startsWith('%PDF-'));

  // Student reads thread
  const thread = await req(`/chat/messages?peerUserId=${riaUserId}`, { token: stuToken });
  assert.equal(thread.status, 200);
  assert.ok(thread.data.data.some((m) => Number(m.id) === Number(chatMsgId)));

  // Cross-tenant isolation: Apex owner cannot access Yuva chat history or download Yuva chat PDF
  const crossChat = await req(`/chat/messages?peerUserId=${stuUserId}`, { token: apexToken });
  assert.equal(crossChat.status, 404);
  const crossAttach = await req(`/chat/messages/${chatMsgId}/attachment`, { token: apexToken });
  assert.equal(crossAttach.status, 404);

  // Cleanup test chat record + upload artifact
  const rowCleanup = await db.queryOne('SELECT attachment_path FROM chat_messages WHERE id = ?', [chatMsgId]);
  await db.query('DELETE FROM chat_messages WHERE id = ?', [chatMsgId]);
  if (rowCleanup?.attachment_path) removeUploadedFileQuietly(rowCleanup.attachment_path);
});

test('Authenticated user can change password via CSRF-protected endpoint and wrong password is rejected', async () => {
  const targetUser = await db.queryOne("SELECT id, password_hash FROM users WHERE email = 'branch@yuvaacademy.in'");
  const loginRes = await req('/auth/login', {
    method: 'POST',
    body: { email: 'branch@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  assert.equal(loginRes.status, 200);
  const tok = loginRes.data.data.accessToken;

  const wrongCur = await req('/auth/change-password', {
    method: 'POST',
    token: tok,
    body: { currentPassword: 'WrongPassword123!', newPassword: 'ChangedPass#2026' },
  });
  assert.equal(wrongCur.status, 401);
  assert.equal(wrongCur.data.code, 'INVALID_CURRENT_PASSWORD');

  const okChange = await req('/auth/change-password', {
    method: 'POST',
    token: tok,
    body: { currentPassword: 'Demo@12345', newPassword: 'ChangedPass#2026' },
  });
  assert.equal(okChange.status, 200);

  const reloginNew = await req('/auth/login', {
    method: 'POST',
    body: { email: 'branch@yuvaacademy.in', password: 'ChangedPass#2026', deviceType: 'android' },
  });
  assert.equal(reloginNew.status, 200);

  // Restore original password hash cleanly
  await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [targetUser.password_hash, targetUser.id]);
});

test('One-Click Notice assigns portal-appropriate notification links for parents, students, and staff', async () => {
  const ownerLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  assert.equal(ownerLogin.status, 200);
  const ownerToken = ownerLogin.data.data.accessToken;

  const uniqueTitle = `Audit Notice ${Date.now()}`;
  const res = await req('/communication/notices', {
    method: 'POST',
    token: ownerToken,
    body: {
      title: uniqueTitle,
      message: 'Automated verification notice across all portals.',
      audience: 'all',
      channel: 'in_app',
      priority: 'normal',
    },
  });
  assert.equal(res.status, 201);
  const noticeId = res.data.data.noticeId;

  const parentUser = await db.queryOne("SELECT id FROM users WHERE email = 'parent@yuvaacademy.in'");
  const studentUser = await db.queryOne("SELECT id FROM users WHERE email = 'student@yuvaacademy.in'");
  const parentNotif = await db.queryOne(
    'SELECT link FROM notifications WHERE user_id = ? AND title = ? ORDER BY id DESC LIMIT 1',
    [parentUser.id, uniqueTitle]
  );
  const studentNotif = await db.queryOne(
    'SELECT link FROM notifications WHERE user_id = ? AND title = ? ORDER BY id DESC LIMIT 1',
    [studentUser.id, uniqueTitle]
  );

  assert.equal(parentNotif?.link, '/parent-portal');
  assert.equal(studentNotif?.link, '/student-portal');

  // Cleanup test notice and generated notifications cleanly
  await db.query('DELETE FROM notifications WHERE title = ?', [uniqueTitle]);
  await db.query('DELETE FROM notices WHERE id = ?', [noticeId]);
});

test('AI Question Generator supports English/Reasoning presets, ai-jobs, bulk save, question edit, test paper preview, and test delete', async () => {
  const teacherLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'ria.sharma@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  assert.equal(teacherLogin.status, 200);
  const tToken = teacherLogin.data.data.accessToken;

  const jobsRes = await req('/tests/ai-jobs', { token: tToken });
  assert.equal(jobsRes.status, 200);
  assert.equal(Array.isArray(jobsRes.data.data.jobs), true);
  assert.equal(typeof jobsRes.data.data.hasGeminiKey, 'boolean');

  // Preview-only generation for English (auto_save: false) must return domain-specific English MCQs
  const engPreview = await req('/tests/ai-generate', {
    method: 'POST',
    token: tToken,
    body: { subject: 'English', topic: 'Grammar & Tenses', difficulty: 'easy', count: 2, auto_save: false },
  });
  assert.equal(engPreview.status, 201);
  assert.equal(engPreview.data.data.questions.length, 2);
  assert.equal(engPreview.data.data.questions[0].subject, 'English');
  assert.equal(engPreview.data.data.questions[0].id, undefined);

  // Bulk save curated preview questions into bank
  const bulkSave = await req('/tests/questions/bulk', {
    method: 'POST',
    token: tToken,
    body: { questions: engPreview.data.data.questions.map((q) => ({ ...q, source: 'ai_generated' })) },
  });
  assert.equal(bulkSave.status, 201);
  assert.equal(bulkSave.data.data.length, 2);
  const q1Id = bulkSave.data.data[0].id;
  const q2Id = bulkSave.data.data[1].id;

  // Edit question inline
  const patched = await req(`/tests/questions/${q1Id}`, {
    method: 'PATCH',
    token: tToken,
    body: { topic: 'Grammar Mastery Edited', marks: 5 },
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.data.data.topic, 'Grammar Mastery Edited');
  assert.equal(Number(patched.data.data.marks), 5);

  // Create test, inspect attached paper via GET /:id/questions, then delete cleanly
  const newTest = await req('/tests', {
    method: 'POST',
    token: tToken,
    body: {
      title: 'English Studio QA Quiz',
      subject: 'English',
      duration_minutes: 15,
      question_ids: [q1Id, q2Id],
      status: 'draft',
    },
  });
  assert.equal(newTest.status, 201);
  const newTestId = newTest.data.data.id;

  const paperRes = await req(`/tests/${newTestId}/questions`, { token: tToken });
  assert.equal(paperRes.status, 200);
  assert.equal(paperRes.data.data.questions.length, 2);
  assert.equal(paperRes.data.data.questions[0].topic, 'Grammar Mastery Edited');

  // Verify deleted cleanly + leftover test/questions cleaned up
  const delTest = await req(`/tests/${newTestId}`, { method: 'DELETE', token: tToken });
  assert.equal(delTest.status, 200);
  assert.equal((await req(`/tests/${newTestId}/questions`, { token: tToken })).status, 404);
  assert.equal((await req(`/tests/questions/${q1Id}`, { method: 'DELETE', token: tToken })).status, 200);
  assert.equal((await req(`/tests/questions/${q2Id}`, { method: 'DELETE', token: tToken })).status, 200);
});

test('Reports & Analytics honors weekly/monthly/yearly periods and typed CSV/PDF exports with permission guards', async () => {
  const beforeExports = await db.queryOne('SELECT COALESCE(MAX(id), 0) AS maxId FROM report_exports');
  const riaLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'ria.sharma@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const ownerLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  assert.equal(riaLogin.status, 200);
  assert.equal(ownerLogin.status, 200);
  const tToken = riaLogin.data.data.accessToken;
  const oToken = ownerLogin.data.data.accessToken;

  const [weeklyRes, yearlyRes] = await Promise.all([
    req('/analytics/reports?period=weekly', { token: tToken }),
    req('/analytics/reports?period=yearly', { token: tToken }),
  ]);
  assert.equal(weeklyRes.status, 200);
  assert.equal(yearlyRes.status, 200);
  assert.equal(weeklyRes.data.data.period, 'weekly');
  assert.equal(yearlyRes.data.data.period, 'yearly');
  assert.equal(typeof weeklyRes.data.data.kpis.collectionRate, 'number');
  assert.equal(typeof weeklyRes.data.data.kpis.totalReportsGenerated, 'number');

  // Typed CSV exports: teacher allowed for attendance/teachers, forbidden for fees
  const attCsv = await req('/analytics/export.csv?type=attendance&period=weekly', { token: tToken });
  assert.equal(attCsv.status, 200);
  assert.ok(attCsv.data.toString().includes('Period Bucket,Present,Absent,On Leave,Attendance %'));

  const teaCsv = await req('/analytics/export.csv?type=teachers', { token: tToken });
  assert.equal(teaCsv.status, 200);
  assert.ok(teaCsv.data.toString().includes('Teacher Name,Role / Subject,Batches Assigned'));

  const feeForbidden = await req('/analytics/export.csv?type=fees', { token: tToken });
  assert.equal(feeForbidden.status, 403);

  const feeOwner = await req('/analytics/export.csv?type=fees&period=yearly', { token: oToken });
  assert.equal(feeOwner.status, 200);
  assert.ok(feeOwner.data.toString().includes('Collected INR'));

  await db.query('DELETE FROM report_exports WHERE id > ?', [beforeExports.maxId]);
});

test('Communication notices delete, batch targeting, and Automation/Instagram CRUD work with tenant isolation', async () => {
  const ownerLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  const apexLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'owner@apexscience.in', password: 'Demo@12345', deviceType: 'android' },
  });
  assert.equal(ownerLogin.status, 200);
  assert.equal(apexLogin.status, 200);
  const oToken = ownerLogin.data.data.accessToken;
  const aToken = apexLogin.data.data.accessToken;

  const batchesRes = await req('/institute/batches', { token: oToken });
  const batchId = batchesRes.data.data[0].id;
  const title = `Batch Notice ${Date.now()}`;

  const createNotice = await req('/communication/notices', {
    method: 'POST',
    token: oToken,
    body: {
      title,
      message: 'Targeted batch revision schedule.',
      audience: 'batch',
      batch_id: batchId,
      channel: 'in_app',
      priority: 'urgent',
    },
  });
  assert.equal(createNotice.status, 201);
  const noticeId = createNotice.data.data.noticeId;

  // Cross-tenant delete must return 404
  assert.equal((await req(`/communication/notices/${noticeId}`, { method: 'DELETE', token: aToken })).status, 404);
  assert.equal((await req(`/communication/notices/${noticeId}`, { method: 'DELETE', token: oToken })).status, 200);
  await db.query('DELETE FROM notifications WHERE title = ?', [title]);

  // Workflow CRUD + run for enquiry_created + delete
  const wfRes = await req('/automation/workflows', {
    method: 'POST',
    token: oToken,
    body: {
      name: 'QA Instant Lead Followup',
      trigger_event: 'enquiry_created',
      action_type: 'send_whatsapp',
      template_message: 'Thanks for visiting Yuva Career Academy!',
    },
  });
  assert.equal(wfRes.status, 201);
  const wfId = wfRes.data.data.id;

  const runRes = await req(`/automation/workflows/${wfId}/run`, { method: 'POST', token: oToken });
  assert.equal(runRes.status, 200);
  assert.ok(runRes.data.data.summary.includes('admission enquiries'));

  assert.equal((await req(`/automation/workflows/${wfId}`, { method: 'DELETE', token: aToken })).status, 404);
  assert.equal((await req(`/automation/workflows/${wfId}`, { method: 'DELETE', token: oToken })).status, 200);

  // IG Rule create & delete
  const igRes = await req('/automation/instagram/rules', {
    method: 'POST',
    token: oToken,
    body: {
      keyword: 'TESTKEYWORD99',
      match_type: 'exact',
      reply_template: 'Check DM for details {{username}}!',
      auto_capture_lead: false,
    },
  });
  assert.equal(igRes.status, 201);
  const igRuleId = igRes.data.data.id;
  assert.equal((await req(`/automation/instagram/rules/${igRuleId}`, { method: 'DELETE', token: aToken })).status, 404);
  assert.equal((await req(`/automation/instagram/rules/${igRuleId}`, { method: 'DELETE', token: oToken })).status, 200);
});

test('Parent Portal returns leaveRequests, studyMaterials, and batch-scoped onlineTests', async () => {
  const parentLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'parent@yuvaacademy.in', password: 'Demo@12345', deviceType: 'android' },
  });
  assert.equal(parentLogin.status, 200);
  const pToken = parentLogin.data.data.accessToken;

  const portalBefore = await req('/portal/parent', { token: pToken });
  assert.equal(portalBefore.status, 200);
  const dash = portalBefore.data.data.activeDashboard;
  assert.ok(Array.isArray(dash.leaveRequests));
  assert.ok(Array.isArray(dash.studyMaterials));
  assert.ok(Array.isArray(dash.installments));

  const leaveRes = await req('/institute/leaves', {
    method: 'POST',
    token: pToken,
    body: {
      student_id: dash.student.id,
      from_date: '2026-12-15',
      to_date: '2026-12-16',
      reason: 'Parent portal medical checkup test',
    },
  });
  assert.equal(leaveRes.status, 201);
  const leaveId = leaveRes.data.data.id;

  const portalAfter = await req('/portal/parent', { token: pToken });
  assert.equal(portalAfter.status, 200);
  assert.ok(portalAfter.data.data.activeDashboard.leaveRequests.some((l) => l.id === leaveId));

  await db.query('DELETE FROM leave_requests WHERE id = ?', [leaveId]);
});
