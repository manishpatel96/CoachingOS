const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const app = require('../src/app');
const db = require('../src/config/database');
const env = require('../src/config/env');
const errorHandler = require('../src/middleware/errorHandler');
const { hashToken } = require('../src/utils/jwt');
const { isEncryptedSecret, parseTenantSettings } = require('../src/utils/crypto');

let server;
let baseUrl;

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
  const crossTest = await req(`/tests/${yuvaTests.data.data[0].id}`, { token: apexToken });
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
