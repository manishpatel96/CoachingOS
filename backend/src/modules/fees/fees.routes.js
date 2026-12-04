const express = require('express');
const { z } = require('zod');
const db = require('../../config/database');
const env = require('../../config/env');
const AppError = require('../../utils/AppError');
const asyncHandler = require('../../utils/asyncHandler');
const { recordAuditLog } = require('../../utils/audit');
const { streamFeeReceiptPdf } = require('../../utils/pdfGenerator');
const { optionalId } = require('../../utils/validators');
const {
  createRazorpayOrder,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} = require('../../services/paymentService');
const { getSandboxMessageStatus } = require('../../services/messagingService');
const { authenticate } = require('../../middleware/authenticate');
const { requirePermissions } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');

const router = express.Router();
const feesWebhookRouter = express.Router();

// ==========================================
// RAZORPAY GATEWAY WEBHOOK (/api/v1/webhooks/razorpay)
// ==========================================
feesWebhookRouter.post(
  '/razorpay',
  asyncHandler(async (req, res) => {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    if (!verifyRazorpayWebhookSignature({ rawBody, signature: String(signature || '') })) {
      throw new AppError('Invalid Razorpay webhook signature', 401, 'INVALID_WEBHOOK_SIGNATURE');
    }

    const event = req.body?.event;
    const entity = req.body?.payload?.payment?.entity;

    if (event === 'payment.captured' && entity?.order_id && entity?.id) {
      const orderRow = await db.queryOne('SELECT * FROM payment_orders WHERE gateway_order_id = ?', [
        entity.order_id,
      ]);
      if (orderRow && orderRow.status !== 'paid') {
        const expectedPaise = Math.round(Number(orderRow.amount) * 100);
        if (Number(entity.amount) >= expectedPaise) {
          await db.withTransaction(async (tx) => {
            await tx.query(
              "UPDATE payment_orders SET status = 'paid', gateway_payment_id = ?, paid_at = NOW() WHERE id = ?",
              [entity.id, orderRow.id]
            );

            if (orderRow.purpose === 'fee_payment' && orderRow.student_id) {
              const receiptNo = `RCPT-${Date.now().toString().slice(-7)}-${Math.floor(10 + Math.random() * 89)}`;
              await tx.query(
                `INSERT INTO fee_payments (tenant_id, student_id, student_fee_account_id, installment_id, receipt_no, amount, payment_method, transaction_ref, gateway_order_id, gateway_payment_id, gateway_signature_verified, is_mock, verification_status, verified_at, paid_at, notes)
                 VALUES (?, ?, ?, ?, ?, ?, 'razorpay', ?, ?, ?, 1, 0, 'verified', NOW(), NOW(), 'Verified via Razorpay Webhook')`,
                [
                  orderRow.tenant_id,
                  orderRow.student_id,
                  orderRow.entity_id,
                  orderRow.installment_id || null,
                  receiptNo,
                  orderRow.amount,
                  entity.id,
                  entity.order_id,
                  entity.id,
                ]
              );
              await recalculateAccountAndInstallments(tx, orderRow.tenant_id, orderRow.entity_id);
            } else if (orderRow.purpose === 'saas_invoice') {
              await tx.query(
                `UPDATE saas_invoices
                 SET status = 'paid', payment_method = 'razorpay', payment_ref = ?, gateway_payment_id = ?, gateway_signature_verified = 1, is_mock = 0, paid_at = NOW()
                 WHERE id = ? AND tenant_id = ?`,
                [entity.id, entity.id, orderRow.entity_id, orderRow.tenant_id]
              );
            }
          });
        }
      }
    }

    res.json({ success: true, received: true });
  })
);

router.use(authenticate, requireTenantContext);

async function verifyStudentAccess(req, studentId) {
  if (req.user.roles.some((r) => ['super_admin', 'institute_owner', 'branch_admin', 'accountant', 'receptionist'].includes(r))) {
    return true;
  }
  if (req.user.roles.includes('student')) {
    const row = await db.queryOne('SELECT id FROM students WHERE id = ? AND user_id = ? AND tenant_id = ?', [
      studentId,
      req.user.id,
      req.tenantId,
    ]);
    return Boolean(row);
  }
  if (req.user.roles.includes('parent')) {
    const row = await db.queryOne(
      `SELECT sp.student_id
       FROM parents p
       JOIN student_parents sp ON sp.parent_id = p.id
       WHERE p.user_id = ? AND sp.student_id = ? AND p.tenant_id = ?`,
      [req.user.id, studentId, req.tenantId]
    );
    return Boolean(row);
  }
  return false;
}

async function recalculateAccountAndInstallments(tx, tenantId, studentFeeAccountId) {
  const sumRow = await tx.queryOne(
    `SELECT COALESCE(SUM(amount), 0) AS verified_paid
     FROM fee_payments
     WHERE tenant_id = ? AND student_fee_account_id = ? AND verification_status = 'verified'`,
    [tenantId, studentFeeAccountId]
  );
  const totalPaid = Number(sumRow?.verified_paid || 0);
  const account = await tx.queryOne('SELECT * FROM student_fee_accounts WHERE id = ? AND tenant_id = ?', [
    studentFeeAccountId,
    tenantId,
  ]);
  if (!account) return;

  const installments = await tx.query(
    'SELECT * FROM fee_installments WHERE student_fee_account_id = ? AND tenant_id = ? ORDER BY installment_no ASC',
    [studentFeeAccountId, tenantId]
  );

  let remainingPool = totalPaid;
  let hasOverdue = false;
  const today = new Date().toISOString().slice(0, 10);

  for (const inst of installments) {
    const amt = Number(inst.amount);
    const allocated = Math.min(amt, Math.max(0, remainingPool));
    remainingPool -= allocated;
    const dueStr = new Date(inst.due_date).toISOString().slice(0, 10);
    let instStatus = 'pending';
    if (allocated >= amt - 0.01) instStatus = 'paid';
    else if (allocated > 0) instStatus = dueStr < today ? 'overdue' : 'partial';
    else if (dueStr < today) {
      instStatus = 'overdue';
      hasOverdue = true;
    }

    await tx.query('UPDATE fee_installments SET paid_amount = ?, status = ? WHERE id = ?', [
      allocated,
      instStatus,
      inst.id,
    ]);
  }

  let accStatus = 'unpaid';
  if (totalPaid >= Number(account.net_fee) - 0.01) accStatus = 'paid';
  else if (hasOverdue) accStatus = 'overdue';
  else if (totalPaid > 0) accStatus = 'partial';

  await tx.query('UPDATE student_fee_accounts SET paid_amount = ?, status = ? WHERE id = ?', [
    totalPaid,
    accStatus,
    studentFeeAccountId,
  ]);
}

// Fee Plans
router.get(
  '/plans',
  requirePermissions('fees.view'),
  asyncHandler(async (req, res) => {
    const rows = await db.query(
      `SELECT fp.*, c.name AS course_name
       FROM fee_plans fp
       LEFT JOIN courses c ON c.id = fp.course_id
       WHERE fp.tenant_id = ? ORDER BY fp.id DESC`,
      [req.tenantId]
    );
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/plans',
  requirePermissions('fees.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      course_id: optionalId(),
      name: z.string().min(2),
      total_amount: z.coerce.number().positive(),
      installments_count: z.coerce.number().int().min(1).max(12).default(3),
      description: z.string().optional(),
    });
    const body = schema.parse(req.body);
    if (body.course_id) {
      const course = await db.queryOne('SELECT id FROM courses WHERE id = ? AND tenant_id = ?', [
        body.course_id,
        req.tenantId,
      ]);
      if (!course) throw new AppError('Course not found in your institute', 400, 'INVALID_COURSE');
    }
    const r = await db.query(
      `INSERT INTO fee_plans (tenant_id, course_id, name, total_amount, installments_count, description)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.tenantId, body.course_id || null, body.name, body.total_amount, body.installments_count, body.description || null]
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  })
);

// Student Fee Accounts
router.get(
  '/accounts',
  requirePermissions('fees.view'),
  asyncHandler(async (req, res) => {
    const status = req.query.status;
    let sql = `
      SELECT sfa.*, s.name AS student_name, s.enrollment_id, s.phone AS student_phone,
             b.name AS batch_name, p.name AS parent_name, p.phone AS parent_phone,
             (sfa.net_fee - sfa.paid_amount) AS balance_due
      FROM student_fee_accounts sfa
      JOIN students s ON s.id = sfa.student_id
      LEFT JOIN batches b ON b.id = s.batch_id
      LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1
      LEFT JOIN parents p ON p.id = sp.parent_id
      WHERE sfa.tenant_id = ?
    `;
    const params = [req.tenantId];
    if (status && status !== 'all') {
      sql += ' AND sfa.status = ?';
      params.push(status);
    }
    sql += ' ORDER BY (sfa.net_fee - sfa.paid_amount) DESC';
    const rows = await db.query(sql, params);
    res.json({ success: true, data: rows });
  })
);

router.get(
  '/installments/pending',
  requirePermissions('fees.view'),
  asyncHandler(async (req, res) => {
    const rows = await db.query(
      `SELECT fi.*, s.name AS student_name, s.enrollment_id, p.name AS parent_name, p.phone AS parent_phone
       FROM fee_installments fi
       JOIN students s ON s.id = fi.student_id
       LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1
       LEFT JOIN parents p ON p.id = sp.parent_id
       WHERE fi.tenant_id = ? AND fi.status != 'paid'
       ORDER BY fi.due_date ASC`,
      [req.tenantId]
    );
    res.json({ success: true, data: rows });
  })
);

// Payments History
router.get(
  '/payments',
  requirePermissions('fees.view'),
  asyncHandler(async (req, res) => {
    const rows = await db.query(
      `SELECT fp.*, s.name AS student_name, s.enrollment_id, b.name AS batch_name, u.name AS verified_by_name
       FROM fee_payments fp
       JOIN students s ON s.id = fp.student_id
       LEFT JOIN batches b ON b.id = s.batch_id
       LEFT JOIN users u ON u.id = fp.verified_by
       WHERE fp.tenant_id = ?
       ORDER BY fp.paid_at DESC`,
      [req.tenantId]
    );
    res.json({ success: true, data: rows });
  })
);

// Collect Fee (Staff / Accountant)
router.post(
  '/collect',
  requirePermissions('fees.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      student_id: z.coerce.number(),
      installment_id: optionalId(),
      amount: z.coerce.number().positive(),
      payment_method: z.enum(['cash', 'upi', 'razorpay', 'bank_transfer', 'card', 'cheque']).default('upi'),
      transaction_ref: z.string().optional(),
      upi_vpa: z.string().optional(),
      notes: z.string().optional(),
    });
    const body = schema.parse(req.body);

    const result = await db.withTransaction(async (tx) => {
      const account = await tx.queryOne(
        'SELECT * FROM student_fee_accounts WHERE student_id = ? AND tenant_id = ?',
        [body.student_id, req.tenantId]
      );
      if (!account) throw new AppError('Student fee account not found', 404, 'FEE_ACCOUNT_NOT_FOUND');

      if (body.installment_id) {
        const inst = await tx.queryOne(
          'SELECT id FROM fee_installments WHERE id = ? AND student_fee_account_id = ? AND tenant_id = ?',
          [body.installment_id, account.id, req.tenantId]
        );
        if (!inst) throw new AppError('Invalid installment for this student fee account', 400, 'INVALID_INSTALLMENT');
      }

      const receiptNo = `RCPT-${Date.now().toString().slice(-7)}-${Math.floor(10 + Math.random() * 89)}`;
      const pRes = await tx.query(
        `INSERT INTO fee_payments (tenant_id, student_id, student_fee_account_id, installment_id, receipt_no, amount, payment_method, transaction_ref, upi_vpa, verification_status, verified_by, verified_at, paid_at, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', ?, NOW(), NOW(), ?, ?)`,
        [
          req.tenantId,
          body.student_id,
          account.id,
          body.installment_id || null,
          receiptNo,
          body.amount,
          body.payment_method,
          body.transaction_ref || null,
          body.upi_vpa || null,
          req.user.id,
          body.notes || 'Fee payment received',
          req.user.id,
        ]
      );

      await recalculateAccountAndInstallments(tx, req.tenantId, account.id);

      await tx.query(
        `INSERT INTO student_history (tenant_id, student_id, event_type, title, description, actor_user_id)
         VALUES (?, ?, 'fee_payment', 'Fee Payment Recorded', ?, ?)`,
        [req.tenantId, body.student_id, `Paid INR ${body.amount} via ${body.payment_method.toUpperCase()} (${receiptNo})`, req.user.id]
      );

      return { paymentId: pRes.insertId, receiptNo };
    });

    await recordAuditLog({
      tenantId: req.tenantId,
      userId: req.user.id,
      action: 'fees.collected',
      entityType: 'fee_payment',
      entityId: result.paymentId,
      details: { amount: body.amount, method: body.payment_method, receiptNo: result.receiptNo },
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, data: result });
  })
);

// Generate UPI Intent / Razorpay Order (Parent, Student, or Staff)
router.post(
  '/upi-intent',
  asyncHandler(async (req, res) => {
    const schema = z.object({
      student_id: z.coerce.number(),
      amount: z.coerce.number().positive(),
      installment_id: optionalId(),
    });
    const body = schema.parse(req.body);

    const allowed = await verifyStudentAccess(req, body.student_id);
    if (!allowed) throw new AppError('Access denied for this student fee account', 403, 'FORBIDDEN');

    const tenant = await db.queryOne('SELECT name, upi_id FROM tenants WHERE id = ?', [req.tenantId]);
    const student = await db.queryOne('SELECT name, enrollment_id FROM students WHERE id = ? AND tenant_id = ?', [
      body.student_id,
      req.tenantId,
    ]);
    if (!student) throw new AppError('Student not found', 404, 'NOT_FOUND');

    const account = await db.queryOne(
      'SELECT id FROM student_fee_accounts WHERE student_id = ? AND tenant_id = ?',
      [body.student_id, req.tenantId]
    );
    if (!account) throw new AppError('Fee account not found', 404, 'NOT_FOUND');

    const pa = tenant?.upi_id || env.integrations.defaultUpiId;
    const pn = encodeURIComponent(tenant?.name || 'CoachingOS');
    const tr = `COS${req.tenantId}S${body.student_id}T${Date.now().toString().slice(-6)}`;
    const tn = encodeURIComponent(`Fee-${student.enrollment_id}`);
    const upiUri = `upi://pay?pa=${encodeURIComponent(pa)}&pn=${pn}&am=${Number(body.amount).toFixed(2)}&cu=INR&tr=${tr}&tn=${tn}`;

    let gatewayOrder = null;
    try {
      gatewayOrder = await createRazorpayOrder({
        amountInr: body.amount,
        receipt: tr,
        notes: { tenantId: req.tenantId, studentId: body.student_id, purpose: 'fee_payment' },
      });

      await db.query(
        `INSERT INTO payment_orders (tenant_id, purpose, entity_id, student_id, installment_id, amount, currency, receipt_ref, gateway_order_id, mode, status, created_by)
         VALUES (?, 'fee_payment', ?, ?, ?, ?, ?, ?, ?, ?, 'created', ?)`,
        [
          req.tenantId,
          account.id,
          body.student_id,
          body.installment_id || null,
          body.amount,
          gatewayOrder.currency,
          tr,
          gatewayOrder.orderId,
          gatewayOrder.mode,
          req.user.id,
        ]
      );
    } catch (err) {
      if (err.code !== 'PAYMENT_GATEWAY_NOT_CONFIGURED') throw err;
    }

    res.json({
      success: true,
      data: {
        upiId: pa,
        merchantName: tenant?.name,
        amount: body.amount,
        transactionRef: tr,
        upiUri,
        razorpayOrderId: gatewayOrder?.orderId || null,
        razorpayKeyId: gatewayOrder?.keyId || null,
        gatewayMode: gatewayOrder?.mode || 'manual_upi_only',
        allowDemoPayment: env.integrations.allowPaymentDemo,
      },
    });
  })
);

// Create Server-Verified Razorpay Order for Fee Payment
router.post(
  '/razorpay/create-order',
  asyncHandler(async (req, res) => {
    const schema = z.object({
      student_id: z.coerce.number(),
      amount: z.coerce.number().positive(),
      installment_id: optionalId(),
    });
    const body = schema.parse(req.body);

    const allowed = await verifyStudentAccess(req, body.student_id);
    if (!allowed) throw new AppError('Access denied for this student fee account', 403, 'FORBIDDEN');

    const account = await db.queryOne(
      'SELECT id FROM student_fee_accounts WHERE student_id = ? AND tenant_id = ?',
      [body.student_id, req.tenantId]
    );
    if (!account) throw new AppError('Fee account not found', 404, 'NOT_FOUND');

    const receiptRef = `COS${req.tenantId}S${body.student_id}T${Date.now().toString().slice(-6)}`;
    const order = await createRazorpayOrder({
      amountInr: body.amount,
      receipt: receiptRef,
      notes: { tenantId: req.tenantId, studentId: body.student_id, purpose: 'fee_payment' },
    });

    await db.query(
      `INSERT INTO payment_orders (tenant_id, purpose, entity_id, student_id, installment_id, amount, currency, receipt_ref, gateway_order_id, mode, status, created_by)
       VALUES (?, 'fee_payment', ?, ?, ?, ?, ?, ?, ?, ?, 'created', ?)`,
      [
        req.tenantId,
        account.id,
        body.student_id,
        body.installment_id || null,
        body.amount,
        order.currency,
        receiptRef,
        order.orderId,
        order.mode,
        req.user.id,
      ]
    );

    res.status(201).json({
      success: true,
      data: {
        ...order,
        amount: body.amount,
        receiptRef,
      },
    });
  })
);

// Verify Razorpay Signature & Finalize Fee Payment (Never trusts frontend amount/status)
router.post(
  '/razorpay/verify',
  asyncHandler(async (req, res) => {
    const schema = z.object({
      razorpay_order_id: z.string().min(6),
      razorpay_payment_id: z.string().min(4),
      razorpay_signature: z.string().min(10),
    });
    const body = schema.parse(req.body || {});

    const orderRow = await db.queryOne(
      `SELECT * FROM payment_orders
       WHERE gateway_order_id = ? AND tenant_id = ? AND purpose = 'fee_payment'`,
      [body.razorpay_order_id, req.tenantId]
    );
    if (!orderRow) throw new AppError('Payment order not found', 404, 'PAYMENT_ORDER_NOT_FOUND');

    const allowed = await verifyStudentAccess(req, orderRow.student_id);
    if (!allowed) throw new AppError('Access denied for this student', 403, 'FORBIDDEN');
    if (orderRow.status === 'paid') {
      throw new AppError('Payment order has already been verified', 409, 'ORDER_ALREADY_PAID');
    }

    const sigValid = verifyRazorpayPaymentSignature({
      orderId: body.razorpay_order_id,
      paymentId: body.razorpay_payment_id,
      signature: body.razorpay_signature,
    });
    if (!sigValid) {
      await recordAuditLog({
        tenantId: req.tenantId,
        userId: req.user.id,
        action: 'fees.razorpay_signature_failed',
        entityType: 'payment_order',
        entityId: orderRow.id,
        details: { orderId: body.razorpay_order_id },
        ipAddress: req.ip,
      });
      throw new AppError('Invalid Razorpay payment signature', 400, 'INVALID_PAYMENT_SIGNATURE');
    }

    const isMock = orderRow.mode === 'mock_sandbox' ? 1 : 0;
    const receiptNo = `RCPT-${Date.now().toString().slice(-7)}-${Math.floor(10 + Math.random() * 89)}`;

    const paymentId = await db.withTransaction(async (tx) => {
      await tx.query(
        "UPDATE payment_orders SET status = 'paid', gateway_payment_id = ?, paid_at = NOW() WHERE id = ?",
        [body.razorpay_payment_id, orderRow.id]
      );

      const pRes = await tx.query(
        `INSERT INTO fee_payments (tenant_id, student_id, student_fee_account_id, installment_id, receipt_no, amount, payment_method, transaction_ref, gateway_order_id, gateway_payment_id, gateway_signature_verified, is_mock, verification_status, verified_at, paid_at, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, 'razorpay', ?, ?, ?, 1, ?, 'verified', NOW(), NOW(), ?, ?)`,
        [
          req.tenantId,
          orderRow.student_id,
          orderRow.entity_id,
          orderRow.installment_id || null,
          receiptNo,
          orderRow.amount,
          body.razorpay_payment_id,
          body.razorpay_order_id,
          body.razorpay_payment_id,
          isMock,
          isMock
            ? '[SANDBOX MOCK] Razorpay Checkout Signature Verified (Test Mode)'
            : 'Razorpay Checkout Payment Verified',
          req.user.id,
        ]
      );

      await recalculateAccountAndInstallments(tx, req.tenantId, orderRow.entity_id);
      return pRes.insertId;
    });

    await recordAuditLog({
      tenantId: req.tenantId,
      userId: req.user.id,
      action: 'fees.razorpay_verified',
      entityType: 'fee_payment',
      entityId: paymentId,
      details: { orderId: body.razorpay_order_id, paymentId: body.razorpay_payment_id, mode: orderRow.mode },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      data: {
        paymentId,
        receiptNo,
        verificationStatus: 'verified',
        mode: orderRow.mode,
        isMock: Boolean(isMock),
      },
    });
  })
);

// Submit Manual UPI UTR (or clearly labelled Sandbox Mock Demo ONLY in dev/test)
router.post(
  '/submit-upi',
  asyncHandler(async (req, res) => {
    const schema = z.object({
      student_id: z.coerce.number(),
      installment_id: optionalId(),
      amount: z.coerce.number().positive(),
      payment_method: z.enum(['upi', 'razorpay']).default('upi'),
      transaction_ref: z.string().min(4),
      upi_vpa: z.string().optional(),
      instant_razorpay_demo: z.boolean().optional().default(false),
    });
    const body = schema.parse(req.body);

    if (body.instant_razorpay_demo && !env.integrations.allowPaymentDemo) {
      throw new AppError(
        'Instant demo payment is disabled in production. Complete verified Razorpay checkout or submit a UPI UTR.',
        403,
        'DEMO_PAYMENT_DISABLED'
      );
    }

    const allowed = await verifyStudentAccess(req, body.student_id);
    if (!allowed) throw new AppError('Access denied for this student', 403, 'FORBIDDEN');

    const account = await db.queryOne(
      'SELECT * FROM student_fee_accounts WHERE student_id = ? AND tenant_id = ?',
      [body.student_id, req.tenantId]
    );
    if (!account) throw new AppError('Fee account not found', 404, 'NOT_FOUND');

    const receiptNo = `RCPT-${Date.now().toString().slice(-7)}-${Math.floor(10 + Math.random() * 89)}`;
    const isMockDemo = Boolean(body.instant_razorpay_demo && env.integrations.allowPaymentDemo);
    const verificationStatus = isMockDemo ? 'verified' : 'pending_verification';

    const paymentId = await db.withTransaction(async (tx) => {
      const pRes = await tx.query(
        `INSERT INTO fee_payments (tenant_id, student_id, student_fee_account_id, installment_id, receipt_no, amount, payment_method, transaction_ref, upi_vpa, gateway_signature_verified, is_mock, verification_status, verified_at, paid_at, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ${isMockDemo ? 'NOW()' : 'NULL'}, NOW(), ?, ?)`,
        [
          req.tenantId,
          body.student_id,
          account.id,
          body.installment_id || null,
          receiptNo,
          body.amount,
          body.payment_method,
          body.transaction_ref,
          body.upi_vpa || 'parent@upi',
          isMockDemo ? 1 : 0,
          verificationStatus,
          isMockDemo
            ? '[SANDBOX MOCK] Local Dev Demo Payment (Not Gateway Verified)'
            : 'Online UPI UTR submitted for accountant verification',
          req.user.id,
        ]
      );

      if (verificationStatus === 'verified') {
        await recalculateAccountAndInstallments(tx, req.tenantId, account.id);
      }
      return pRes.insertId;
    });

    res.status(201).json({
      success: true,
      data: {
        paymentId,
        receiptNo,
        verificationStatus,
        isMock: isMockDemo,
      },
    });
  })
);

// Verify / Reject Pending UPI Payment (Accountant / Owner)
router.patch(
  '/payments/:id/verify',
  requirePermissions('fees.manage'),
  asyncHandler(async (req, res) => {
    const paymentId = Number(req.params.id);
    const status = z.enum(['verified', 'rejected']).parse(req.body?.status);

    await db.withTransaction(async (tx) => {
      const payment = await tx.queryOne(
        'SELECT * FROM fee_payments WHERE id = ? AND tenant_id = ?',
        [paymentId, req.tenantId]
      );
      if (!payment) throw new AppError('Payment record not found', 404, 'NOT_FOUND');

      await tx.query(
        'UPDATE fee_payments SET verification_status = ?, verified_by = ?, verified_at = NOW() WHERE id = ?',
        [status, req.user.id, paymentId]
      );
      await recalculateAccountAndInstallments(tx, req.tenantId, payment.student_fee_account_id);
    });

    res.json({ success: true, message: `Payment marked as ${status}` });
  })
);

// Send Fee Reminders (WhatsApp + SMS logs)
router.post(
  '/reminders',
  requirePermissions('fees.manage'),
  asyncHandler(async (req, res) => {
    const studentId = req.body?.student_id ? Number(req.body.student_id) : null;
    let querySql = `
      SELECT sfa.student_id, (sfa.net_fee - sfa.paid_amount) AS due_amount, s.name AS student_name,
             p.id AS parent_id, p.name AS parent_name, p.phone AS parent_phone, p.user_id AS parent_user_id
      FROM student_fee_accounts sfa
      JOIN students s ON s.id = sfa.student_id
      LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1
      LEFT JOIN parents p ON p.id = sp.parent_id
      WHERE sfa.tenant_id = ? AND sfa.status IN ('unpaid', 'partial', 'overdue') AND (sfa.net_fee - sfa.paid_amount) > 0
    `;
    const params = [req.tenantId];
    if (studentId) {
      querySql += ' AND sfa.student_id = ?';
      params.push(studentId);
    }

    const dueList = await db.query(querySql, params);
    for (const item of dueList) {
      const msg = `Namaste ${item.parent_name || 'Parent'}, pending fee balance of INR ${Number(item.due_amount).toLocaleString('en-IN')} is due for ${item.student_name}. Pay securely via UPI on your Parent Portal.`;
      await db.query(
        `INSERT INTO communication_logs (tenant_id, recipient_type, recipient_id, recipient_name, recipient_phone, channel, direction, subject, message, status, created_by)
         VALUES (?, 'parent', ?, ?, ?, 'whatsapp', 'outbound', 'Automated Fee Reminder', ?, ?, ?)`,
        [req.tenantId, item.parent_id, item.parent_name || item.student_name, item.parent_phone || '', msg, getSandboxMessageStatus(), req.user.id]
      );
      if (item.parent_user_id) {
        await db.query(
          `INSERT INTO notifications (tenant_id, user_id, title, body, category, link)
           VALUES (?, ?, 'Fee Payment Reminder', ?, 'fees', '/parent-portal')`,
          [req.tenantId, item.parent_user_id, msg]
        );
      }
    }

    res.json({ success: true, data: { remindersSent: dueList.length } });
  })
);

// Download PDF Receipt
router.get(
  '/payments/:id/receipt.pdf',
  asyncHandler(async (req, res) => {
    const paymentId = Number(req.params.id);
    const payment = await db.queryOne('SELECT * FROM fee_payments WHERE id = ? AND tenant_id = ?', [
      paymentId,
      req.tenantId,
    ]);
    if (!payment) throw new AppError('Receipt not found', 404, 'NOT_FOUND');

    const allowed = await verifyStudentAccess(req, payment.student_id);
    if (!allowed) throw new AppError('Forbidden', 403, 'FORBIDDEN');

    const tenant = await db.queryOne('SELECT * FROM tenants WHERE id = ?', [req.tenantId]);
    const student = await db.queryOne(
      `SELECT s.*, b.name AS batch_name
       FROM students s LEFT JOIN batches b ON b.id = s.batch_id
       WHERE s.id = ?`,
      [payment.student_id]
    );
    const account = await db.queryOne('SELECT * FROM student_fee_accounts WHERE id = ?', [
      payment.student_fee_account_id,
    ]);
    const parent = await db.queryOne(
      `SELECT p.* FROM student_parents sp JOIN parents p ON p.id = sp.parent_id
       WHERE sp.student_id = ? ORDER BY sp.is_primary DESC LIMIT 1`,
      [payment.student_id]
    );

    streamFeeReceiptPdf(res, { tenant, payment, student, account, parent });
  })
);

// Expenses
router.get(
  '/expenses',
  requirePermissions('fees.view'),
  asyncHandler(async (req, res) => {
    const rows = await db.query(
      `SELECT e.*, b.name AS branch_name
       FROM expenses e LEFT JOIN branches b ON b.id = e.branch_id
       WHERE e.tenant_id = ? ORDER BY e.expense_date DESC`,
      [req.tenantId]
    );
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/expenses',
  requirePermissions('fees.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      branch_id: optionalId(),
      category: z.string().min(2),
      title: z.string().min(2),
      amount: z.coerce.number().positive(),
      expense_date: z.string(),
      payment_mode: z.string().default('bank_transfer'),
      notes: z.string().optional(),
    });
    const body = schema.parse(req.body);
    const r = await db.query(
      `INSERT INTO expenses (tenant_id, branch_id, category, title, amount, expense_date, payment_mode, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.tenantId, body.branch_id || null, body.category, body.title, body.amount, body.expense_date, body.payment_mode, body.notes || null, req.user.id]
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  })
);

module.exports = { feesRouter: router, feesWebhookRouter };
