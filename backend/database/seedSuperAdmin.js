const bcrypt = require('bcryptjs');
const db = require('../src/config/database');
const env = require('../src/config/env');
const { ensureSystemPermissionsAndSuperAdminRole } = require('../src/modules/roles/rbacBootstrap');

async function seedSuperAdmin() {
  const superRoleId = await ensureSystemPermissionsAndSuperAdminRole(db);

  const existing = await db.queryOne('SELECT id FROM users WHERE email = ?', [env.superAdmin.email]);
  const passwordHash = await bcrypt.hash(env.superAdmin.password, 10);

  let userId;
  if (existing) {
    await db.query(
      'UPDATE users SET name = ?, password_hash = ?, status = ? WHERE id = ?',
      [env.superAdmin.name, passwordHash, 'active', existing.id]
    );
    userId = existing.id;
  } else {
    const res = await db.query(
      `INSERT INTO users (tenant_id, name, email, phone, password_hash, designation, status)
       VALUES (NULL, ?, ?, ?, ?, ?, 'active')`,
      [env.superAdmin.name, env.superAdmin.email, '+91-9000000000', passwordHash, 'Platform Super Admin']
    );
    userId = res.insertId;
  }

  await db.query('INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)', [
    userId,
    superRoleId,
  ]);

  console.log(`Super Admin ready: ${env.superAdmin.email}`);
}

if (require.main === module) {
  seedSuperAdmin()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Super Admin seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seedSuperAdmin };
