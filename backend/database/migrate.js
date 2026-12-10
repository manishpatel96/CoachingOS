const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const env = require('../src/config/env');
const { encryptSecret, isEncryptedSecret, parseTenantSettings } = require('../src/utils/crypto');

async function ensureColumn(connection, table, column, definition) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS cnt FROM information_schema.columns
     WHERE table_schema = ? AND table_name = ? AND column_name = ?`,
    [env.db.database, table, column]
  );
  if (rows[0].cnt === 0) {
    await connection.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }
}

async function migrate() {
  const sslConfig = env.db.ssl
    ? {
        rejectUnauthorized: env.db.sslRejectUnauthorized,
        ...(env.db.sslCaPath ? { ca: fs.readFileSync(env.db.sslCaPath, 'utf8') } : {}),
      }
    : undefined;

  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    connectTimeout: 4000,
    multipleStatements: true,
    ssl: sslConfig,
  });

  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${env.db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await connection.query(`USE \`${env.db.database}\``);

    const migDir = path.resolve(__dirname, 'migrations');
    const files = fs
      .readdirSync(migDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const f of files) {
      const sql = fs.readFileSync(path.join(migDir, f), 'utf8');
      await connection.query(sql);
      console.log(`Applied migration: ${f}`);
    }

    // Idempotent white-label & billing columns on tenants
    await ensureColumn(connection, 'tenants', 'primary_color', "VARCHAR(20) NOT NULL DEFAULT '#2563eb'");
    await ensureColumn(connection, 'tenants', 'secondary_color', "VARCHAR(20) NOT NULL DEFAULT '#4f46e5'");
    await ensureColumn(connection, 'tenants', 'tagline', 'VARCHAR(220) NULL');
    await ensureColumn(connection, 'tenants', 'custom_domain', 'VARCHAR(160) NULL');
    await ensureColumn(connection, 'tenants', 'setup_fee', 'DECIMAL(10, 2) NOT NULL DEFAULT 5000.00');
    await ensureColumn(connection, 'tenants', 'monthly_support_fee', 'DECIMAL(10, 2) NOT NULL DEFAULT 500.00');
    await ensureColumn(connection, 'tenants', 'onboarding_completed', 'TINYINT(1) NOT NULL DEFAULT 1');

    // Phase 1 Security Hardening: invite tokens on users
    await ensureColumn(connection, 'users', 'must_set_password', 'TINYINT(1) NOT NULL DEFAULT 0');
    await ensureColumn(connection, 'users', 'invite_token_hash', 'VARCHAR(255) NULL');
    await ensureColumn(connection, 'users', 'invite_token_expires_at', 'DATETIME NULL');
    await ensureColumn(connection, 'users', 'invited_at', 'DATETIME NULL');
    await ensureColumn(connection, 'users', 'invite_accepted_at', 'DATETIME NULL');

    // Phase 1 Security Hardening: payment verification & mock flags on fee_payments
    await ensureColumn(connection, 'fee_payments', 'gateway_order_id', 'VARCHAR(120) NULL');
    await ensureColumn(connection, 'fee_payments', 'gateway_payment_id', 'VARCHAR(120) NULL');
    await ensureColumn(connection, 'fee_payments', 'gateway_signature_verified', 'TINYINT(1) NOT NULL DEFAULT 0');
    await ensureColumn(connection, 'fee_payments', 'is_mock', 'TINYINT(1) NOT NULL DEFAULT 0');

    // Phase 1 Security Hardening: gateway fields & pending verification status on saas_invoices
    await ensureColumn(connection, 'saas_invoices', 'payment_method', 'VARCHAR(40) NULL');
    await ensureColumn(connection, 'saas_invoices', 'gateway_order_id', 'VARCHAR(120) NULL');
    await ensureColumn(connection, 'saas_invoices', 'gateway_payment_id', 'VARCHAR(120) NULL');
    await ensureColumn(connection, 'saas_invoices', 'gateway_signature_verified', 'TINYINT(1) NOT NULL DEFAULT 0');
    await ensureColumn(connection, 'saas_invoices', 'is_mock', 'TINYINT(1) NOT NULL DEFAULT 0');
    await ensureColumn(connection, 'saas_invoices', 'verified_by', 'BIGINT UNSIGNED NULL');
    await connection.query(
      "ALTER TABLE saas_invoices MODIFY COLUMN status ENUM('pending', 'pending_verification', 'paid', 'overdue') NOT NULL DEFAULT 'pending'"
    );

    // Video Feature Parity: Public Website Upcoming Courses, Real PDF Study Notes & Faculty Profiles
    await ensureColumn(connection, 'courses', 'course_status', "ENUM('ongoing', 'upcoming', 'completed') NOT NULL DEFAULT 'ongoing'");
    await ensureColumn(connection, 'courses', 'start_date', 'DATE NULL');
    await ensureColumn(connection, 'courses', 'highlights', 'TEXT NULL');
    await ensureColumn(connection, 'courses', 'instructor_names', 'VARCHAR(255) NULL');

    await ensureColumn(connection, 'library_resources', 'batch_id', 'BIGINT UNSIGNED NULL');
    await ensureColumn(connection, 'library_resources', 'subject_name', 'VARCHAR(120) NULL');
    await ensureColumn(connection, 'library_resources', 'uploaded_by', 'BIGINT UNSIGNED NULL');
    await ensureColumn(connection, 'library_resources', 'file_path', 'VARCHAR(500) NULL');
    await ensureColumn(connection, 'library_resources', 'file_name', 'VARCHAR(255) NULL');
    await ensureColumn(connection, 'library_resources', 'file_size', 'BIGINT UNSIGNED NULL');
    await ensureColumn(connection, 'library_resources', 'mime_type', 'VARCHAR(120) NULL');

    await ensureColumn(connection, 'users', 'qualification', 'VARCHAR(160) NULL');
    await ensureColumn(connection, 'users', 'experience_years', 'INT UNSIGNED NULL');
    await ensureColumn(connection, 'users', 'bio', 'TEXT NULL');

    // Seed sample upcoming courses for existing demo tenant if none present yet
    const [yuvaRows] = await connection.query("SELECT id FROM tenants WHERE slug = 'yuva-career-academy' LIMIT 1");
    if (yuvaRows.length > 0) {
      const tId = yuvaRows[0].id;
      const [upcomingCnt] = await connection.query(
        "SELECT COUNT(*) AS cnt FROM courses WHERE tenant_id = ? AND course_status = 'upcoming'",
        [tId]
      );
      if (Number(upcomingCnt[0]?.cnt || 0) === 0) {
        await connection.query(
          `INSERT INTO courses (tenant_id, name, code, category, duration_months, default_fee, description, course_status, start_date, highlights, instructor_names, status)
           VALUES
             (?, 'Summer JEE / NEET Foundation Bootcamp', 'BOOT-2026', 'Upcoming Special', 3, 14500.00,
              'Fast-track conceptual bridge course with daily DPPs, AI mock tests, and doubt counters.',
              'upcoming', DATE_ADD(CURDATE(), INTERVAL 18 DAY),
              'Daily Practice Problems, Weekly AI CBT Test, Printed & PDF Notes, 1-on-1 Faculty Doubt Sessions',
              'Ms. Ria Sharma, Mr. Arun Patel', 'active'),
             (?, 'Class 12 Physics & Calculus Rankers Track', 'RANK-12U', 'Competitive', 6, 28000.00,
              'High-yield PYQ mastery and rank accelerator batch for upcoming board & competitive aspirants.',
              'upcoming', DATE_ADD(CURDATE(), INTERVAL 30 DAY),
              'Full Syllabus Revision, 20 Full-Length Rankers Tests, Personal Mentorship',
              'Mr. Arun Patel, Ms. Neha Singh', 'active')`,
          [tId, tId]
        );
      }

      // Enrich seeded faculty details if bio is empty
      await connection.query(
        `UPDATE users SET
           qualification = CASE
             WHEN email = 'ria.sharma@yuvaacademy.in' AND qualification IS NULL THEN 'M.Sc. Mathematics (Gold Medalist)'
             WHEN email = 'arun.patel@yuvaacademy.in' AND qualification IS NULL THEN 'M.Tech (NIT Surat), Physics Mentor'
             WHEN email = 'neha.singh@yuvaacademy.in' AND qualification IS NULL THEN 'M.Sc. Chemistry, 8+ Yrs NEET Coaching'
             WHEN email = 'vikram.joshi@yuvaacademy.in' AND qualification IS NULL THEN 'M.Sc. Mathematics & JEE Expert'
             WHEN email = 'pooja.mehta@yuvaacademy.in' AND qualification IS NULL THEN 'M.A., Ph.D Scholar - Academic Mentor'
             ELSE qualification
           END,
           experience_years = CASE
             WHEN email = 'ria.sharma@yuvaacademy.in' AND experience_years IS NULL THEN 9
             WHEN email = 'arun.patel@yuvaacademy.in' AND experience_years IS NULL THEN 11
             WHEN email = 'neha.singh@yuvaacademy.in' AND experience_years IS NULL THEN 8
             WHEN email = 'vikram.joshi@yuvaacademy.in' AND experience_years IS NULL THEN 7
             WHEN email = 'pooja.mehta@yuvaacademy.in' AND experience_years IS NULL THEN 10
             ELSE experience_years
           END
         WHERE tenant_id = ?`,
        [tId]
      );
    }

    // Encrypt any legacy plaintext API secrets inside tenants.settings_json
    const [tenantRows] = await connection.query(
      'SELECT id, settings_json FROM tenants WHERE settings_json IS NOT NULL'
    );
    for (const row of tenantRows) {
      const settings = parseTenantSettings(row.settings_json);
      let changed = false;
      if (settings.geminiApiKey && !isEncryptedSecret(settings.geminiApiKey)) {
        settings.geminiApiKey = encryptSecret(settings.geminiApiKey);
        changed = true;
      }
      if (settings.metaAppSecret && !isEncryptedSecret(settings.metaAppSecret)) {
        settings.metaAppSecret = encryptSecret(settings.metaAppSecret);
        changed = true;
      }
      if (changed) {
        await connection.query('UPDATE tenants SET settings_json = ? WHERE id = ?', [
          JSON.stringify(settings),
          row.id,
        ]);
      }
    }

    console.log(`All migrations completed cleanly on database "${env.db.database}".`);
  } finally {
    await connection.end();
  }
}

if (require.main === module) {
  migrate()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

module.exports = { migrate };
