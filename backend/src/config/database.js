const fs = require('fs');
const mysql = require('mysql2/promise');
const env = require('./env');

function buildSslConfig() {
  if (!env.db.ssl) return undefined;
  const ssl = {
    rejectUnauthorized: env.db.sslRejectUnauthorized,
  };
  if (env.db.sslCaPath) {
    ssl.ca = fs.readFileSync(env.db.sslCaPath, 'utf8');
  }
  return ssl;
}

const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  waitForConnections: true,
  connectionLimit: 15,
  queueLimit: 0,
  connectTimeout: 5000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  timezone: '+00:00',
  decimalNumbers: true,
  ssl: buildSslConfig(),
});

pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00'");
});

async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const tx = {
      query: async (sql, params = []) => {
        const [rows] = await conn.execute(sql, params);
        return rows;
      },
      queryOne: async (sql, params = []) => {
        const [rows] = await conn.execute(sql, params);
        return rows[0] || null;
      },
    };
    const result = await fn(tx);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function checkHealth() {
  const [rows] = await pool.query('SELECT 1 AS ok');
  return rows[0]?.ok === 1;
}

module.exports = {
  pool,
  query,
  queryOne,
  withTransaction,
  checkHealth,
  buildSslConfig,
};
