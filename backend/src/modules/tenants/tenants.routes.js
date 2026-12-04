const express = require('express');
const { z } = require('zod');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const asyncHandler = require('../../utils/asyncHandler');
const { hashPassword } = require('../../utils/password');
const { recordAuditLog } = require('../../utils/audit');
const { encryptSecret, parseTenantSettings, redactTenant } = require('../../utils/crypto');
const { createRazorpayOrder, verifyRazorpayPaymentSignature } = require('../../services/paymentService');
const { authenticate } = require('../../middleware/authenticate');
const { requireRoles, requirePermissions } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');
const { provisionTenantRoles } = require('../roles/rbacBootstrap');

const platformRouter = express.Router();
const tenantRouter = express.Router();

// ==========================================
// PLATFORM SUPER ADMIN ROUTES (/api/v1/platform)
// ==========================================
platformRouter.use(authenticate, requireRoles('super_admin'));

platformRouter.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const stats = await db.queryOne(`
      SELECT
        COUNT(*) AS totalTenants,
        SUM(status = 'active') AS activeTenants,
        SUM(status = 'trial') AS trialTenants,
        SUM(status = 'suspended') AS suspendedTenants,
        COALESCE(SUM(monthly_support_fee), 0) AS projectedMrr
      FROM tenants
    `);
    const studentCount = await db.queryOne('SELECT COUNT(*) AS cnt FROM students');
    const userCount = await db.queryOne('SELECT COUNT(*) AS cnt FROM users WHERE tenant_id IS NOT NULL');
    const feeTotal = await db.queryOne(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM fee_payments WHERE verification_status = 'verified'"
    );
    const saasRevenue = await db.queryOne(
      "SELECT COALESCE(SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END), 0) AS collected, COALESCE(SUM(CASE WHEN status != 'paid' THEN amount ELSE 0 END), 0) AS pending FROM saas_invoices"
    );
    const openTickets = await db.queryOne(
      "SELECT COUNT(*) AS cnt FROM support_tickets WHERE status IN ('open', 'in_progress')"
    );
    const testCount = await db.queryOne('SELECT COUNT(*) AS cnt FROM online_tests');

    const recentLogs = await db.query(
      `SELECT a.id, a.action, a.entity_type, a.created_at, u.name AS actor_name, t.name AS tenant_name
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN tenants t ON t.id = a.tenant_id
       ORDER BY a.created_at DESC LIMIT 12`
    );

    res.json({
      success: true,
      data: {
        stats: {
          ...stats,
          totalStudents: Number(studentCount?.cnt || 0),
          totalUsers: Number(userCount?.cnt || 0),
          totalPlatformCollections: Number(feeTotal?.total || 0),
          saasRevenueCollected: Number(saasRevenue?.collected || 0),
          saasRevenuePending: Number(saasRevenue?.pending || 0),
          openSupportTickets: Number(openTickets?.cnt || 0),
          totalOnlineTests: Number(testCount?.cnt || 0),
        },
        recentLogs,
      },
    });
  })
);

platformRouter.get(
  '/plans',
  asyncHandler(async (_req, res) => {
    const plans = await db.query('SELECT * FROM saas_plans ORDER BY setup_fee ASC');
    res.json({ success: true, data: plans });
  })
);

platformRouter.get(
  '/tenants',
  asyncHandler(async (_req, res) => {
    const rows = await db.query(`
      SELECT t.*,
        (SELECT COUNT(*) FROM students s WHERE s.tenant_id = t.id) AS student_count,
        (SELECT COUNT(*) FROM users u WHERE u.tenant_id = t.id) AS user_count,
        (SELECT COUNT(*) FROM online_tests ot WHERE ot.tenant_id = t.id) AS test_count,
        (SELECT COALESCE(SUM(fp.amount), 0) FROM fee_payments fp WHERE fp.tenant_id = t.id AND fp.verification_status = 'verified') AS total_collected
      FROM tenants t
      ORDER BY t.created_at DESC
    `);
    res.json({ success: true, data: rows.map(redactTenant) });
  })
);

const createTenantSchema = z.object({
  name: z.string().min(2),
  slug: z.string().min(2).regex(/^[a-z0-9-]+$/).optional(),
  email: z.string().email(),
  phone: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  plan: z.enum(['starter', 'growth', 'enterprise']).default('growth'),
  status: z.enum(['active', 'trial', 'suspended']).default('active'),
  setup_fee: z.coerce.number().min(0).default(5000),
  monthly_support_fee: z.coerce.number().min(0).default(500),
  primary_color: z.string().optional().default('#2563eb'),
  tagline: z.string().optional(),
  ownerName: z.string().min(2),
  ownerEmail: z.string().email(),
  ownerPassword: z.string().min(6),
});

platformRouter.post(
  '/tenants',
  asyncHandler(async (req, res) => {
    const body = createTenantSchema.parse(req.body);
    const existingEmail = await db.queryOne('SELECT id FROM users WHERE email = ?', [
      body.ownerEmail.trim().toLowerCase(),
    ]);
    if (existingEmail) throw new AppError('Owner email already registered', 409, 'EMAIL_EXISTS');

    const baseSlug =
      body.slug ||
      body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
    const slugExists = await db.queryOne('SELECT id FROM tenants WHERE slug = ?', [baseSlug]);
    const finalSlug = slugExists ? `${baseSlug}-${Math.floor(100 + Math.random() * 900)}` : baseSlug;
    const passHash = await hashPassword(body.ownerPassword);

    const created = await db.withTransaction(async (tx) => {
      const tRes = await tx.query(
        `INSERT INTO tenants (name, slug, email, phone, city, state, plan, status, setup_fee, monthly_support_fee, primary_color, tagline, subscription_ends_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 365 DAY))`,
        [
          body.name,
          finalSlug,
          body.email.trim().toLowerCase(),
          body.phone || null,
          body.city || 'Ahmedabad',
          body.state || 'Gujarat',
          body.plan,
          body.status,
          body.setup_fee,
          body.monthly_support_fee,
          body.primary_color,
          body.tagline || `${body.name} Online Test & Coaching Platform`,
        ]
      );
      const tenantId = tRes.insertId;

      const bRes = await tx.query(
        `INSERT INTO branches (tenant_id, name, code, city, phone, is_main, status)
         VALUES (?, 'Main Campus', 'MAIN', ?, ?, 1, 'active')`,
        [tenantId, body.city || 'Ahmedabad', body.phone || null]
      );

      await tx.query(
        `INSERT INTO academic_sessions (tenant_id, name, start_date, end_date, is_current, status)
         VALUES (?, '2026-27', '2026-04-01', '2027-03-31', 1, 'active')`,
        [tenantId]
      );

      const roleMap = await provisionTenantRoles(tx, tenantId);

      const uRes = await tx.query(
        `INSERT INTO users (tenant_id, branch_id, name, email, phone, password_hash, designation, status)
         VALUES (?, ?, ?, ?, ?, ?, 'Institute Owner', 'active')`,
        [tenantId, bRes.insertId, body.ownerName, body.ownerEmail.trim().toLowerCase(), body.phone || null, passHash]
      );

      await tx.query('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [
        uRes.insertId,
        roleMap.institute_owner,
      ]);

      // Automatically generate One-Time Setup Fee Invoice (₹5,000) + First Monthly Support Invoice (₹500)
      if (body.setup_fee > 0) {
        await tx.query(
          `INSERT INTO saas_invoices (tenant_id, invoice_no, billing_type, title, amount, due_date, status)
           VALUES (?, ?, 'setup_fee', 'White-Label AI Test App One-Time Setup', ?, CURDATE(), 'pending')`,
          [tenantId, `INV-SETUP-${tenantId}-${Date.now().toString().slice(-4)}`, body.setup_fee]
        );
      }
      if (body.monthly_support_fee > 0) {
        await tx.query(
          `INSERT INTO saas_invoices (tenant_id, invoice_no, billing_type, title, amount, due_date, status)
           VALUES (?, ?, 'monthly_support', 'Monthly Maintenance & AI Test Support', ?, DATE_ADD(CURDATE(), INTERVAL 30 DAY), 'pending')`,
          [tenantId, `INV-SUP-${tenantId}-${Date.now().toString().slice(-4)}`, body.monthly_support_fee]
        );
      }

      return { tenantId, ownerUserId: uRes.insertId, slug: finalSlug };
    });

    await recordAuditLog({
      tenantId: created.tenantId,
      userId: req.user.id,
      action: 'platform.tenant.created',
      entityType: 'tenant',
      entityId: created.tenantId,
      details: { name: body.name, plan: body.plan },
      ipAddress: req.ip,
    });

    const tenant = await db.queryOne('SELECT * FROM tenants WHERE id = ?', [created.tenantId]);
    res.status(201).json({ success: true, data: redactTenant(tenant) });
  })
);

platformRouter.patch(
  '/tenants/:id',
  asyncHandler(async (req, res) => {
    const tenantId = Number(req.params.id);
    const schema = z.object({
      plan: z.enum(['starter', 'growth', 'enterprise']).optional(),
      status: z.enum(['active', 'trial', 'suspended']).optional(),
      subscriptionEndsAt: z.string().optional(),
      setup_fee: z.coerce.number().optional(),
      monthly_support_fee: z.coerce.number().optional(),
    });
    const body = schema.parse(req.body);

    const existing = await db.queryOne('SELECT * FROM tenants WHERE id = ?', [tenantId]);
    if (!existing) throw new AppError('Institute not found', 404, 'NOT_FOUND');

    await db.query(
      `UPDATE tenants
       SET plan = COALESCE(?, plan),
           status = COALESCE(?, status),
           subscription_ends_at = COALESCE(?, subscription_ends_at),
           setup_fee = COALESCE(?, setup_fee),
           monthly_support_fee = COALESCE(?, monthly_support_fee)
       WHERE id = ?`,
      [body.plan || null, body.status || null, body.subscriptionEndsAt || null, body.setup_fee ?? null, body.monthly_support_fee ?? null, tenantId]
    );

    const updated = await db.queryOne('SELECT * FROM tenants WHERE id = ?', [tenantId]);
    res.json({ success: true, data: redactTenant(updated) });
  })
);

// SaaS Invoices (Platform Billing)
platformRouter.get(
  '/invoices',
  asyncHandler(async (_req, res) => {
    const rows = await db.query(
      `SELECT si.*, t.name AS tenant_name, t.slug AS tenant_slug
       FROM saas_invoices si
       JOIN tenants t ON t.id = si.tenant_id
       ORDER BY si.created_at DESC`
    );
    res.json({ success: true, data: rows });
  })
);

platformRouter.post(
  '/invoices',
  asyncHandler(async (req, res) => {
    const schema = z.object({
      tenant_id: z.coerce.number(),
      billing_type: z.enum(['setup_fee', 'monthly_support', 'plan_upgrade', 'ai_addon']).default('monthly_support'),
      title: z.string().min(2),
      amount: z.coerce.number().positive(),
      due_date: z.string(),
    });
    const body = schema.parse(req.body);
    const invNo = `INV-${body.tenant_id}-${Date.now().toString().slice(-6)}`;
    const r = await db.query(
      `INSERT INTO saas_invoices (tenant_id, invoice_no, billing_type, title, amount, due_date, status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [body.tenant_id, invNo, body.billing_type, body.title, body.amount, body.due_date]
    );
    res.status(201).json({ success: true, data: { id: r.insertId, invoice_no: invNo } });
  })
);

platformRouter.patch(
  '/invoices/:id/pay',
  asyncHandler(async (req, res) => {
    const invoiceId = Number(req.params.id);
    const schema = z.object({
      payment_ref: z
        .string()
        .trim()
        .min(6, 'Verified bank/UTR/gateway reference (minimum 6 characters) is required'),
      payment_method: z.enum(['bank_transfer', 'upi', 'razorpay', 'cheque']).default('bank_transfer'),
    });
    const body = schema.parse(req.body || {});

    const invoice = await db.queryOne('SELECT * FROM saas_invoices WHERE id = ?', [invoiceId]);
    if (!invoice) throw new AppError('Invoice not found', 404, 'NOT_FOUND');
    if (invoice.status === 'paid') throw new AppError('Invoice is already marked paid', 400, 'ALREADY_PAID');

    await db.query(
      `UPDATE saas_invoices
       SET status = 'paid',
           payment_ref = ?,
           payment_method = ?,
           verified_by = ?,
           paid_at = NOW()
       WHERE id = ?`,
      [body.payment_ref, body.payment_method, req.user.id, invoiceId]
    );

    await recordAuditLog({
      tenantId: invoice.tenant_id,
      userId: req.user.id,
      action: 'platform.invoice.verified_paid',
      entityType: 'saas_invoice',
      entityId: invoiceId,
      details: { paymentRef: body.payment_ref, paymentMethod: body.payment_method },
      ipAddress: req.ip,
    });

    res.json({ success: true, message: 'Invoice verified and marked paid' });
  })
);

// Support & Maintenance Tickets (Platform View)
platformRouter.get(
  '/tickets',
  asyncHandler(async (_req, res) => {
    const rows = await db.query(
      `SELECT st.*, t.name AS tenant_name, u.name AS reporter_name
       FROM support_tickets st
       JOIN tenants t ON t.id = st.tenant_id
       LEFT JOIN users u ON u.id = st.created_by
       ORDER BY FIELD(st.status, 'open', 'in_progress', 'resolved', 'closed'), st.created_at DESC`
    );
    res.json({ success: true, data: rows });
  })
);

platformRouter.patch(
  '/tickets/:id',
  asyncHandler(async (req, res) => {
    const schema = z.object({
      status: z.enum(['open', 'in_progress', 'resolved', 'closed']),
      resolution_notes: z.string().optional(),
    });
    const body = schema.parse(req.body);
    await db.query(
      `UPDATE support_tickets
       SET status = ?, resolution_notes = COALESCE(?, resolution_notes),
           resolved_at = ${body.status === 'resolved' || body.status === 'closed' ? 'NOW()' : 'NULL'}
       WHERE id = ?`,
      [body.status, body.resolution_notes || null, Number(req.params.id)]
    );
    res.json({ success: true, message: 'Ticket updated' });
  })
);

// ==========================================
// TENANT SELF-PROFILE, BRANDING, BILLING & SUPPORT (/api/v1/tenants)
// ==========================================
tenantRouter.use(authenticate, requireTenantContext);

tenantRouter.get(
  '/current',
  asyncHandler(async (req, res) => {
    const tenant = await db.queryOne('SELECT * FROM tenants WHERE id = ?', [req.tenantId]);
    if (!tenant) throw new AppError('Institute not found', 404, 'NOT_FOUND');
    res.json({
      success: true,
      data: redactTenant(tenant),
    });
  })
);

tenantRouter.patch(
  '/current',
  requirePermissions('institute.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      name: z.string().min(2).optional(),
      email: z.string().email().optional(),
      phone: z.string().optional(),
      address: z.string().optional(),
      city: z.string().optional(),
      state: z.string().optional(),
      upi_id: z.string().optional(),
      instagram_handle: z.string().optional(),
      logo_url: z.string().optional().nullable(),
      primary_color: z.string().optional(),
      secondary_color: z.string().optional(),
      tagline: z.string().optional(),
      custom_domain: z.string().optional().nullable(),
      gemini_api_key: z.string().optional(),
      clear_gemini_key: z.boolean().optional(),
      meta_app_secret: z.string().optional(),
      clear_meta_secret: z.boolean().optional(),
      whatsapp_enabled: z.boolean().optional(),
      sms_enabled: z.boolean().optional(),
    });
    const body = schema.parse(req.body);

    const current = await db.queryOne('SELECT settings_json FROM tenants WHERE id = ?', [req.tenantId]);
    const settings = parseTenantSettings(current?.settings_json);
    if (body.clear_gemini_key) {
      delete settings.geminiApiKey;
    } else if (body.gemini_api_key !== undefined && body.gemini_api_key.trim() !== '') {
      settings.geminiApiKey = encryptSecret(body.gemini_api_key);
    }

    if (body.clear_meta_secret) {
      delete settings.metaAppSecret;
    } else if (body.meta_app_secret !== undefined && body.meta_app_secret.trim() !== '') {
      settings.metaAppSecret = encryptSecret(body.meta_app_secret);
    }

    await db.query(
      `UPDATE tenants
       SET name = COALESCE(?, name),
           email = COALESCE(?, email),
           phone = COALESCE(?, phone),
           address = COALESCE(?, address),
           city = COALESCE(?, city),
           state = COALESCE(?, state),
           upi_id = COALESCE(?, upi_id),
           instagram_handle = COALESCE(?, instagram_handle),
           logo_url = COALESCE(?, logo_url),
           primary_color = COALESCE(?, primary_color),
           secondary_color = COALESCE(?, secondary_color),
           tagline = COALESCE(?, tagline),
           custom_domain = COALESCE(?, custom_domain),
           settings_json = ?,
           whatsapp_enabled = COALESCE(?, whatsapp_enabled),
           sms_enabled = COALESCE(?, sms_enabled)
       WHERE id = ?`,
      [
        body.name ?? null,
        body.email ?? null,
        body.phone ?? null,
        body.address ?? null,
        body.city ?? null,
        body.state ?? null,
        body.upi_id ?? null,
        body.instagram_handle ?? null,
        body.logo_url ?? null,
        body.primary_color ?? null,
        body.secondary_color ?? null,
        body.tagline ?? null,
        body.custom_domain ?? null,
        JSON.stringify(settings),
        typeof body.whatsapp_enabled === 'boolean' ? (body.whatsapp_enabled ? 1 : 0) : null,
        typeof body.sms_enabled === 'boolean' ? (body.sms_enabled ? 1 : 0) : null,
        req.tenantId,
      ]
    );

    const updated = await db.queryOne('SELECT * FROM tenants WHERE id = ?', [req.tenantId]);
    res.json({ success: true, data: redactTenant(updated) });
  })
);

tenantRouter.get(
  '/invoices',
  requirePermissions('institute.manage'),
  asyncHandler(async (req, res) => {
    const rows = await db.query(
      'SELECT * FROM saas_invoices WHERE tenant_id = ? ORDER BY created_at DESC',
      [req.tenantId]
    );
    res.json({ success: true, data: rows });
  })
);

async function verifySaasInvoiceGatewayPayment({ req, invoiceId, orderId, paymentId, signature }) {
  const invoice = await db.queryOne(
    'SELECT * FROM saas_invoices WHERE id = ? AND tenant_id = ?',
    [invoiceId, req.tenantId]
  );
  if (!invoice) throw new AppError('Invoice not found', 404, 'NOT_FOUND');
  if (invoice.status === 'paid') throw new AppError('Invoice is already paid', 400, 'ALREADY_PAID');

  const order = await db.queryOne(
    `SELECT * FROM payment_orders
     WHERE gateway_order_id = ? AND tenant_id = ? AND purpose = 'saas_invoice' AND entity_id = ?`,
    [orderId, req.tenantId, invoiceId]
  );
  if (!order) {
    throw new AppError('Payment order not found for this invoice', 404, 'PAYMENT_ORDER_NOT_FOUND');
  }
  if (order.status === 'paid') {
    throw new AppError('Payment order already processed', 409, 'ORDER_ALREADY_PAID');
  }

  const sigValid = verifyRazorpayPaymentSignature({
    orderId,
    paymentId,
    signature,
  });
  if (!sigValid) {
    await recordAuditLog({
      tenantId: req.tenantId,
      userId: req.user.id,
      action: 'tenant.invoice.signature_failed',
      entityType: 'saas_invoice',
      entityId: invoiceId,
      details: { orderId },
      ipAddress: req.ip,
    });
    throw new AppError('Invalid Razorpay payment signature', 400, 'INVALID_PAYMENT_SIGNATURE');
  }

  const isMock = order.mode === 'mock_sandbox' ? 1 : 0;

  await db.withTransaction(async (tx) => {
    await tx.query(
      "UPDATE payment_orders SET status = 'paid', gateway_payment_id = ?, paid_at = NOW() WHERE id = ?",
      [paymentId, order.id]
    );
    await tx.query(
      `UPDATE saas_invoices
       SET status = 'paid',
           payment_method = 'razorpay',
           payment_ref = ?,
           gateway_order_id = ?,
           gateway_payment_id = ?,
           gateway_signature_verified = 1,
           is_mock = ?,
           paid_at = NOW()
       WHERE id = ? AND tenant_id = ?`,
      [paymentId, orderId, paymentId, isMock, invoiceId, req.tenantId]
    );
  });

  await recordAuditLog({
    tenantId: req.tenantId,
    userId: req.user.id,
    action: 'tenant.invoice.verified_paid',
    entityType: 'saas_invoice',
    entityId: invoiceId,
    details: { orderId, paymentId, mode: order.mode },
    ipAddress: req.ip,
  });

  return { status: 'paid', mode: order.mode, isMock: Boolean(isMock) };
}

tenantRouter.post(
  '/invoices/:id/create-order',
  requirePermissions('institute.manage'),
  asyncHandler(async (req, res) => {
    const invoiceId = Number(req.params.id);
    const invoice = await db.queryOne(
      'SELECT * FROM saas_invoices WHERE id = ? AND tenant_id = ?',
      [invoiceId, req.tenantId]
    );
    if (!invoice) throw new AppError('Invoice not found', 404, 'NOT_FOUND');
    if (invoice.status === 'paid') throw new AppError('Invoice is already paid', 400, 'ALREADY_PAID');

    const order = await createRazorpayOrder({
      amountInr: Number(invoice.amount),
      receipt: invoice.invoice_no,
      notes: { tenantId: req.tenantId, invoiceId: invoice.id, purpose: 'saas_invoice' },
    });

    await db.query(
      `INSERT INTO payment_orders (tenant_id, purpose, entity_id, amount, currency, receipt_ref, gateway_order_id, mode, status, created_by)
       VALUES (?, 'saas_invoice', ?, ?, ?, ?, ?, ?, 'created', ?)`,
      [
        req.tenantId,
        invoice.id,
        Number(invoice.amount),
        order.currency,
        invoice.invoice_no,
        order.orderId,
        order.mode,
        req.user.id,
      ]
    );

    await db.query('UPDATE saas_invoices SET gateway_order_id = ? WHERE id = ?', [order.orderId, invoice.id]);

    res.json({
      success: true,
      data: {
        invoiceId: invoice.id,
        invoiceNo: invoice.invoice_no,
        amount: Number(invoice.amount),
        ...order,
      },
    });
  })
);

tenantRouter.post(
  '/invoices/:id/verify-payment',
  requirePermissions('institute.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      razorpay_order_id: z.string().min(6),
      razorpay_payment_id: z.string().min(4),
      razorpay_signature: z.string().min(10),
    });
    const body = schema.parse(req.body || {});
    const result = await verifySaasInvoiceGatewayPayment({
      req,
      invoiceId: Number(req.params.id),
      orderId: body.razorpay_order_id,
      paymentId: body.razorpay_payment_id,
      signature: body.razorpay_signature,
    });
    res.json({ success: true, data: result, message: 'Subscription payment verified cleanly' });
  })
);

tenantRouter.post(
  '/invoices/:id/pay',
  requirePermissions('institute.manage'),
  asyncHandler(async (req, res) => {
    const invoiceId = Number(req.params.id);
    const body = req.body || {};

    if (body.razorpay_order_id && body.razorpay_payment_id && body.razorpay_signature) {
      const schema = z.object({
        razorpay_order_id: z.string().min(6),
        razorpay_payment_id: z.string().min(4),
        razorpay_signature: z.string().min(10),
      });
      const parsed = schema.parse(body);
      const result = await verifySaasInvoiceGatewayPayment({
        req,
        invoiceId,
        orderId: parsed.razorpay_order_id,
        paymentId: parsed.razorpay_payment_id,
        signature: parsed.razorpay_signature,
      });
      return res.json({ success: true, data: result, message: 'Subscription payment verified cleanly' });
    }

    if (body.manual_utr) {
      const { manual_utr } = z
        .object({
          manual_utr: z.string().trim().min(6, 'Valid UTR / bank reference (min 6 chars) is required'),
        })
        .parse(body);

      const invoice = await db.queryOne(
        'SELECT * FROM saas_invoices WHERE id = ? AND tenant_id = ?',
        [invoiceId, req.tenantId]
      );
      if (!invoice) throw new AppError('Invoice not found', 404, 'NOT_FOUND');
      if (invoice.status === 'paid') throw new AppError('Invoice is already paid', 400, 'ALREADY_PAID');

      await db.query(
        `UPDATE saas_invoices
         SET status = 'pending_verification', payment_method = 'upi', payment_ref = ?
         WHERE id = ? AND tenant_id = ?`,
        [manual_utr, invoiceId, req.tenantId]
      );

      return res.json({
        success: true,
        data: { status: 'pending_verification', paymentRef: manual_utr },
        message: 'Payment UTR submitted and queued for Platform billing verification.',
      });
    }

    throw new AppError(
      'Direct invoice completion is disabled. Verify via Razorpay checkout or submit a manual UTR for review.',
      400,
      'PAYMENT_VERIFICATION_REQUIRED'
    );
  })
);

tenantRouter.get(
  '/tickets',
  asyncHandler(async (req, res) => {
    const rows = await db.query(
      'SELECT * FROM support_tickets WHERE tenant_id = ? ORDER BY created_at DESC',
      [req.tenantId]
    );
    res.json({ success: true, data: rows });
  })
);

tenantRouter.post(
  '/tickets',
  asyncHandler(async (req, res) => {
    const schema = z.object({
      subject: z.string().min(3),
      category: z.enum(['technical', 'ai_test', 'whatsapp', 'billing', 'branding', 'other']).default('technical'),
      priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
      description: z.string().min(5),
    });
    const body = schema.parse(req.body);
    const r = await db.query(
      `INSERT INTO support_tickets (tenant_id, created_by, subject, category, priority, description, status)
       VALUES (?, ?, ?, ?, ?, ?, 'open')`,
      [req.tenantId, req.user.id, body.subject, body.category, body.priority, body.description]
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  })
);

module.exports = { platformRouter, tenantRouter };
