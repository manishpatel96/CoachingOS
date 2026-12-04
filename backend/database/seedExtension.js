const db = require('../src/config/database');
const { generateMcqQuestions } = require('../src/modules/tests/aiGenerator');

async function seedAiTestSaasExtension() {
  // 1. Seed SaaS Plans
  const plans = [
    {
      slug: 'starter',
      name: 'Starter Test App (Video Model)',
      setup_fee: 5000,
      monthly_support_fee: 500,
      max_students: 250,
      ai_credits_monthly: 500,
      features: ['White-label Institute Test App', 'AI MCQ Generator', 'WhatsApp Result Alerts'],
    },
    {
      slug: 'growth',
      name: 'Growth ERP + AI Test Suite',
      setup_fee: 5000,
      monthly_support_fee: 1500,
      max_students: 1000,
      ai_credits_monthly: 2000,
      features: ['Full Coaching ERP', 'Anti-Cheat Proctoring', 'UPI Fees & Rank Cards'],
    },
    {
      slug: 'enterprise',
      name: 'Enterprise Multi-Branch SaaS',
      setup_fee: 10000,
      monthly_support_fee: 3000,
      max_students: 5000,
      ai_credits_monthly: 10000,
      features: ['Multi-Branch + Custom Domain', 'Instagram Auto-Comments', 'Priority SLA Support'],
    },
  ];

  for (const p of plans) {
    await db.query(
      `INSERT INTO saas_plans (slug, name, setup_fee, monthly_support_fee, max_students, ai_credits_monthly, features_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), setup_fee = VALUES(setup_fee), monthly_support_fee = VALUES(monthly_support_fee)`,
      [p.slug, p.name, p.setup_fee, p.monthly_support_fee, p.max_students, p.ai_credits_monthly, JSON.stringify(p.features)]
    );
  }

  const yuva = await db.queryOne('SELECT id FROM tenants WHERE slug = ?', ['yuva-career-academy']);
  const apex = await db.queryOne('SELECT id FROM tenants WHERE slug = ?', ['apex-science']);
  if (!yuva) return;

  // Update branding & fees on tenants
  await db.query(
    `UPDATE tenants SET primary_color = '#2563eb', secondary_color = '#4f46e5',
     tagline = 'AI-Powered Foundation, Board & JEE Test Platform', setup_fee = 5000, monthly_support_fee = 500
     WHERE id = ?`,
    [yuva.id]
  );
  if (apex) {
    await db.query(
      `UPDATE tenants SET primary_color = '#059669', secondary_color = '#0d9488',
       tagline = 'Jaipur Premier NEET & JEE AI Testing App', setup_fee = 5000, monthly_support_fee = 500
       WHERE id = ?`,
      [apex.id]
    );
  }

  // Skip if already seeded
  const existingQ = await db.queryOne('SELECT COUNT(*) AS cnt FROM question_bank WHERE tenant_id = ?', [yuva.id]);
  if (existingQ && existingQ.cnt > 0) {
    console.log('AI Test SaaS extension already seeded.');
    return;
  }

  // 2. SaaS Invoices (Setup Fee ₹5,000 + Monthly Support ₹500)
  await db.query(
    `INSERT INTO saas_invoices (tenant_id, invoice_no, billing_type, title, amount, due_date, status, payment_ref, paid_at)
     VALUES
     (?, 'INV-YCA-SETUP-01', 'setup_fee', 'One-Time White-Label CoachingOS + AI Test App Setup', 5000.00, DATE_SUB(CURDATE(), INTERVAL 45 DAY), 'paid', 'RZP_SETUP_9912', DATE_SUB(NOW(), INTERVAL 45 DAY)),
     (?, 'INV-YCA-SUP-05', 'monthly_support', 'Monthly Maintenance, Cloud & AI Support (May)', 500.00, DATE_SUB(CURDATE(), INTERVAL 15 DAY), 'paid', 'UPI_SUP_4401', DATE_SUB(NOW(), INTERVAL 15 DAY)),
     (?, 'INV-YCA-SUP-06', 'monthly_support', 'Monthly Maintenance, Cloud & AI Support (June)', 500.00, DATE_ADD(CURDATE(), INTERVAL 5 DAY), 'pending', NULL, NULL)`,
    [yuva.id, yuva.id, yuva.id]
  );
  if (apex) {
    await db.query(
      `INSERT INTO saas_invoices (tenant_id, invoice_no, billing_type, title, amount, due_date, status, payment_ref, paid_at)
       VALUES
       (?, 'INV-APX-SETUP-01', 'setup_fee', 'One-Time White-Label AI Test App Setup', 5000.00, DATE_SUB(CURDATE(), INTERVAL 10 DAY), 'paid', 'UPI_APX_5000', DATE_SUB(NOW(), INTERVAL 10 DAY)),
       (?, 'INV-APX-SUP-06', 'monthly_support', 'Monthly Support & Hosting Fee', 500.00, DATE_ADD(CURDATE(), INTERVAL 10 DAY), 'pending', NULL, NULL)`,
      [apex.id, apex.id]
    );
  }

  // 3. Support & Maintenance Tickets
  const owner = await db.queryOne("SELECT id FROM users WHERE tenant_id = ? AND email = 'owner@yuvaacademy.in'", [yuva.id]);
  await db.query(
    `INSERT INTO support_tickets (tenant_id, created_by, subject, category, priority, description, status, resolution_notes)
     VALUES
     (?, ?, 'Enable Custom Domain test.yuvaacademy.in', 'branding', 'medium', 'Please point SSL certificate for our custom student test app domain.', 'open', NULL),
     (?, ?, 'Configure WhatsApp Result Template', 'whatsapp', 'low', 'Need parent rank card template verified for automated online test results.', 'resolved', 'Template verified and active on WhatsApp Business Cloud.')`,
    [yuva.id, owner?.id || null, yuva.id, owner?.id || null]
  );

  // 4. Seed AI Question Bank
  const mathGen = await generateMcqQuestions({ subject: 'Mathematics', topic: 'Algebra & Trigonometry', difficulty: 'medium', count: 5, marks: 4, negativeMarks: 1 });
  const physGen = await generateMcqQuestions({ subject: 'Physics', topic: 'Mechanics & Electricity', difficulty: 'medium', count: 4, marks: 4, negativeMarks: 1 });
  const chemGen = await generateMcqQuestions({ subject: 'Chemistry', topic: 'Atomic Structure & Bonding', difficulty: 'easy', count: 3, marks: 4, negativeMarks: 1 });

  const mathIds = [];
  const sciIds = [];

  for (const q of mathGen.questions) {
    const r = await db.query(
      `INSERT INTO question_bank (tenant_id, subject, topic, difficulty, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, marks, negative_marks, source, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ai_generated', ?)`,
      [yuva.id, q.subject, q.topic, q.difficulty, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option, q.explanation, q.marks, q.negative_marks, owner?.id || null]
    );
    mathIds.push(r.insertId);
  }

  for (const q of [...physGen.questions, ...chemGen.questions]) {
    const r = await db.query(
      `INSERT INTO question_bank (tenant_id, subject, topic, difficulty, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, marks, negative_marks, source, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ai_generated', ?)`,
      [yuva.id, q.subject, q.topic, q.difficulty, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option, q.explanation, q.marks, q.negative_marks, owner?.id || null]
    );
    sciIds.push(r.insertId);
  }

  await db.query(
    `INSERT INTO ai_generation_jobs (tenant_id, user_id, subject, topic, difficulty, requested_count, generated_count, provider)
     VALUES (?, ?, 'Mathematics', 'Algebra & Trigonometry', 'medium', 5, 5, 'coachingos_ai_studio_engine')`,
    [yuva.id, owner?.id || null]
  );

  // 5. Seed Online Tests (1 Live Test ready to take + 1 Completed Test with Attempts, Ranks & Anti-Cheat Logs)
  const batch = await db.queryOne('SELECT id FROM batches WHERE tenant_id = ? LIMIT 1', [yuva.id]);

  const liveTestRes = await db.query(
    `INSERT INTO online_tests (tenant_id, batch_id, title, subject, description, duration_minutes, total_marks, passing_marks, negative_marking_enabled, shuffle_questions, protect_answer_key, copy_protection_enabled, tab_switch_limit, auto_whatsapp_result, status, created_by)
     VALUES (?, ?, 'AI Live Mock Test: Mathematics Mastery', 'Mathematics', 'Timed anti-cheat online test with instant rank calculation and WhatsApp parent report.', 20, ?, 8, 1, 1, 1, 1, 5, 1, 'live', ?)`,
    [yuva.id, batch?.id || null, mathIds.length * 4, owner?.id || null]
  );
  for (let i = 0; i < mathIds.length; i++) {
    await db.query(
      'INSERT INTO online_test_questions (tenant_id, test_id, question_id, sort_order, marks, negative_marks) VALUES (?, ?, ?, ?, 4, 1)',
      [yuva.id, liveTestRes.insertId, mathIds[i], i + 1]
    );
  }

  const completedTestRes = await db.query(
    `INSERT INTO online_tests (tenant_id, batch_id, title, subject, description, duration_minutes, total_marks, passing_marks, negative_marking_enabled, shuffle_questions, protect_answer_key, copy_protection_enabled, tab_switch_limit, auto_whatsapp_result, status, created_by)
     VALUES (?, ?, 'Physics & Chemistry Weekly AI Sprint', 'Science', 'Completed proctored test with evaluated ranks and parent WhatsApp alerts.', 15, ?, 12, 0, 1, 0, 1, 5, 1, 'completed', ?)`,
    [yuva.id, batch?.id || null, sciIds.length * 4, owner?.id || null]
  );
  for (let i = 0; i < sciIds.length; i++) {
    await db.query(
      'INSERT INTO online_test_questions (tenant_id, test_id, question_id, sort_order, marks, negative_marks) VALUES (?, ?, ?, ?, 4, 0)',
      [yuva.id, completedTestRes.insertId, sciIds[i], i + 1]
    );
  }

  // Seed 4 completed attempts + anti-cheat log + whatsapp queue on Test 2
  const students = await db.query('SELECT id, name, enrollment_id FROM students WHERE tenant_id = ? ORDER BY id ASC LIMIT 4', [yuva.id]);
  const scores = [
    { correct: 7, wrong: 0, tab: 0, copy: 0 },
    { correct: 6, wrong: 1, tab: 1, copy: 0 },
    { correct: 5, wrong: 2, tab: 2, copy: 1 },
    { correct: 4, wrong: 3, tab: 0, copy: 0 },
  ];

  for (let i = 0; i < students.length; i++) {
    const st = students[i];
    const sc = scores[i];
    const score = sc.correct * 4;
    const maxScore = sciIds.length * 4;
    const pct = Number(((score / maxScore) * 100).toFixed(2));
    const taRes = await db.query(
      `INSERT INTO test_attempts (tenant_id, test_id, student_id, started_at, expires_at, submitted_at, status, total_questions, attempted_count, correct_count, wrong_count, score, max_score, percentage, rank_in_test, tab_switch_count, copy_attempt_count, whatsapp_sent)
       VALUES (?, ?, ?, DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_SUB(NOW(), INTERVAL 47 HOUR), DATE_SUB(NOW(), INTERVAL 2 DAY), 'submitted', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [yuva.id, completedTestRes.insertId, st.id, sciIds.length, sc.correct + sc.wrong, sc.correct, sc.wrong, score, maxScore, pct, i + 1, sc.tab, sc.copy]
    );

    if (sc.tab > 0) {
      await db.query(
        `INSERT INTO anti_cheat_logs (tenant_id, attempt_id, student_id, test_id, event_type, details)
         VALUES (?, ?, ?, ?, 'tab_switch', 'Browser visibility changed during exam')`,
        [yuva.id, taRes.insertId, st.id, completedTestRes.insertId]
      );
    }

    await db.query(
      `INSERT INTO whatsapp_queue (tenant_id, student_id, parent_phone, parent_name, message_type, payload_text, status, provider_ref, sent_at)
       VALUES (?, ?, '+91-9825010001', 'Parent', 'test_result', ?, 'delivered', ?, NOW())`,
      [yuva.id, st.id, `Online Test Result: ${st.name} scored ${score}/${maxScore} (${pct}%) - Rank #${i + 1}`, `WA-SEED-${taRes.insertId}`]
    );
  }

  console.log('AI Test SaaS extension seeded cleanly!');
}

if (require.main === module) {
  seedAiTestSaasExtension()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Extension seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seedAiTestSaasExtension };
