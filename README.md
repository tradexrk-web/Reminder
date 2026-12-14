# Reminder CRM

A clean, production-ready business Reminder CRM for creating reminders, composing emails from reusable templates, sending immediately or scheduling for future dates/times, managing recurring schedules reliably, and tracking delivery status across teams.

---

## Architecture Overview

```
reminder-crm/
├── frontend/               # Next.js (App Router), TypeScript, Tailwind CSS, Zod
├── backend/                # Express.js REST API, TypeScript, Prisma ORM, Nodemailer
│   ├── prisma/             # PostgreSQL schema & seed script
│   ├── src/
│   │   ├── config/         # Environment validation & Prisma client
│   │   ├── middleware/     # JWT auth, RBAC, Zod validation, error handling
│   │   ├── routes/         # REST endpoints
│   │   ├── services/       # Email (SMTP), Recurrence Engine, Scheduler, Notifications, Audit
│   │   ├── server.ts       # Express API server
│   │   └── worker.ts       # Independent persistent background worker
│   └── tests/              # Vitest unit tests
└── README.md
```

### Key Design Decisions
- **Independent Frontend & Backend:** `frontend/` deploys to Vercel; `backend/` deploys to Render as two separate services (Web Service for the Express API + Background Worker for `worker.ts`).
- **Database-Backed Scheduling & Duplicate Prevention:** Every scheduled or recurring reminder creates `ReminderOccurrence` rows with a unique `idempotencyKey`. The background worker atomically claims due occurrences (`SCHEDULED -> PROCESSING`) before calling SMTP, records every attempt in `EmailDeliveryLog`, retries transient failures with exponential backoff, and generates the next occurrence on `RecurringSchedule`.
- **Encrypted SMTP Credentials:** SMTP passwords configured in Admin Settings are encrypted with AES-256-GCM before storage and are never returned to the frontend.

---

## Local Development Setup

### Prerequisites
- Node.js 20+
- PostgreSQL 15+ (local or managed)

### 1. Backend Setup

```bash
cd backend
cp .env.example .env
# Edit .env with your PostgreSQL DATABASE_URL, JWT_SECRET, ENCRYPTION_KEY, and optional SMTP fallback
npm install
npx prisma migrate dev --name init
npx prisma db seed
```

Start the API server and background worker in two terminals:

```bash
# Terminal 1: Express API
npm run dev

# Terminal 2: Background Worker
npm run worker:dev
```

Run backend tests:

```bash
npm test
```

### 2. Frontend Setup

```bash
cd frontend
cp .env.example .env.local
# Ensure NEXT_PUBLIC_API_URL=http://localhost:5000/api
npm install
npm run dev
```

Open `http://localhost:3000`.

### Default Seeded Accounts
> Change these passwords immediately in production via **Settings → Change Password**.

| Role    | Email                      | Password        |
|---------|----------------------------|-----------------|
| Admin   | `admin@remindercrm.local`  | `Admin@123456`  |
| Manager | `manager@remindercrm.local`| `Manager@123456`|
| User    | `user@remindercrm.local`   | `User@123456`   |

---

## REST API Endpoints

| Group               | Base Path                  | Description                                                      |
|---------------------|----------------------------|------------------------------------------------------------------|
| Health              | `GET /api/health`          | API & PostgreSQL connectivity check                              |
| Auth                | `/api/auth`                | `POST /login`, `GET /me`, `POST /change-password`                |
| Users               | `/api/users`               | List team members; Admin `POST /`, `PATCH /:id`                  |
| Reminders           | `/api/reminders`           | `GET /dashboard`, `GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `POST /:id/send-now`, `POST /:id/reschedule`, `POST /:id/duplicate`, `POST /:id/cancel`, `DELETE /:id`, `POST /occurrences/:occurrenceId/retry` |
| Recurring Schedules | `/api/recurring-schedules` | `GET /`, `GET /:id`, `PATCH /:id` (with edit scope), `POST /:id/pause`, `POST /:id/resume`, `POST /:id/cancel` |
| Email Templates     | `/api/templates`           | `GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `POST /:id/duplicate`, `DELETE /:id` |
| Categories          | `/api/categories`          | `GET /`; Admin `POST /`, `PATCH /:id`, `DELETE /:id`              |
| Notifications       | `/api/notifications`       | `GET /`, `PATCH /:id/read`, `POST /read-all`                     |
| Reports             | `/api/reports`             | `GET /` (summary, category-wise, user-wise with date presets)    |
| Settings            | `/api/settings`            | `PATCH /account`; Admin `GET /smtp`, `PUT /smtp`, `POST /smtp/test-connection`, `POST /smtp/send-test` |
| Email Logs          | `/api/email`               | `GET /logs`                                                      |

---

## Production Deployment

### 1. Managed PostgreSQL
Create a PostgreSQL database (Render PostgreSQL, Neon, or Supabase) and copy the connection string as `DATABASE_URL`.

### 2. Backend API (Render Web Service)
- **Root Directory:** `backend`
- **Build Command:** `npm install && npm run build && npx prisma migrate deploy`
- **Start Command:** `npm start`
- **Environment Variables:** `DATABASE_URL`, `JWT_SECRET`, `ENCRYPTION_KEY` (64-char hex), `FRONTEND_URL` (your Vercel URL), `NODE_ENV=production`

### 3. Background Worker (Render Background Worker)
- **Root Directory:** `backend`
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm run worker`
- **Environment Variables:** Same `DATABASE_URL`, `ENCRYPTION_KEY`, `JWT_SECRET`, `NODE_ENV=production`

### 4. Frontend (Vercel)
- **Root Directory:** `frontend`
- **Framework Preset:** Next.js
- **Environment Variables:** `NEXT_PUBLIC_API_URL=https://<your-render-api>.onrender.com/api`

### 5. Initial Admin & SMTP Setup
1. Run `npx prisma db seed` once against the production database (or via Render Shell) to create roles, default categories, and the initial Admin account.
2. Log in as Admin, change the default password, and configure SMTP in **Settings → Email & SMTP Settings** using **Test SMTP Connection** and **Send Test Email** before activating.
