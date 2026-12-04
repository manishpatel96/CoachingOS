const app = require('./app');
const env = require('./config/env');
const db = require('./config/database');

async function startServer() {
  try {
    await db.checkHealth();
    console.log(`Connected cleanly to MySQL database "${env.db.database}" at ${env.db.host}:${env.db.port}`);
  } catch (err) {
    console.error('Warning: MySQL health check failed on startup:', err.message);
  }

  app.listen(env.port, () => {
    console.log(`CoachingOS API running on http://localhost:${env.port}`);
  });
}

startServer();
