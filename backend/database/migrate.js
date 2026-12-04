const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const env = require('../src/config/env');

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
  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    connectTimeout: 4000,
    multipleStatements: true,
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
