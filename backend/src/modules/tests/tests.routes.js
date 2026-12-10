const express = require('express');
const { z } = require('zod');
const db = require('../../config/database');
const env = require('../../config/env');
const AppError = require('../../utils/AppError');
const asyncHandler = require('../../utils/asyncHandler');
const { generateMcqQuestions } = require('./aiGenerator');
const { streamOnlineTestMarksheetPdf } = require('../../utils/pdfGenerator');
const { optionalId } = require('../../utils/validators');
const { decryptSecret, parseTenantSettings } = require('../../utils/crypto');
const {
  isTeacherOnly,
  getTeacherBatchIds,
  assertTeacherBatchAccess,
} = require('../../utils/accessScope');
const { getSandboxMessageStatus } = require('../../services/messagingService');
const { authenticate } = require('../../middleware/authenticate');
const { requirePermissions } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');

const router = express.Router();
router.use(authenticate, requireTenantContext);

// Helper: resolve current student ID for student, parent, or previewing staff
async function resolveStudentIdForUser(req, requestedStudentId = null) {
  if (req.user.roles.includes('student')) {
    const s = await db.queryOne('SELECT id, batch_id FROM students WHERE user_id = ? AND tenant_id = ?', [
      req.user.id,
      req.tenantId,
    ]);
    if (requestedStudentId && (!s || Number(requestedStudentId) !== Number(s.id))) {
      throw new AppError('Forbidden: students can only access their own test records', 403, 'FORBIDDEN');
    }
    return s?.id || null;
  }
  if (req.user.roles.includes('parent')) {
    if (requestedStudentId) {
      const linked = await db.queryOne(
        `SELECT sp.student_id FROM parents p JOIN student_parents sp ON sp.parent_id = p.id
         WHERE p.user_id = ? AND p.tenant_id = ? AND sp.student_id = ?`,
        [req.user.id, req.tenantId, Number(requestedStudentId)]
      );
      if (!linked) {
        throw new AppError('Forbidden: child is not linked to your parent account', 403, 'FORBIDDEN');
      }
      return linked.student_id;
    }
    const row = await db.queryOne(
      `SELECT sp.student_id FROM parents p JOIN student_parents sp ON sp.parent_id = p.id
       WHERE p.user_id = ? AND p.tenant_id = ?
       ORDER BY sp.is_primary DESC LIMIT 1`,
      [req.user.id, req.tenantId]
    );
    return row?.student_id || null;
  }

  const canPreview = req.user.roles.some((r) =>
    ['super_admin', 'institute_owner', 'branch_admin', 'teacher', 'receptionist'].includes(r)
  );
  if (!canPreview) {
    throw new AppError('Forbidden: insufficient privileges for student test context', 403, 'FORBIDDEN_ROLE');
  }

  if (requestedStudentId) {
    const s = await db.queryOne('SELECT id, batch_id FROM students WHERE id = ? AND tenant_id = ?', [
      Number(requestedStudentId),
      req.tenantId,
    ]);
    if (!s) return null;
    await assertTeacherBatchAccess(req, s.batch_id);
    return s.id;
  }

  if (isTeacherOnly(req)) {
    const teacherBatches = await getTeacherBatchIds(req);
    if (!teacherBatches.length) return null;
    const fallback = await db.queryOne(
      `SELECT id FROM students WHERE tenant_id = ? AND batch_id IN (${teacherBatches.map(() => '?').join(',')}) ORDER BY id ASC LIMIT 1`,
      [req.tenantId, ...teacherBatches]
    );
    return fallback?.id || null;
  }

  const fallback = await db.queryOne('SELECT id FROM students WHERE tenant_id = ? ORDER BY id ASC LIMIT 1', [
    req.tenantId,
  ]);
  return fallback?.id || null;
}

async function verifyAttemptMutationAccess(req, attemptStudentId) {
  if (req.user.roles.includes('student')) {
    const own = await db.queryOne('SELECT id FROM students WHERE id = ? AND user_id = ? AND tenant_id = ?', [
      attemptStudentId,
      req.user.id,
      req.tenantId,
    ]);
    if (!own) {
      throw new AppError('Forbidden: you cannot modify another student\'s exam attempt', 403, 'FORBIDDEN');
    }
    return true;
  }
  if (req.user.roles.some((r) => ['super_admin', 'institute_owner', 'branch_admin'].includes(r))) {
    return true;
  }
  if (req.user.roles.includes('teacher') && req.user.permissions.includes('exams.manage')) {
    const st = await db.queryOne('SELECT batch_id FROM students WHERE id = ? AND tenant_id = ?', [
      attemptStudentId,
      req.tenantId,
    ]);
    await assertTeacherBatchAccess(req, st?.batch_id);
    return true;
  }
  throw new AppError('Forbidden: only the student taking the test may modify this attempt', 403, 'FORBIDDEN');
}

// Helper: evaluate attempt & compute rank & dispatch parent WhatsApp result
async function finalizeAttempt(tx, tenantId, attemptId, finalStatus = 'submitted') {
  const attempt = await tx.queryOne('SELECT * FROM test_attempts WHERE id = ? AND tenant_id = ?', [
    attemptId,
    tenantId,
  ]);
  if (!attempt) throw new AppError('Attempt not found', 404, 'NOT_FOUND');
  if (attempt.status !== 'in_progress') return attempt;

  const test = await tx.queryOne('SELECT * FROM online_tests WHERE id = ? AND tenant_id = ?', [
    attempt.test_id,
    tenantId,
  ]);

  const testQuestions = await tx.query(
    `SELECT otq.question_id, otq.marks, otq.negative_marks, qb.correct_option
     FROM online_test_questions otq
     JOIN question_bank qb ON qb.id = otq.question_id
     WHERE otq.test_id = ? AND otq.tenant_id = ?`,
    [attempt.test_id, tenantId]
  );

  const savedAnswers = await tx.query('SELECT * FROM test_attempt_answers WHERE attempt_id = ?', [
    attemptId,
  ]);
  const ansByQ = new Map(savedAnswers.map((a) => [a.question_id, a]));

  let attemptedCount = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let score = 0;
  let maxScore = 0;

  for (const q of testQuestions) {
    const qMarks = Number(q.marks || 4);
    const qNeg = test.negative_marking_enabled ? Number(q.negative_marks || 1) : 0;
    maxScore += qMarks;

    const ans = ansByQ.get(q.question_id);
    if (!ans || !ans.selected_option) continue;

    attemptedCount++;
    const isCorrect = ans.selected_option === q.correct_option;
    const awarded = isCorrect ? qMarks : -qNeg;
    if (isCorrect) correctCount++;
    else wrongCount++;
    score += awarded;

    await tx.query(
      'UPDATE test_attempt_answers SET is_correct = ?, marks_awarded = ? WHERE id = ?',
      [isCorrect ? 1 : 0, awarded, ans.id]
    );
  }

  const pct = maxScore > 0 ? Math.max(0, Number(((score / maxScore) * 100).toFixed(2))) : 0;

  await tx.query(
    `UPDATE test_attempts
     SET status = ?, submitted_at = NOW(), total_questions = ?, attempted_count = ?,
         correct_count = ?, wrong_count = ?, score = ?, max_score = ?, percentage = ?
     WHERE id = ?`,
    [finalStatus, testQuestions.length, attemptedCount, correctCount, wrongCount, score, maxScore, pct, attemptId]
  );

  // Recompute rank_in_test across all completed attempts
  const allSubmitted = await tx.query(
    `SELECT id, score FROM test_attempts
     WHERE test_id = ? AND tenant_id = ? AND status != 'in_progress'
     ORDER BY score DESC, submitted_at ASC`,
    [attempt.test_id, tenantId]
  );

  let currentRank = 0;
  let prevScore = null;
  for (let i = 0; i < allSubmitted.length; i++) {
    if (prevScore === null || Number(allSubmitted[i].score) < prevScore) {
      currentRank = i + 1;
      prevScore = Number(allSubmitted[i].score);
    }
    await tx.query('UPDATE test_attempts SET rank_in_test = ? WHERE id = ?', [
      currentRank,
      allSubmitted[i].id,
    ]);
  }

  const updated = await tx.queryOne('SELECT * FROM test_attempts WHERE id = ?', [attemptId]);

  // Queue automated WhatsApp Result Report to Parent
  if (test.auto_whatsapp_result) {
    const stInfo = await tx.queryOne(
      `SELECT s.name AS student_name, s.enrollment_id, p.id AS parent_id, p.name AS parent_name, p.phone AS parent_phone, p.user_id AS parent_user_id
       FROM students s
       LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1
       LEFT JOIN parents p ON p.id = sp.parent_id
       WHERE s.id = ? AND s.tenant_id = ?`,
      [attempt.student_id, tenantId]
    );

    if (stInfo) {
      const msg = `Online Test Result: ${stInfo.student_name} (${stInfo.enrollment_id}) scored ${updated.score}/${updated.max_score} (${updated.percentage}%) and achieved Rank #${updated.rank_in_test} in "${test.title}".`;
      const msgStatus = getSandboxMessageStatus();
      await tx.query(
        `INSERT INTO whatsapp_queue (tenant_id, student_id, parent_phone, parent_name, message_type, payload_text, status, provider_ref, sent_at)
         VALUES (?, ?, ?, ?, 'test_result', ?, ?, ?, ${msgStatus === 'sent' ? 'NOW()' : 'NULL'})`,
        [tenantId, attempt.student_id, stInfo.parent_phone || '', stInfo.parent_name || 'Parent', msg, msgStatus, `WA-TEST-${attemptId}`]
      );
      await tx.query(
        `INSERT INTO communication_logs (tenant_id, recipient_type, recipient_id, recipient_name, recipient_phone, channel, direction, subject, message, status)
         VALUES (?, 'parent', ?, ?, ?, 'whatsapp', 'outbound', ?, ?, ?)`,
        [tenantId, stInfo.parent_id || null, stInfo.parent_name || stInfo.student_name, stInfo.parent_phone || '', `Test Result: ${test.title}`, msg, msgStatus]
      );
      if (stInfo.parent_user_id) {
        await tx.query(
          `INSERT INTO notifications (tenant_id, user_id, title, body, category, link)
           VALUES (?, ?, ?, ?, 'test_result', '/parent-portal')`,
          [tenantId, stInfo.parent_user_id, `Online Test Rank #${updated.rank_in_test} — ${test.title}`, msg]
        );
      }
      await tx.query('UPDATE test_attempts SET whatsapp_sent = 1 WHERE id = ?', [attemptId]);
    }
  }

  return tx.queryOne('SELECT * FROM test_attempts WHERE id = ?', [attemptId]);
}

// ==========================================
// QUESTION BANK & AI GENERATOR
// ==========================================
router.get(
  '/questions',
  requirePermissions('exams.view'),
  asyncHandler(async (req, res) => {
    const { subject, difficulty, source } = req.query;
    let sql = 'SELECT * FROM question_bank WHERE tenant_id = ?';
    const params = [req.tenantId];
    if (subject) {
      sql += ' AND subject = ?';
      params.push(subject);
    }
    if (difficulty) {
      sql += ' AND difficulty = ?';
      params.push(difficulty);
    }
    if (source) {
      sql += ' AND source = ?';
      params.push(source);
    }
    sql += ' ORDER BY id DESC LIMIT 200';
    const rows = await db.query(sql, params);
    res.json({ success: true, data: rows });
  })
);

const questionSchema = z.object({
  course_id: optionalId(),
  subject: z.string().min(2),
  topic: z.string().min(2),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  question_text: z.string().min(5),
  option_a: z.string().min(1),
  option_b: z.string().min(1),
  option_c: z.string().min(1),
  option_d: z.string().min(1),
  correct_option: z.enum(['A', 'B', 'C', 'D']),
  explanation: z.string().optional(),
  marks: z.coerce.number().positive().default(4),
  negative_marks: z.coerce.number().min(0).default(1),
  source: z.enum(['ai_generated', 'manual']).default('manual'),
});

router.post(
  '/questions',
  requirePermissions('exams.manage'),
  asyncHandler(async (req, res) => {
    const body = questionSchema.parse(req.body);
    const r = await db.query(
      `INSERT INTO question_bank (tenant_id, course_id, subject, topic, difficulty, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, marks, negative_marks, source, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.tenantId,
        body.course_id || null,
        body.subject,
        body.topic,
        body.difficulty,
        body.question_text,
        body.option_a,
        body.option_b,
        body.option_c,
        body.option_d,
        body.correct_option,
        body.explanation || null,
        body.marks,
        body.negative_marks,
        body.source,
        req.user.id,
      ]
    );
    const created = await db.queryOne('SELECT * FROM question_bank WHERE id = ?', [r.insertId]);
    res.status(201).json({ success: true, data: created });
  })
);

router.post(
  '/questions/bulk',
  requirePermissions('exams.manage'),
  asyncHandler(async (req, res) => {
    const bulkSchema = z.object({
      questions: z.array(questionSchema).min(1).max(30),
    });
    const body = bulkSchema.parse(req.body);
    const created = await db.withTransaction(async (tx) => {
      const saved = [];
      for (const q of body.questions) {
        const ins = await tx.query(
          `INSERT INTO question_bank (tenant_id, course_id, subject, topic, difficulty, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, marks, negative_marks, source, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            req.tenantId,
            q.course_id || null,
            q.subject,
            q.topic,
            q.difficulty,
            q.question_text,
            q.option_a,
            q.option_b,
            q.option_c,
            q.option_d,
            q.correct_option,
            q.explanation || null,
            q.marks,
            q.negative_marks,
            q.source || 'ai_generated',
            req.user.id,
          ]
        );
        const row = await tx.queryOne('SELECT * FROM question_bank WHERE id = ?', [ins.insertId]);
        saved.push(row);
      }
      return saved;
    });
    res.status(201).json({ success: true, data: created });
  })
);

router.patch(
  '/questions/:id',
  requirePermissions('exams.manage'),
  asyncHandler(async (req, res) => {
    const qId = Number(req.params.id);
    const existing = await db.queryOne('SELECT * FROM question_bank WHERE id = ? AND tenant_id = ?', [
      qId,
      req.tenantId,
    ]);
    if (!existing) throw new AppError('Question not found', 404, 'NOT_FOUND');

    const body = questionSchema.partial().parse(req.body);
    await db.query(
      `UPDATE question_bank
       SET subject = ?, topic = ?, difficulty = ?, question_text = ?,
           option_a = ?, option_b = ?, option_c = ?, option_d = ?,
           correct_option = ?, explanation = ?, marks = ?, negative_marks = ?
       WHERE id = ? AND tenant_id = ?`,
      [
        body.subject ?? existing.subject,
        body.topic ?? existing.topic,
        body.difficulty ?? existing.difficulty,
        body.question_text ?? existing.question_text,
        body.option_a ?? existing.option_a,
        body.option_b ?? existing.option_b,
        body.option_c ?? existing.option_c,
        body.option_d ?? existing.option_d,
        body.correct_option ?? existing.correct_option,
        body.explanation !== undefined ? body.explanation || null : existing.explanation,
        body.marks ?? existing.marks,
        body.negative_marks ?? existing.negative_marks,
        qId,
        req.tenantId,
      ]
    );
    const updated = await db.queryOne('SELECT * FROM question_bank WHERE id = ?', [qId]);
    res.json({ success: true, data: updated });
  })
);

router.post(
  '/ai-generate',
  requirePermissions('exams.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      subject: z.string().min(2),
      topic: z.string().min(2),
      difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
      count: z.coerce.number().int().min(1).max(20).default(5),
      marks: z.coerce.number().positive().default(4),
      negative_marks: z.coerce.number().min(0).default(1),
      custom_prompt: z.string().optional(),
      auto_save: z.boolean().optional().default(true),
    });
    const body = schema.parse(req.body);

    const tenant = await db.queryOne('SELECT settings_json FROM tenants WHERE id = ?', [req.tenantId]);
    const settings = parseTenantSettings(tenant?.settings_json);

    const aiRes = await generateMcqQuestions({
      subject: body.subject,
      topic: body.topic,
      difficulty: body.difficulty,
      count: body.count,
      marks: body.marks,
      negativeMarks: body.negative_marks,
      customPrompt: body.custom_prompt,
      apiKeyOverride: decryptSecret(settings.geminiApiKey || ''),
    });

    const savedQuestions = [];
    if (body.auto_save) {
      for (const q of aiRes.questions) {
        const ins = await db.query(
          `INSERT INTO question_bank (tenant_id, subject, topic, difficulty, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, marks, negative_marks, source, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ai_generated', ?)`,
          [
            req.tenantId,
            q.subject,
            q.topic,
            q.difficulty,
            q.question_text,
            q.option_a,
            q.option_b,
            q.option_c,
            q.option_d,
            q.correct_option,
            q.explanation,
            q.marks,
            q.negative_marks,
            req.user.id,
          ]
        );
        savedQuestions.push({ ...q, id: ins.insertId, source: 'ai_generated' });
      }
    }

    await db.query(
      `INSERT INTO ai_generation_jobs (tenant_id, user_id, subject, topic, difficulty, requested_count, generated_count, provider)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.tenantId, req.user.id, body.subject, body.topic, body.difficulty, body.count, aiRes.questions.length, aiRes.provider]
    );

    res.status(201).json({
      success: true,
      data: {
        provider: aiRes.provider,
        questions: body.auto_save ? savedQuestions : aiRes.questions,
      },
    });
  })
);

router.delete(
  '/questions/:id',
  requirePermissions('exams.manage'),
  asyncHandler(async (req, res) => {
    const r = await db.query('DELETE FROM question_bank WHERE id = ? AND tenant_id = ?', [
      Number(req.params.id),
      req.tenantId,
    ]);
    if (!r.affectedRows) throw new AppError('Question not found', 404, 'NOT_FOUND');
    res.json({ success: true, message: 'Question deleted' });
  })
);

router.get(
  '/ai-jobs',
  requirePermissions('exams.view'),
  asyncHandler(async (req, res) => {
    const jobs = await db.query(
      `SELECT agj.*, u.name AS generated_by_name
       FROM ai_generation_jobs agj
       LEFT JOIN users u ON u.id = agj.user_id
       WHERE agj.tenant_id = ?
       ORDER BY agj.created_at DESC
       LIMIT 15`,
      [req.tenantId]
    );
    const tenant = await db.queryOne('SELECT settings_json FROM tenants WHERE id = ?', [req.tenantId]);
    const settings = parseTenantSettings(tenant?.settings_json);
    const hasGeminiKey = Boolean(decryptSecret(settings.geminiApiKey || '') || env.integrations.geminiApiKey);
    res.json({ success: true, data: { jobs, hasGeminiKey } });
  })
);

// ==========================================
// ONLINE TEST BUILDER & SCHEDULING
// ==========================================
router.get(
  '/',
  requirePermissions('exams.view'),
  asyncHandler(async (req, res) => {
    let sql = `SELECT ot.*, b.name AS batch_name, c.name AS course_name,
        (SELECT COUNT(*) FROM online_test_questions otq WHERE otq.test_id = ot.id) AS question_count,
        (SELECT COUNT(*) FROM test_attempts ta WHERE ta.test_id = ot.id AND ta.status != 'in_progress') AS attempt_count
       FROM online_tests ot
       LEFT JOIN batches b ON b.id = ot.batch_id
       LEFT JOIN courses c ON c.id = ot.course_id
       WHERE ot.tenant_id = ?`;
    const params = [req.tenantId];

    if (isTeacherOnly(req)) {
      const teacherBatches = await getTeacherBatchIds(req);
      if (teacherBatches.length > 0) {
        sql += ` AND (ot.batch_id IS NULL OR ot.batch_id IN (${teacherBatches.map(() => '?').join(',')}))`;
        params.push(...teacherBatches);
      } else {
        sql += ' AND ot.batch_id IS NULL';
      }
    }

    sql += ' ORDER BY ot.created_at DESC';
    const tests = await db.query(sql, params);
    res.json({ success: true, data: tests });
  })
);

router.post(
  '/',
  requirePermissions('exams.manage'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      title: z.string().min(2),
      subject: z.string().min(2),
      batch_id: optionalId(),
      course_id: optionalId(),
      description: z.string().optional(),
      duration_minutes: z.coerce.number().int().min(1).max(240).default(30),
      passing_marks: z.coerce.number().min(0).default(10),
      negative_marking_enabled: z.boolean().optional().default(false),
      shuffle_questions: z.boolean().optional().default(true),
      protect_answer_key: z.boolean().optional().default(true),
      copy_protection_enabled: z.boolean().optional().default(true),
      tab_switch_limit: z.coerce.number().int().min(1).max(50).default(5),
      auto_whatsapp_result: z.boolean().optional().default(true),
      status: z.enum(['draft', 'scheduled', 'live', 'completed']).default('live'),
      question_ids: z.array(z.coerce.number()).min(1),
    });
    const body = schema.parse(req.body);

    if (body.batch_id) {
      const batch = await db.queryOne('SELECT id FROM batches WHERE id = ? AND tenant_id = ?', [
        body.batch_id,
        req.tenantId,
      ]);
      if (!batch) throw new AppError('Batch not found', 404, 'NOT_FOUND');
      await assertTeacherBatchAccess(req, body.batch_id);
    }

    const placeholders = body.question_ids.map(() => '?').join(',');
    const qRows = await db.query(
      `SELECT id, marks, negative_marks FROM question_bank WHERE tenant_id = ? AND id IN (${placeholders})`,
      [req.tenantId, ...body.question_ids]
    );
    if (!qRows.length) throw new AppError('No valid questions selected', 400, 'NO_QUESTIONS');

    const totalMarks = qRows.reduce((sum, q) => sum + Number(q.marks || 4), 0);

    const testId = await db.withTransaction(async (tx) => {
      const tRes = await tx.query(
        `INSERT INTO online_tests (tenant_id, batch_id, course_id, title, subject, description, duration_minutes, total_marks, passing_marks, negative_marking_enabled, shuffle_questions, protect_answer_key, copy_protection_enabled, tab_switch_limit, auto_whatsapp_result, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.tenantId,
          body.batch_id || null,
          body.course_id || null,
          body.title,
          body.subject,
          body.description || null,
          body.duration_minutes,
          totalMarks,
          body.passing_marks,
          body.negative_marking_enabled ? 1 : 0,
          body.shuffle_questions ? 1 : 0,
          body.protect_answer_key ? 1 : 0,
          body.copy_protection_enabled ? 1 : 0,
          body.tab_switch_limit,
          body.auto_whatsapp_result ? 1 : 0,
          body.status,
          req.user.id,
        ]
      );

      for (let i = 0; i < qRows.length; i++) {
        await tx.query(
          `INSERT INTO online_test_questions (tenant_id, test_id, question_id, sort_order, marks, negative_marks)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [req.tenantId, tRes.insertId, qRows[i].id, i + 1, qRows[i].marks, qRows[i].negative_marks]
        );
      }

      return tRes.insertId;
    });

    const created = await db.queryOne('SELECT * FROM online_tests WHERE id = ?', [testId]);
    res.status(201).json({ success: true, data: created });
  })
);

router.patch(
  '/:id/status',
  requirePermissions('exams.manage'),
  asyncHandler(async (req, res) => {
    const testId = Number(req.params.id);
    const status = z.enum(['draft', 'scheduled', 'live', 'completed']).parse(req.body?.status);
    const test = await db.queryOne('SELECT id, batch_id FROM online_tests WHERE id = ? AND tenant_id = ?', [
      testId,
      req.tenantId,
    ]);
    if (!test) throw new AppError('Test not found', 404, 'NOT_FOUND');
    if (test.batch_id) await assertTeacherBatchAccess(req, test.batch_id);

    await db.query('UPDATE online_tests SET status = ? WHERE id = ? AND tenant_id = ?', [
      status,
      testId,
      req.tenantId,
    ]);
    res.json({ success: true, message: `Test marked ${status}` });
  })
);

router.get(
  '/:id/questions',
  requirePermissions('exams.view'),
  asyncHandler(async (req, res) => {
    const testId = Number(req.params.id);
    const test = await db.queryOne(
      `SELECT ot.*, b.name AS batch_name
       FROM online_tests ot
       LEFT JOIN batches b ON b.id = ot.batch_id
       WHERE ot.id = ? AND ot.tenant_id = ?`,
      [testId, req.tenantId]
    );
    if (!test) throw new AppError('Test not found', 404, 'NOT_FOUND');
    if (test.batch_id) await assertTeacherBatchAccess(req, test.batch_id);

    const questions = await db.query(
      `SELECT qb.*, otq.sort_order, otq.marks AS test_marks, otq.negative_marks AS test_negative_marks
       FROM online_test_questions otq
       JOIN question_bank qb ON qb.id = otq.question_id
       WHERE otq.test_id = ? AND otq.tenant_id = ?
       ORDER BY otq.sort_order ASC`,
      [testId, req.tenantId]
    );
    res.json({ success: true, data: { test, questions } });
  })
);

router.delete(
  '/:id',
  requirePermissions('exams.manage'),
  asyncHandler(async (req, res) => {
    const testId = Number(req.params.id);
    const test = await db.queryOne('SELECT id, batch_id FROM online_tests WHERE id = ? AND tenant_id = ?', [
      testId,
      req.tenantId,
    ]);
    if (!test) throw new AppError('Test not found', 404, 'NOT_FOUND');
    if (test.batch_id) await assertTeacherBatchAccess(req, test.batch_id);

    await db.query('DELETE FROM online_tests WHERE id = ? AND tenant_id = ?', [testId, req.tenantId]);
    res.json({ success: true, message: 'Online test deleted' });
  })
);

// ==========================================
// STUDENT ONLINE EXAM ENGINE (TIMER, AUTOSAVE, ANTI-CHEAT, AUTO-EVAL)
// ==========================================
router.get(
  '/student/available',
  asyncHandler(async (req, res) => {
    const studentId = await resolveStudentIdForUser(req, req.query.studentId);
    const tests = await db.query(
      `SELECT ot.*, b.name AS batch_name,
        (SELECT COUNT(*) FROM online_test_questions otq WHERE otq.test_id = ot.id) AS question_count,
        ta.id AS attempt_id, ta.status AS attempt_status, ta.score, ta.max_score, ta.percentage, ta.rank_in_test
       FROM online_tests ot
       LEFT JOIN batches b ON b.id = ot.batch_id
       LEFT JOIN test_attempts ta ON ta.test_id = ot.id AND ta.student_id = ?
       WHERE ot.tenant_id = ? AND ot.status IN ('live', 'scheduled', 'completed')
       ORDER BY FIELD(ot.status, 'live', 'scheduled', 'completed'), ot.created_at DESC`,
      [studentId || 0, req.tenantId]
    );
    res.json({ success: true, data: { studentId, tests } });
  })
);

// Start or Resume Test (Answer Keys Strictly Stripped!)
router.post(
  '/:id/start',
  asyncHandler(async (req, res) => {
    const canStart =
      req.user.roles.includes('student') ||
      req.user.permissions.includes('exams.view') ||
      req.user.roles.includes('super_admin');
    if (!canStart) {
      throw new AppError('Forbidden: insufficient privileges to start test', 403, 'FORBIDDEN_ROLE');
    }

    const testId = Number(req.params.id);
    const studentId = await resolveStudentIdForUser(req, req.body?.studentId);
    if (!studentId) throw new AppError('No student profile resolved for taking test', 400, 'NO_STUDENT');

    const test = await db.queryOne(
      'SELECT * FROM online_tests WHERE id = ? AND tenant_id = ? AND status IN (?, ?)',
      [testId, req.tenantId, 'live', 'completed']
    );
    if (!test) throw new AppError('Online test is not currently active', 404, 'TEST_NOT_LIVE');

    if (req.user.roles.includes('student') && test.batch_id) {
      const stu = await db.queryOne('SELECT batch_id FROM students WHERE id = ? AND tenant_id = ?', [
        studentId,
        req.tenantId,
      ]);
      if (stu?.batch_id && Number(stu.batch_id) !== Number(test.batch_id)) {
        throw new AppError('Forbidden: this test is assigned to another batch', 403, 'FORBIDDEN_BATCH_SCOPE');
      }
    }

    let attempt = await db.queryOne(
      'SELECT * FROM test_attempts WHERE test_id = ? AND student_id = ? AND tenant_id = ?',
      [testId, studentId, req.tenantId]
    );

    const questions = await db.query(
      `SELECT qb.id, qb.subject, qb.topic, qb.difficulty, qb.question_text,
              qb.option_a, qb.option_b, qb.option_c, qb.option_d,
              otq.marks, otq.negative_marks, otq.sort_order
       FROM online_test_questions otq
       JOIN question_bank qb ON qb.id = otq.question_id
       WHERE otq.test_id = ? AND otq.tenant_id = ?
       ORDER BY otq.sort_order ASC`,
      [testId, req.tenantId]
    );

    if (!attempt) {
      const expiresAt = new Date(Date.now() + Number(test.duration_minutes) * 60 * 1000);
      const aRes = await db.query(
        `INSERT INTO test_attempts (tenant_id, test_id, student_id, started_at, expires_at, status, total_questions, max_score)
         VALUES (?, ?, ?, NOW(), ?, 'in_progress', ?, ?)`,
        [req.tenantId, testId, studentId, expiresAt, questions.length, test.total_marks]
      );
      attempt = await db.queryOne('SELECT * FROM test_attempts WHERE id = ?', [aRes.insertId]);
    }

    // If timer already expired, auto-finalize
    if (attempt.status === 'in_progress' && new Date(attempt.expires_at) <= new Date()) {
      attempt = await db.withTransaction((tx) => finalizeAttempt(tx, req.tenantId, attempt.id, 'auto_submitted'));
    }

    const savedAnswers = await db.query(
      'SELECT question_id, selected_option, is_marked_review FROM test_attempt_answers WHERE attempt_id = ?',
      [attempt.id]
    );

    res.json({
      success: true,
      data: {
        test: {
          id: test.id,
          title: test.title,
          subject: test.subject,
          duration_minutes: test.duration_minutes,
          total_marks: test.total_marks,
          negative_marking_enabled: Boolean(test.negative_marking_enabled),
          copy_protection_enabled: Boolean(test.copy_protection_enabled),
          tab_switch_limit: test.tab_switch_limit,
          protect_answer_key: Boolean(test.protect_answer_key),
        },
        attempt,
        questions, // NOTE: correct_option & explanation are intentionally omitted!
        savedAnswers,
      },
    });
  })
);

// Autosave Answer
router.post(
  '/attempts/:attemptId/answer',
  asyncHandler(async (req, res) => {
    const attemptId = Number(req.params.attemptId);
    const schema = z.object({
      question_id: z.coerce.number(),
      selected_option: z.enum(['A', 'B', 'C', 'D']).nullable(),
      is_marked_review: z.boolean().optional().default(false),
    });
    const body = schema.parse(req.body);

    const attempt = await db.queryOne('SELECT * FROM test_attempts WHERE id = ? AND tenant_id = ?', [
      attemptId,
      req.tenantId,
    ]);
    if (!attempt) throw new AppError('Attempt not found', 404, 'NOT_FOUND');
    await verifyAttemptMutationAccess(req, attempt.student_id);
    if (attempt.status !== 'in_progress') {
      throw new AppError('Attempt already submitted or closed', 400, 'ATTEMPT_CLOSED');
    }

    await db.query(
      `INSERT INTO test_attempt_answers (tenant_id, attempt_id, question_id, selected_option, is_marked_review, answered_at)
       VALUES (?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         selected_option = VALUES(selected_option),
         is_marked_review = VALUES(is_marked_review),
         answered_at = NOW()`,
      [req.tenantId, attemptId, body.question_id, body.selected_option, body.is_marked_review ? 1 : 0]
    );

    res.json({ success: true, message: 'Autosaved' });
  })
);

// Anti-Cheat Event Logger (Tab Switch / Window Blur / Copy Blocked)
router.post(
  '/attempts/:attemptId/anti-cheat',
  asyncHandler(async (req, res) => {
    const attemptId = Number(req.params.attemptId);
    const schema = z.object({
      event_type: z.enum(['tab_switch', 'window_blur', 'copy_blocked', 'context_menu_blocked', 'fullscreen_exit']),
      details: z.string().optional(),
    });
    const body = schema.parse(req.body);

    const attempt = await db.queryOne('SELECT * FROM test_attempts WHERE id = ? AND tenant_id = ?', [
      attemptId,
      req.tenantId,
    ]);
    if (!attempt) throw new AppError('Attempt not found', 404, 'NOT_FOUND');
    await verifyAttemptMutationAccess(req, attempt.student_id);
    if (attempt.status !== 'in_progress') {
      return res.json({ success: true, data: { ignored: true } });
    }

    const test = await db.queryOne('SELECT tab_switch_limit FROM online_tests WHERE id = ?', [attempt.test_id]);

    await db.query(
      `INSERT INTO anti_cheat_logs (tenant_id, attempt_id, student_id, test_id, event_type, details)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.tenantId, attemptId, attempt.student_id, attempt.test_id, body.event_type, body.details || null]
    );

    if (body.event_type === 'tab_switch' || body.event_type === 'window_blur') {
      await db.query('UPDATE test_attempts SET tab_switch_count = tab_switch_count + 1 WHERE id = ?', [
        attemptId,
      ]);
    } else {
      await db.query('UPDATE test_attempts SET copy_attempt_count = copy_attempt_count + 1 WHERE id = ?', [
        attemptId,
      ]);
    }

    const refreshed = await db.queryOne('SELECT tab_switch_count, copy_attempt_count FROM test_attempts WHERE id = ?', [
      attemptId,
    ]);

    let autoSubmitted = false;
    let finalAttempt = null;
    if (refreshed.tab_switch_count >= Number(test?.tab_switch_limit || 5)) {
      finalAttempt = await db.withTransaction((tx) =>
        finalizeAttempt(tx, req.tenantId, attemptId, 'auto_submitted')
      );
      autoSubmitted = true;
    }

    res.json({
      success: true,
      data: {
        tabSwitchCount: refreshed.tab_switch_count,
        copyAttemptCount: refreshed.copy_attempt_count,
        limit: Number(test?.tab_switch_limit || 5),
        autoSubmitted,
        attempt: finalAttempt,
      },
    });
  })
);

// Submit & Auto-Evaluate Test
router.post(
  '/attempts/:attemptId/submit',
  asyncHandler(async (req, res) => {
    const attemptId = Number(req.params.attemptId);
    const attempt = await db.queryOne('SELECT id, student_id FROM test_attempts WHERE id = ? AND tenant_id = ?', [
      attemptId,
      req.tenantId,
    ]);
    if (!attempt) throw new AppError('Attempt not found', 404, 'NOT_FOUND');
    await verifyAttemptMutationAccess(req, attempt.student_id);

    const result = await db.withTransaction((tx) => finalizeAttempt(tx, req.tenantId, attemptId, 'submitted'));
    res.json({ success: true, data: result });
  })
);

// Helper: enforce access on attempt results/marksheet
async function verifyAttemptAccess(req, attemptStudentId) {
  if (req.user.roles.some((r) => ['super_admin', 'institute_owner', 'branch_admin', 'receptionist'].includes(r))) {
    return true;
  }
  if (req.user.roles.includes('teacher')) {
    const st = await db.queryOne('SELECT batch_id FROM students WHERE id = ? AND tenant_id = ?', [
      attemptStudentId,
      req.tenantId,
    ]);
    const allowedBatches = await getTeacherBatchIds(req);
    return Boolean(st && allowedBatches.includes(Number(st.batch_id)));
  }
  if (req.user.roles.includes('student') || req.user.roles.includes('parent')) {
    try {
      const resolved = await resolveStudentIdForUser(req, attemptStudentId);
      return Number(resolved) === Number(attemptStudentId);
    } catch {
      return false;
    }
  }
  return false;
}

// Attempt Result + Protected Answer Review
router.get(
  '/attempts/:attemptId/result',
  asyncHandler(async (req, res) => {
    const attemptId = Number(req.params.attemptId);
    const attempt = await db.queryOne(
      `SELECT ta.*, s.name AS student_name, s.enrollment_id
       FROM test_attempts ta
       JOIN students s ON s.id = ta.student_id
       WHERE ta.id = ? AND ta.tenant_id = ?`,
      [attemptId, req.tenantId]
    );
    if (!attempt) throw new AppError('Attempt not found', 404, 'NOT_FOUND');

    const allowed = await verifyAttemptAccess(req, attempt.student_id);
    if (!allowed) throw new AppError('Access denied for this attempt result', 403, 'FORBIDDEN');

    const test = await db.queryOne('SELECT * FROM online_tests WHERE id = ?', [attempt.test_id]);
    const isStaff = req.user.permissions.includes('exams.view');
    const showKey = isStaff || !test.protect_answer_key || test.status === 'completed';

    const answers = await db.query(
      `SELECT qb.id AS question_id, qb.question_text, qb.option_a, qb.option_b, qb.option_c, qb.option_d,
              ${showKey ? 'qb.correct_option, qb.explanation,' : 'NULL AS correct_option, NULL AS explanation,'}
              taa.selected_option, taa.is_correct, taa.marks_awarded
       FROM online_test_questions otq
       JOIN question_bank qb ON qb.id = otq.question_id
       LEFT JOIN test_attempt_answers taa ON taa.question_id = qb.id AND taa.attempt_id = ?
       WHERE otq.test_id = ?
       ORDER BY otq.sort_order ASC`,
      [attemptId, attempt.test_id]
    );

    res.json({
      success: true,
      data: {
        attempt,
        test,
        answerKeyProtected: !showKey,
        answers,
      },
    });
  })
);

// Download Online Test Marksheet PDF
router.get(
  '/attempts/:attemptId/marksheet.pdf',
  asyncHandler(async (req, res) => {
    const attemptId = Number(req.params.attemptId);
    const attempt = await db.queryOne('SELECT * FROM test_attempts WHERE id = ? AND tenant_id = ?', [
      attemptId,
      req.tenantId,
    ]);
    if (!attempt) throw new AppError('Attempt not found', 404, 'NOT_FOUND');
    const allowed = await verifyAttemptAccess(req, attempt.student_id);
    if (!allowed) throw new AppError('Access denied for this marksheet', 403, 'FORBIDDEN');

    const tenant = await db.queryOne('SELECT * FROM tenants WHERE id = ?', [req.tenantId]);
    const test = await db.queryOne('SELECT * FROM online_tests WHERE id = ?', [attempt.test_id]);
    const student = await db.queryOne('SELECT * FROM students WHERE id = ?', [attempt.student_id]);
    const answers = await db.query(
      `SELECT qb.question_text, qb.correct_option, taa.selected_option, taa.is_correct, taa.marks_awarded
       FROM online_test_questions otq
       JOIN question_bank qb ON qb.id = otq.question_id
       LEFT JOIN test_attempt_answers taa ON taa.question_id = qb.id AND taa.attempt_id = ?
       WHERE otq.test_id = ?
       ORDER BY otq.sort_order ASC`,
      [attemptId, attempt.test_id]
    );

    streamOnlineTestMarksheetPdf(res, { tenant, test, student, attempt, answers });
  })
);

// Staff Reset / Delete Attempt
router.delete(
  '/attempts/:attemptId',
  requirePermissions('exams.manage'),
  asyncHandler(async (req, res) => {
    await db.query('DELETE FROM test_attempts WHERE id = ? AND tenant_id = ?', [
      Number(req.params.attemptId),
      req.tenantId,
    ]);
    res.json({ success: true, message: 'Attempt reset cleanly' });
  })
);

// Teacher/Admin Proctoring & Test Analytics
router.get(
  '/:id/analytics',
  requirePermissions('exams.view'),
  asyncHandler(async (req, res) => {
    const testId = Number(req.params.id);
    const test = await db.queryOne('SELECT * FROM online_tests WHERE id = ? AND tenant_id = ?', [
      testId,
      req.tenantId,
    ]);
    if (!test) throw new AppError('Test not found', 404, 'NOT_FOUND');
    if (test.batch_id) await assertTeacherBatchAccess(req, test.batch_id);

    const attempts = await db.query(
      `SELECT ta.*, s.name AS student_name, s.enrollment_id, p.phone AS parent_phone
       FROM test_attempts ta
       JOIN students s ON s.id = ta.student_id
       LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1
       LEFT JOIN parents p ON p.id = sp.parent_id
       WHERE ta.test_id = ? AND ta.tenant_id = ?
       ORDER BY ta.rank_in_test ASC, ta.score DESC`,
      [testId, req.tenantId]
    );

    const antiCheatLogs = await db.query(
      `SELECT acl.*, s.name AS student_name, s.enrollment_id
       FROM anti_cheat_logs acl
       JOIN students s ON s.id = acl.student_id
       WHERE acl.test_id = ? AND acl.tenant_id = ?
       ORDER BY acl.created_at DESC LIMIT 60`,
      [testId, req.tenantId]
    );

    const whatsappQueue = await db.query(
      'SELECT * FROM whatsapp_queue WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 30',
      [req.tenantId]
    );

    res.json({ success: true, data: { test, attempts, antiCheatLogs, whatsappQueue } });
  })
);

// Manual Bulk Send Test Results via WhatsApp
router.post(
  '/:id/send-whatsapp',
  requirePermissions('communication.manage'),
  asyncHandler(async (req, res) => {
    const testId = Number(req.params.id);
    const test = await db.queryOne('SELECT * FROM online_tests WHERE id = ? AND tenant_id = ?', [
      testId,
      req.tenantId,
    ]);
    if (!test) throw new AppError('Test not found', 404, 'NOT_FOUND');
    if (test.batch_id) await assertTeacherBatchAccess(req, test.batch_id);

    const attempts = await db.query(
      `SELECT ta.*, s.name AS student_name, s.enrollment_id, p.id AS parent_id, p.name AS parent_name, p.phone AS parent_phone
       FROM test_attempts ta
       JOIN students s ON s.id = ta.student_id
       LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1
       LEFT JOIN parents p ON p.id = sp.parent_id
       WHERE ta.test_id = ? AND ta.tenant_id = ? AND ta.status != 'in_progress'`,
      [testId, req.tenantId]
    );

    const msgStatus = getSandboxMessageStatus();
    for (const a of attempts) {
      const msg = `Result Alert (${test.title}): ${a.student_name} scored ${a.score}/${a.max_score} (${a.percentage}%) — Rank #${a.rank_in_test}.`;
      await db.query(
        `INSERT INTO whatsapp_queue (tenant_id, student_id, parent_phone, parent_name, message_type, payload_text, status, provider_ref, sent_at)
         VALUES (?, ?, ?, ?, 'test_result', ?, ?, ?, ${msgStatus === 'sent' ? 'NOW()' : 'NULL'})`,
        [req.tenantId, a.student_id, a.parent_phone || '', a.parent_name || 'Parent', msg, msgStatus, `WA-BULK-${a.id}`]
      );
      await db.query('UPDATE test_attempts SET whatsapp_sent = 1 WHERE id = ?', [a.id]);
    }

    res.json({ success: true, data: { dispatched: attempts.length } });
  })
);

module.exports = router;
