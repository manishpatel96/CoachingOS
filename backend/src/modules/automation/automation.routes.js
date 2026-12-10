const express = require('express');
const { z } = require('zod');
const db = require('../../config/database');
const env = require('../../config/env');
const AppError = require('../../utils/AppError');
const asyncHandler = require('../../utils/asyncHandler');
const { decryptSecret, parseTenantSettings, verifyHmacSha256 } = require('../../utils/crypto');
const { authenticate } = require('../../middleware/authenticate');
const { requirePermissions } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');

const router = express.Router();
const webhookRouter = express.Router();

async function processInstagramComment({ tenantId, tenantSlug, username, postTitle, commentText }) {
  const rules = await db.query(
    'SELECT * FROM instagram_rules WHERE tenant_id = ? AND is_active = 1 ORDER BY id ASC',
    [tenantId]
  );

  const normalized = commentText.toLowerCase();
  const matchedRule = rules.find((rule) => {
    const kw = rule.keyword.toLowerCase();
    return rule.match_type === 'exact' ? normalized.trim() === kw : normalized.includes(kw);
  });

  if (!matchedRule) {
    const logRes = await db.query(
      `INSERT INTO instagram_comment_logs (tenant_id, rule_id, instagram_username, post_title, comment_text, auto_reply_text, status)
       VALUES (?, NULL, ?, ?, ?, NULL, 'ignored')`,
      [tenantId, username, postTitle || 'Coaching Reel', commentText]
    );
    return { matched: false, logId: logRes.insertId, reply: null, leadId: null };
  }

  const replyText = matchedRule.reply_template
    .replace(/\{\{username\}\}/g, username)
    .replace(/\{\{tenant_slug\}\}/g, tenantSlug || '');

  let leadEnquiryId = null;
  if (matchedRule.auto_capture_lead) {
    const enqRes = await db.query(
      `INSERT INTO enquiries (tenant_id, student_name, phone, source, status, notes, instagram_username)
       VALUES (?, ?, 'Instagram DM Pending', 'instagram', 'new', ?, ?)`,
      [
        tenantId,
        username.replace(/^@/, ''),
        `Auto-captured from Instagram comment "${commentText}" on "${postTitle || 'Post'}"`,
        username,
      ]
    );
    leadEnquiryId = enqRes.insertId;
  }

  await db.query('UPDATE instagram_rules SET triggers_count = triggers_count + 1 WHERE id = ?', [
    matchedRule.id,
  ]);

  const logRes = await db.query(
    `INSERT INTO instagram_comment_logs (tenant_id, rule_id, instagram_username, post_title, comment_text, auto_reply_text, lead_enquiry_id, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'replied')`,
    [tenantId, matchedRule.id, username, postTitle || 'Instagram Post', commentText, replyText, leadEnquiryId]
  );

  return {
    matched: true,
    ruleKeyword: matchedRule.keyword,
    logId: logRes.insertId,
    reply: replyText,
    leadId: leadEnquiryId,
  };
}

// ==========================================
// PUBLIC INSTAGRAM WEBHOOK (/api/v1/webhooks/instagram/:tenantSlug)
// ==========================================
webhookRouter.get(
  '/instagram/:tenantSlug',
  asyncHandler(async (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    const expectedToken = env.integrations.metaVerifyToken;
    if (mode === 'subscribe' && expectedToken && token === expectedToken && challenge) {
      return res.status(200).send(String(challenge));
    }
    throw new AppError('Webhook verification failed', 403, 'WEBHOOK_VERIFY_FAILED');
  })
);

webhookRouter.post(
  '/instagram/:tenantSlug',
  asyncHandler(async (req, res) => {
    const tenant = await db.queryOne(
      'SELECT id, slug, settings_json FROM tenants WHERE slug = ? AND status != ?',
      [req.params.tenantSlug, 'suspended']
    );
    if (!tenant) throw new AppError('Institute not found', 404, 'NOT_FOUND');

    const settings = parseTenantSettings(tenant.settings_json);
    const tenantSecret = decryptSecret(settings.metaAppSecret || '');
    const webhookSecret = tenantSecret || env.integrations.metaAppSecret;
    const signatureHeader = req.headers['x-hub-signature-256'];
    const allowUnsignedDev =
      !env.isProduction && !webhookSecret && process.env.WEBHOOK_ALLOW_UNSIGNED_DEV === 'true';

    if (!signatureHeader) {
      if (!allowUnsignedDev) {
        throw new AppError(
          'Missing webhook signature (X-Hub-Signature-256)',
          401,
          'MISSING_WEBHOOK_SIGNATURE'
        );
      }
    } else {
      const payloadBuffer = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
      const valid = verifyHmacSha256({
        secret: webhookSecret,
        rawBody: payloadBuffer,
        signatureHeader: String(signatureHeader),
        prefix: 'sha256=',
      });
      if (!valid) {
        throw new AppError('Invalid webhook signature', 401, 'INVALID_WEBHOOK_SIGNATURE');
      }
    }

    const schema = z.object({
      username: z.string().min(2),
      post_title: z.string().optional(),
      comment_text: z.string().min(1),
    });
    const body = schema.parse(req.body);
    const result = await processInstagramComment({
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      username: body.username.startsWith('@') ? body.username : `@${body.username}`,
      postTitle: body.post_title,
      commentText: body.comment_text,
    });

    res.json({ success: true, data: result });
  })
);

// ==========================================
// AUTHENTICATED AUTOMATION & INSTAGRAM ROUTES
// ==========================================
router.use(authenticate, requireTenantContext);

router.get(
  '/workflows',
  requirePermissions('automation.manage'),
  asyncHandler(async (req, res) => {
    const workflows = await db.query(
      'SELECT * FROM automation_workflows WHERE tenant_id = ? ORDER BY id ASC',
      [req.tenantId]
    );
    const logs = await db.query(
      `SELECT al.*, aw.name AS workflow_name
       FROM automation_logs al
       JOIN automation_workflows aw ON aw.id = al.workflow_id
       WHERE al.tenant_id = ?
       ORDER BY al.created_at DESC LIMIT 30`,
      [req.tenantId]
    );
    res.json({ success: true, data: { workflows, logs } });
  })
);

router.post(
  '/workflows',
  requirePermissions('automation.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      name: z.string().min(2),
      trigger_event: z.enum([
        'enquiry_created',
        'student_absent',
        'fee_overdue',
        'exam_published',
        'admission_confirmed',
        'instagram_comment',
      ]),
      action_type: z.enum(['send_whatsapp', 'send_sms', 'create_followup', 'notify_staff']).default('send_whatsapp'),
      template_message: z.string().min(5),
    });
    const body = schema.parse(req.body);
    const r = await db.query(
      `INSERT INTO automation_workflows (tenant_id, name, trigger_event, action_type, template_message, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [req.tenantId, body.name, body.trigger_event, body.action_type, body.template_message]
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  })
);

router.patch(
  '/workflows/:id/toggle',
  requirePermissions('automation.manage'),
  asyncHandler(async (req, res) => {
    const wf = await db.queryOne('SELECT id, is_active FROM automation_workflows WHERE id = ? AND tenant_id = ?', [
      Number(req.params.id),
      req.tenantId,
    ]);
    if (!wf) throw new AppError('Workflow not found', 404, 'NOT_FOUND');
    const nextState = wf.is_active ? 0 : 1;
    await db.query('UPDATE automation_workflows SET is_active = ? WHERE id = ?', [nextState, wf.id]);
    res.json({ success: true, data: { is_active: Boolean(nextState) } });
  })
);

router.delete(
  '/instagram/rules/:id',
  requirePermissions('automation.manage'),
  asyncHandler(async (req, res) => {
    const r = await db.query('DELETE FROM instagram_rules WHERE id = ? AND tenant_id = ?', [
      Number(req.params.id),
      req.tenantId,
    ]);
    if (!r.affectedRows) throw new AppError('Rule not found', 404, 'NOT_FOUND');
    res.json({ success: true, message: 'Instagram rule deleted' });
  })
);

router.post(
  '/workflows/:id/run',
  requirePermissions('automation.manage'),
  asyncHandler(async (req, res) => {
    const wf = await db.queryOne('SELECT * FROM automation_workflows WHERE id = ? AND tenant_id = ?', [
      Number(req.params.id),
      req.tenantId,
    ]);
    if (!wf) throw new AppError('Workflow not found', 404, 'NOT_FOUND');

    let summary = 'Workflow executed manually in sandbox mode';
    if (wf.trigger_event === 'fee_overdue') {
      const overdue = await db.queryOne(
        "SELECT COUNT(*) AS cnt FROM student_fee_accounts WHERE tenant_id = ? AND status = 'overdue'",
        [req.tenantId]
      );
      summary = `Processed ${overdue?.cnt || 0} overdue fee reminder notifications`;
    } else if (wf.trigger_event === 'student_absent') {
      const absents = await db.queryOne(
        "SELECT COUNT(*) AS cnt FROM attendance_records WHERE tenant_id = ? AND status = 'absent' AND attendance_date = CURDATE()",
        [req.tenantId]
      );
      summary = `Checked daily absentees (${absents?.cnt || 0} records today)`;
    } else if (wf.trigger_event === 'enquiry_created') {
      const openEnq = await db.queryOne(
        "SELECT COUNT(*) AS cnt FROM enquiries WHERE tenant_id = ? AND status IN ('new', 'contacted')",
        [req.tenantId]
      );
      summary = `Matched ${openEnq?.cnt || 0} open admission enquiries for follow-up`;
    } else if (wf.trigger_event === 'exam_published') {
      const pubExams = await db.queryOne(
        "SELECT COUNT(*) AS cnt FROM exams WHERE tenant_id = ? AND status = 'published'",
        [req.tenantId]
      );
      summary = `Verified ${pubExams?.cnt || 0} published exam scorecards for notification`;
    } else if (wf.trigger_event === 'admission_confirmed') {
      const activeStu = await db.queryOne(
        "SELECT COUNT(*) AS cnt FROM students WHERE tenant_id = ? AND status = 'active'",
        [req.tenantId]
      );
      summary = `Synced welcome onboarding workflow across ${activeStu?.cnt || 0} active students`;
    } else if (wf.trigger_event === 'instagram_comment') {
      const igCnt = await db.queryOne(
        'SELECT COUNT(*) AS cnt FROM instagram_comment_logs WHERE tenant_id = ?',
        [req.tenantId]
      );
      summary = `Scanned Instagram webhook queue (${igCnt?.cnt || 0} processed comments)`;
    }

    await db.query(
      'UPDATE automation_workflows SET runs_count = runs_count + 1, last_run_at = NOW() WHERE id = ?',
      [wf.id]
    );
    await db.query(
      `INSERT INTO automation_logs (tenant_id, workflow_id, trigger_event, payload_json, status, result_summary)
       VALUES (?, ?, ?, ?, 'success', ?)`,
      [req.tenantId, wf.id, wf.trigger_event, JSON.stringify({ manualRunBy: req.user.name }), summary]
    );

    res.json({ success: true, data: { summary } });
  })
);

router.delete(
  '/workflows/:id',
  requirePermissions('automation.manage'),
  asyncHandler(async (req, res) => {
    const r = await db.query('DELETE FROM automation_workflows WHERE id = ? AND tenant_id = ?', [
      Number(req.params.id),
      req.tenantId,
    ]);
    if (!r.affectedRows) throw new AppError('Workflow not found', 404, 'NOT_FOUND');
    res.json({ success: true, message: 'Workflow deleted' });
  })
);

// Instagram Auto Comments
router.get(
  '/instagram',
  requirePermissions('automation.manage'),
  asyncHandler(async (req, res) => {
    const rules = await db.query(
      'SELECT * FROM instagram_rules WHERE tenant_id = ? ORDER BY id ASC',
      [req.tenantId]
    );
    const logs = await db.query(
      `SELECT l.*, r.keyword
       FROM instagram_comment_logs l
       LEFT JOIN instagram_rules r ON r.id = l.rule_id
       WHERE l.tenant_id = ?
       ORDER BY l.created_at DESC LIMIT 30`,
      [req.tenantId]
    );
    res.json({ success: true, data: { rules, logs } });
  })
);

router.post(
  '/instagram/rules',
  requirePermissions('automation.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      keyword: z.string().min(2),
      match_type: z.enum(['contains', 'exact']).default('contains'),
      reply_template: z.string().min(5),
      auto_capture_lead: z.boolean().optional().default(true),
      send_dm_link: z.boolean().optional().default(true),
    });
    const body = schema.parse(req.body);
    const r = await db.query(
      `INSERT INTO instagram_rules (tenant_id, keyword, match_type, reply_template, auto_capture_lead, send_dm_link, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [
        req.tenantId,
        body.keyword.toUpperCase(),
        body.match_type,
        body.reply_template,
        body.auto_capture_lead ? 1 : 0,
        body.send_dm_link ? 1 : 0,
      ]
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  })
);

router.patch(
  '/instagram/rules/:id/toggle',
  requirePermissions('automation.manage'),
  asyncHandler(async (req, res) => {
    const rule = await db.queryOne('SELECT id, is_active FROM instagram_rules WHERE id = ? AND tenant_id = ?', [
      Number(req.params.id),
      req.tenantId,
    ]);
    if (!rule) throw new AppError('Rule not found', 404, 'NOT_FOUND');
    const nextState = rule.is_active ? 0 : 1;
    await db.query('UPDATE instagram_rules SET is_active = ? WHERE id = ?', [nextState, rule.id]);
    res.json({ success: true, data: { is_active: Boolean(nextState) } });
  })
);

router.delete(
  '/instagram/rules/:id',
  requirePermissions('automation.manage'),
  asyncHandler(async (req, res) => {
    const r = await db.query('DELETE FROM instagram_rules WHERE id = ? AND tenant_id = ?', [
      Number(req.params.id),
      req.tenantId,
    ]);
    if (!r.affectedRows) throw new AppError('Rule not found', 404, 'NOT_FOUND');
    res.json({ success: true, message: 'Instagram rule deleted' });
  })
);

router.post(
  '/instagram/simulate',
  requirePermissions('automation.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      username: z.string().min(2),
      post_title: z.string().optional(),
      comment_text: z.string().min(1),
    });
    const body = schema.parse(req.body);
    const result = await processInstagramComment({
      tenantId: req.tenantId,
      tenantSlug: req.user.tenant?.slug,
      username: body.username.startsWith('@') ? body.username : `@${body.username}`,
      postTitle: body.post_title,
      commentText: body.comment_text,
    });
    res.json({ success: true, data: result });
  })
);

module.exports = { automationRouter: router, webhookRouter };
