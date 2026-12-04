const crypto = require('crypto');
const env = require('../config/env');
const AppError = require('./AppError');

const ENC_PREFIX = 'enc:v1:';

function getAesKey() {
  const source = env.encryptionKey || (env.isProduction ? '' : env.jwt.accessSecret);
  if (!source) {
    throw new AppError('Encryption key is not configured on the server.', 500, 'ENCRYPTION_NOT_CONFIGURED');
  }
  return crypto.createHash('sha256').update(source).digest();
}

function isEncryptedSecret(value) {
  return typeof value === 'string' && value.startsWith(ENC_PREFIX);
}

function encryptSecret(plaintext) {
  if (!plaintext || typeof plaintext !== 'string') return null;
  const trimmed = plaintext.trim();
  if (!trimmed) return null;
  if (isEncryptedSecret(trimmed)) return trimmed;

  const key = getAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecret(stored) {
  if (!stored || typeof stored !== 'string') return '';
  if (!isEncryptedSecret(stored)) {
    // Legacy plaintext stored prior to encryption migration
    return stored;
  }

  try {
    const parts = stored.slice(ENC_PREFIX.length).split(':');
    if (parts.length !== 3) return '';
    const [ivHex, tagHex, dataHex] = parts;
    const key = getAesKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch (err) {
    console.warn('Unable to decrypt stored secret:', err.message);
    return '';
  }
}

function parseTenantSettings(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return { ...raw };
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function redactTenant(tenantRow) {
  if (!tenantRow || typeof tenantRow !== 'object') return tenantRow;
  const settings = parseTenantSettings(tenantRow.settings_json);
  const { settings_json: _removed, ...safeTenant } = tenantRow;

  return {
    ...safeTenant,
    hasGeminiKey: Boolean(settings.geminiApiKey),
    hasMetaWebhookSecret: Boolean(settings.metaAppSecret),
    enrollmentPrefix: settings.enrollmentPrefix || null,
  };
}

function verifyHmacSha256({ secret, rawBody, signatureHeader, prefix = 'sha256=' }) {
  if (!secret || !rawBody || !signatureHeader || typeof signatureHeader !== 'string') {
    return false;
  }
  const normalized = signatureHeader.trim();
  const sigHex = prefix ? (normalized.startsWith(prefix) ? normalized.slice(prefix.length) : '') : normalized;
  if (!sigHex || !/^[0-9a-f]+$/i.test(sigHex)) {
    return false;
  }

  const expectedHex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(sigHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

module.exports = {
  encryptSecret,
  decryptSecret,
  isEncryptedSecret,
  parseTenantSettings,
  redactTenant,
  verifyHmacSha256,
};
