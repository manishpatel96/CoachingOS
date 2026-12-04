module.exports = {
  apps: [
    {
      name: 'coachingos-api',
      cwd: './backend',
      script: './src/server.js',
      // Use fork mode (1 instance) while rate limits use in-memory stores.
      // Switch to cluster mode after configuring a shared Redis store for express-rate-limit.
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env_production: {
        NODE_ENV: 'production',
        PORT: 5000,
      },
      out_file: '/var/log/coachingos/api-out.log',
      error_file: '/var/log/coachingos/api-err.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },
  ],
};
