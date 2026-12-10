const http = require('http');
const app = require('./app');
const env = require('./config/env');
const db = require('./config/database');
const { initSocketServer } = require('./realtime/socketServer');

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

  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  httpServer.listen(env.port, () => {
    console.log(`CoachingOS API + Socket.IO (${env.nodeEnv}) running on port ${env.port}`);
  });
}

startServer();
