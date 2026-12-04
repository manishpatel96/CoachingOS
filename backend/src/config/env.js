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

const parsedDb = parseDatabaseUrl(process.env.DATABASE_URL);

const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || '',
  db: {
    host: parsedDb?.host || process.env.DB_HOST || '127.0.0.1',
    port: parsedDb?.port || Number(process.env.DB_PORT || 3306),
    user: parsedDb?.user || process.env.DB_USER || 'root',
    password: parsedDb?.password ?? process.env.DB_PASSWORD ?? '',
    database: parsedDb?.database || process.env.DB_NAME || 'coachingos_db',
  },
  jwt: {
    accessSecret:
      process.env.JWT_ACCESS_SECRET || 'coachingos_dev_access_secret_minimum_32_characters',
    refreshSecret:
      process.env.JWT_REFRESH_SECRET || 'coachingos_dev_refresh_secret_minimum_32_characters',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresDays: Number(process.env.JWT_REFRESH_EXPIRES_DAYS || 7),
  },
  cookie: {
    secure: process.env.COOKIE_SECURE === 'true',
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
    razorpayKeyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_coachingos_demo',
    defaultUpiId: process.env.DEFAULT_UPI_ID || 'yuvaacademy@upi',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
  },
};

module.exports = env;
