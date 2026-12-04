const db = require('../config/database');

async function recordAuditLog({
  tenantId = null,
  userId = null,
  action,
  entityType = null,
  entityId = null,
  details = null,
  ipAddress = null,
}) {
  try {
    await db.query(
      `INSERT INTO audit_logs (tenant_id, user_id, action, entity_type, entity_id, details_json, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        tenantId,
        userId,
        action,
        entityType,
        entityId,
        details ? JSON.stringify(details) : null,
        ipAddress,
      ]
    );
  } catch (err) {
    console.error('Audit log insert failed:', err.message);
  }
}

module.exports = { recordAuditLog };
