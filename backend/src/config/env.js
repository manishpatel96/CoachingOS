const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function parseDatabaseUrl(urlStr) {
  if (!urlStr) return null;
  try {
    const parsed = new URL(urlStr);
    return {
      host: parsed.hostname || '127.0.0.1',
      port: Number(parsed.port || 3306),
      user: decodeURIComponent(parsed.username || 'root'),
      password: decodeURIComponent(parsed.password || ''),
      database: (parsed.pathname || '/coachingos_db').replace(/^\//, ''),
    };
  } catch {
    return null;
  }
}

const KNOWN_WEAK_SECRETS = new Set([
  'change_this_to_a_long_random_access_secret_at_least_32_chars',
  'change_this_to_a_different_long_random_refresh_secret_32_chars',
  'coachingos_dev_access_secret_minimum_32_characters',
  'coachingos_dev_refresh_secret_minimum_32_characters',
  'coachingos_prod_access_secret_key_9f8e7d6c5b4a3210_random_v1',
  'coachingos_prod_refresh_secret_key_1a2b3c4d5e6f7890_random_v2',
  'change_this_to_a_32_byte_random_encryption_key',
]);

const parsedDb = parseDatabaseUrl(process.env.DATABASE_URL);

const env = {
  port: Number(process.env.PORT || 5000),
  get nodeEnv() {
    return process.env.NODE_ENV || 'development';
  },
  get isProduction() {
    return (process.env.NODE_ENV || 'development') === 'production';
  },
  get isTest() {
    return (process.env.NODE_ENV || 'development') === 'test';
  },
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  getCorsOrigins() {
    const rawList = [
      process.env.FRONTEND_URL || 'http://localhost:5173',
      ...(process.env.CORS_ORIGINS || '').split(','),
    ];
    if (!this.isProduction) {
      rawList.push('http://localhost:5173', 'http://127.0.0.1:5173');
    }
    return [...new Set(rawList.map((s) => s.trim()).filter(Boolean))];
  },
  databaseUrl: process.env.DATABASE_URL || '',
  db: {
    host: parsedDb?.host || process.env.DB_HOST || '127.0.0.1',
    port: parsedDb?.port || Number(process.env.DB_PORT || 3306),
    user: parsedDb?.user || process.env.DB_USER || 'root',
    password: parsedDb?.password ?? process.env.DB_PASSWORD ?? '',
    database: parsedDb?.database || process.env.DB_NAME || 'coachingos_db',
    ssl: process.env.DB_SSL === 'true',
    sslRejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
    sslCaPath: process.env.DB_SSL_CA || '',
  },
  jwt: {
    get accessSecret() {
      return process.env.JWT_ACCESS_SECRET || 'coachingos_dev_access_secret_minimum_32_characters';
    },
    get refreshSecret() {
      return process.env.JWT_REFRESH_SECRET || 'coachingos_dev_refresh_secret_minimum_32_characters';
    },
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresDays: Number(process.env.JWT_REFRESH_EXPIRES_DAYS || 7),
  },
  get encryptionKey() {
    return process.env.ENCRYPTION_KEY || '';
  },
  cookie: {
    get secure() {
      return process.env.COOKIE_SECURE === 'true';
    },
    sameSite: process.env.COOKIE_SAMESITE || 'lax',
  },
  superAdmin: {
    name: process.env.SUPER_ADMIN_NAME || 'Platform Admin',
    email: process.env.SUPER_ADMIN_EMAIL || 'admin@coachingos.com',
    password: process.env.SUPER_ADMIN_PASSWORD || 'Admin@CoachingOS123!',
  },
  integrations: {
    whatsappProvider: process.env.WHATSAPP_PROVIDER || 'sandbox',
    smsProvider: process.env.SMS_PROVIDER || 'sandbox',
    emailProvider: process.env.EMAIL_PROVIDER || 'sandbox',
    get razorpayKeyId() {
      return process.env.RAZORPAY_KEY_ID || 'rzp_test_coachingos_demo';
    },
    get razorpayKeySecret() {
      return process.env.RAZORPAY_KEY_SECRET || 'demo_secret';
    },
    get razorpayWebhookSecret() {
      return process.env.RAZORPAY_WEBHOOK_SECRET || '';
    },
    get allowPaymentDemo() {
      return (process.env.NODE_ENV || 'development') !== 'production' && process.env.ALLOW_PAYMENT_DEMO !== 'false';
    },
    defaultUpiId: process.env.DEFAULT_UPI_ID || 'yuvaacademy@upi',
    get geminiApiKey() {
      return process.env.GEMINI_API_KEY || '';
    },
    get metaAppSecret() {
      return process.env.META_APP_SECRET || '';
    },
    get metaVerifyToken() {
      return process.env.META_VERIFY_TOKEN || '';
    },
  },
};

function isWeakSecret(val) {
  if (!val || typeof val !== 'string' || val.trim().length < 32) return true;
  if (KNOWN_WEAK_SECRETS.has(val.trim())) return true;
  if (/^change_this/i.test(val.trim())) return true;
  return false;
}

function validateProductionEnv(rawEnv = process.env) {
  const errors = [];
  const parsed = parseDatabaseUrl(rawEnv.DATABASE_URL);
  const dbUser = parsed?.user || rawEnv.DB_USER || 'root';
  const dbPass = parsed?.password ?? rawEnv.DB_PASSWORD ?? '';
  const frontendUrl = (rawEnv.FRONTEND_URL || '').trim();

  if (isWeakSecret(rawEnv.JWT_ACCESS_SECRET)) {
    errors.push('JWT_ACCESS_SECRET must be set to a strong unique random string (>= 32 chars).');
  }
  if (isWeakSecret(rawEnv.JWT_REFRESH_SECRET)) {
    errors.push('JWT_REFRESH_SECRET must be set to a strong unique random string (>= 32 chars).');
  }
  if (rawEnv.JWT_ACCESS_SECRET && rawEnv.JWT_ACCESS_SECRET === rawEnv.JWT_REFRESH_SECRET) {
    errors.push('JWT_REFRESH_SECRET must be different from JWT_ACCESS_SECRET.');
  }
  if (isWeakSecret(rawEnv.ENCRYPTION_KEY)) {
    errors.push('ENCRYPTION_KEY must be set to a strong unique random string (>= 32 chars) for tenant API secrets.');
  }
  if (rawEnv.COOKIE_SECURE !== 'true') {
    errors.push('COOKIE_SECURE must be set to "true" in production (requires HTTPS).');
  }
  if (!frontendUrl || /localhost|127\.0\.0\.1/i.test(frontendUrl)) {
    errors.push('FRONTEND_URL must be configured to the live production origin (not localhost).');
  }
  if (dbUser === 'root') {
    errors.push('Database connection must use a dedicated non-root MySQL user in production.');
  }
  if (!dbPass) {
    errors.push('Database password must not be empty in production.');
  }
  if ((rawEnv.SUPER_ADMIN_PASSWORD || '') === 'Admin@CoachingOS123!') {
    errors.push('SUPER_ADMIN_PASSWORD must be changed from the default demo password.');
  }
  if ((rawEnv.RAZORPAY_KEY_SECRET || '') === 'demo_secret') {
    errors.push('RAZORPAY_KEY_SECRET must not use the demo placeholder in production.');
  }

  if (errors.length > 0) {
    throw new Error(`Production environment validation failed:\n - ${errors.join('\n - ')}`);
  }
  return true;
}

module.exports = Object.assign(env, { validateProductionEnv });
