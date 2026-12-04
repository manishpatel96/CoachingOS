const app = require('./app');
const env = require('./config/env');
const db = require('./config/database');

async function startServer() {
  if (env.isProduction) {
    env.validateProductionEnv(process.env);
  }

  try {
    await db.checkHealth();
    console.log(`Connected cleanly to MySQL database "${env.db.database}" at ${env.db.host}:${env.db.port}`);
  } catch (err) {
    console.error('MySQL health check failed on startup:', err.message);
    if (env.isProduction) {
      process.exit(1);
    }
  }

  app.listen(env.port, () => {
    console.log(`CoachingOS API (${env.nodeEnv}) running on port ${env.port}`);
  });
}

startServer();
