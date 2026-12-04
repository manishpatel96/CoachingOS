# CoachingOS — Coaching Institute Management & Parent Communication SaaS

Multi-tenant SaaS ERP + Parent Automation platform built with **Node.js, Express.js, React.js, Tailwind CSS, and MySQL**.

## Quick Start

### 1. Database Setup
Configured in `backend/.env`:
`DATABASE_URL="mysql://root:Mkp%4012345@localhost:3306/coachingos_db"`

```bash
cd backend
npm install
npm run db:migrate
npm run seed:demo
```

### 2. Run Backend API
```bash
cd backend
npm run dev
# Runs on http://localhost:5000
```

### 3. Run Frontend Web App
```bash
cd frontend
npm install
npm run dev
# Runs on http://localhost:5173
```

### 4. Demo Accounts (1-click cards on Login page)
- **Super Admin**: `admin@coachingos.com` / `Admin@CoachingOS123!`
- **Institute Owner**: `owner@yuvaacademy.in` / `Demo@12345`
- **Branch Admin**: `branch@yuvaacademy.in` / `Demo@12345`
- **Receptionist**: `reception@yuvaacademy.in` / `Demo@12345`
- **Teacher**: `ria.sharma@yuvaacademy.in` / `Demo@12345`
- **Accountant**: `accounts@yuvaacademy.in` / `Demo@12345`
- **Parent Portal**: `parent@yuvaacademy.in` / `Demo@12345`
- **Student Portal**: `student@yuvaacademy.in` / `Demo@12345`
- **Public Online Admission Form**: `http://localhost:5173/apply/yuva-career-academy`
