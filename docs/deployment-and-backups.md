# CoachingOS Deployment & Backup Guide (Hosting-Independent)

## 1. Dedicated Non-Root MySQL User Setup
Never run CoachingOS API as MySQL `root` in production.

```sql
CREATE DATABASE IF NOT EXISTS coachingos_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER 'coachingos_app'@'127.0.0.1'
  IDENTIFIED BY 'REPLACE_WITH_STRONG_UNIQUE_PASSWORD';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON coachingos_db.*
  TO 'coachingos_app'@'127.0.0.1';

FLUSH PRIVILEGES;
```

### Optional MySQL TLS Support
If your MySQL server is hosted remotely or over a network, enable TLS in `backend/.env`:
```env
DB_SSL=true
DB_SSL_REJECT_UNAUTHORIZED=true
DB_SSL_CA=/etc/ssl/certs/mysql-ca.pem
```

---

## 2. Production Environment Setup
1. Copy `backend/.env.production.example` to `backend/.env`.
2. Generate 64-character random secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`):
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. Ensure `NODE_ENV=production`, `COOKIE_SECURE=true`, and `ALLOW_PAYMENT_DEMO=false`.
   Note: `backend/src/server.js` validates these at startup and refuses to boot in `production` if weak/missing secrets, `COOKIE_SECURE!=true`, or `root` DB credentials are detected.

---

## 3. Database Migration & Initial Bootstrap
In production, run migrations and seed **only** the Platform Super Admin (never run `seed:demo` or `seed:ai`):
```bash
cd backend
npm ci --omit=dev
npm run db:migrate
npm run seed:superadmin
```

---

## 4. Build Frontend Bundle
```bash
cd frontend
cp .env.production.example .env.production
npm ci
npm run build
# Outputs optimized chunks to frontend/dist/
```

## 5. Deploy the API to Render with a Vercel Frontend
The root `render.yaml` configures the API service to use `backend` as its root directory, where its `package.json` lives. Create or update the Render service from this Blueprint, then provide the `sync: false` secrets in Render's environment settings. Do not commit production secrets.

After Render creates the API service, set Vercel's `VITE_API_URL` environment variable to `https://<your-render-service>.onrender.com/api/v1` and redeploy the frontend. The frontend and API are cross-site on their default hosting domains, so the Render config uses secure `SameSite=None` cookies. A custom frontend/API domain pair under the same site is preferable where available.

---

## 6. Run with PM2 + Nginx + HTTPS
```bash
sudo mkdir -p /var/log/coachingos
pm2 start deploy/ecosystem.config.cjs --env production
pm2 save
pm2 startup
```
Install `deploy/nginx/coachingos.conf` into `/etc/nginx/sites-available/coachingos`, verify `sudo nginx -t`, reload Nginx, and provision HTTPS via Certbot (`sudo certbot --nginx -d app.yourdomain.com`).

---

## 7. Automated MySQL Backups & Restore Verification

### Backup Credentials (`/root/.my.cnf`, chmod `600`)
```ini
[client]
user=coachingos_backup
password=REPLACE_WITH_BACKUP_USER_PASSWORD
```
Minimal privileges for backup user:
```sql
CREATE USER 'coachingos_backup'@'127.0.0.1' IDENTIFIED BY 'REPLACE_WITH_BACKUP_USER_PASSWORD';
GRANT SELECT, LOCK TABLES, SHOW VIEW, TRIGGER ON coachingos_db.* TO 'coachingos_backup'@'127.0.0.1';
FLUSH PRIVILEGES;
```

### Cron Schedule (Daily at 02:30 AM)
```cron
30 2 * * * /var/www/coachingos/deploy/scripts/backup-mysql.sh >> /var/log/coachingos/backup.log 2>&1
```

### Restore & Drill Procedure
Verify backups regularly in a staging database before trusting them in production:
```bash
# Test restore into staging verification database
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS coachingos_restore_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
gunzip -c /var/backups/coachingos/coachingos_db_YYYYMMDD_HHMMSS.sql.gz | mysql -u root -p coachingos_restore_test

# Production restore (stop API briefly first via: pm2 stop coachingos-api)
gunzip -c /var/backups/coachingos/coachingos_db_YYYYMMDD_HHMMSS.sql.gz | mysql -u root -p coachingos_db
```
