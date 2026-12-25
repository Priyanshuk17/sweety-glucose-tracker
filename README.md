# Sweety — Blood Glucose Tracker

Sweety is a full-stack web application that helps a diabetes patient record up to **4 blood glucose readings per day** (`Morning (fasting)`, `After breakfast`, `After lunch`, `After dinner`) and review **Daily**, **Month-to-date**, and **Monthly** summary reports with interactive trend charts.

Built with **Node.js + Express**, **PostgreSQL**, **Redis + BullMQ**, and **React (Vite + Recharts)**.

---

## Screenshots

![Sweety Dashboard — Daily and Month-to-date Reports](docs/screenshots/dashboard-reports.png)

![Sweety Dashboard — Daily Readings, Quick Add Form, and Glucose Trend Chart](docs/screenshots/dashboard-chart.png)

![Sweety Doctor Portal — Assigned Patient Overview](docs/screenshots/doctor-portal.png)

---

## Features

### Required
- **Authentication:** Sign up with name, email, and password; log in with JWT session persistence. Passwords are hashed with `bcrypt` (never stored in plain text), and every patient query is scoped strictly to the logged-in user (`user_id`).
- **Readings CRUD:** Add, view, edit, and delete readings with date, time slot, and glucose value (`mg/dl`).
- **Validation (both client & server):**
  | Rule | Error message |
  | --- | --- |
  | Value is required | `"Please enter a glucose value."` |
  | Value must be a whole number between 40 and 600 | `"Value must be between 40 and 600 mg/dl."` |
  | Only one reading per slot per day | `"You already have an After lunch reading for this date."` *(uses slot name)* |
  | Maximum 4 readings per day | `"You can add only 4 readings per day."` |
  | Date cannot be in the future | `"Date cannot be in the future."` |
- **Reports (`GET /api/reports?date=YYYY-MM-DD`):** Displays highest, lowest, average (rounded to 1 decimal), and reading count with friendly empty states:
  - **Daily:** Selected date (plus a slot-ordered list of readings with quick edit/delete).
  - **Month-to-date:** 1st of the selected date's month through the selected date.
  - **Monthly:** The entire previous calendar month (handles January → December rollover and leap years).

### All 7 Bonus Tasks Completed
- **Pagination & filtering** on `GET /api/readings?page=1&limit=20` (with optional `from`, `to`, `slot`, and `date` filters, capped at `limit=100`).
- **Interactive Charts** with **Recharts**: line chart toggling between **Month-to-date** and **Previous month**, tooltip details per slot, and dashed `70–140 mg/dl` reference lines.
- **Docker Compose** (`docker-compose.yml`): runs PostgreSQL 16, Redis 7, the Express API (auto-migrates on start), a dedicated BullMQ worker container, and a multi-stage React + nginx frontend.
- **Frontend tests** with **Vitest + React Testing Library** covering `ReadingForm` validation, submission, edit/cancel flow, and server conflict error display.
- **Redis caching** (`ioredis`): caches `GET /api/reports` (and doctor patient reports) per user/date with `X-Cache: HIT|MISS|BYPASS` headers, cleared automatically via non-blocking `SCAN` whenever a reading is added, edited, or deleted. Gracefully falls back to PostgreSQL if `REDIS_URL` is unset or Redis is unavailable.
- **BullMQ background job**: daily scheduled reminder worker (`server/src/worker.js`, cron `0 20 * * *` via `REMINDER_CRON`) that logs idempotent reminders in `reminder_logs` for patients with fewer than 4 readings that day. Also triggerable on demand via `POST /api/reminders/run`.
- **Doctor role**: accounts can sign up as `patient` or `doctor`. Doctors land in the **Doctor Portal** (`/doctor`), view only patients assigned to them, link new existing patients by email, and inspect Daily/Month-to-date/Monthly reports and trend charts (read-only).

---

## Demo Accounts

After running the seed script (`seed.js`), you can log in with either seeded account:

| Role | Email | Password |
| --- | --- | --- |
| **Patient** (`Priya Sharma`) | `demo@sweety.app` | `Sweety123!` |
| **Doctor** (`Dr. Mehta`, assigned to Priya) | `doctor@sweety.app` | `Doctor123!` |

The seed script is **idempotent** (`ON CONFLICT DO NOTHING`) and creates realistic readings across the entire previous month and the current month up to today (leaving today with 3 of 4 slots so you can immediately try adding the 4th reading, testing duplicate-slot validation, or triggering a daily reminder job).

---

## Tech Stack & Project Structure

```text
sweety/
├── docker-compose.yml          # PostgreSQL 16 + Redis 7 + API + BullMQ Worker + React/nginx
├── .env.example                # Complete environment variable template
├── package.json                # Convenience scripts
├── server/
│   ├── Dockerfile
│   ├── .env.example
│   ├── src/
│   │   ├── app.js              # Express app factory (injectable db, cache, queue for tests)
│   │   ├── server.js           # HTTP entry point
│   │   ├── worker.js           # BullMQ daily reminder worker entry point
│   │   ├── cache/              # ioredis client + reportCache helper (SCAN invalidation)
│   │   ├── jobs/               # reminderService + BullMQ queue/worker setup
│   │   ├── constants/slots.js  # Shared slot definitions & error messages
│   │   ├── db/                 # pool.js, schema.sql, migrate.js, seed.js
│   │   ├── middleware/auth.js  # JWT Bearer auth + requireRole middleware
│   │   ├── validators/         # Reading input validator
│   │   ├── controllers/        # auth, readings, reports, reminders, doctor
│   │   ├── routes/             # Express routers
│   │   └── utils/              # dates, jwt, reportStats, asyncHandler
│   └── tests/                  # 6 Vitest + Supertest suites (23 tests)
└── client/
    ├── Dockerfile
    ├── nginx.conf              # SPA fallback + /api proxy to server:5000
    ├── .env.example
    └── src/
        ├── api/client.js       # Fetch wrapper + auth/readings/reports/doctor/reminders APIs
        ├── context/AuthContext.jsx
        ├── constants/slots.js
        ├── components/         # Layout, ProtectedRoute, ReadingForm, ReportCard, GlucoseChart
        ├── pages/              # LoginPage, RegisterPage, DashboardPage, ReadingsPage, DoctorDashboardPage
        ├── styles/index.css
        └── test/setup.js
```

---

## Option 1: Run Everything with Docker Compose (Recommended)

Make sure Docker Desktop is running, then from the repo root:

```bash
docker compose up -d --build
```

Seed the demo patient, demo doctor assignment, and sample readings:

```bash
docker compose exec server node src/db/seed.js
```

Open the app:
- **Frontend:** http://localhost:5173
- **API health check:** http://localhost:5000/api/health *(if port `5000` is busy locally, run with `PORT=5001 docker compose up -d --build`)*
- **PostgreSQL:** `localhost:5432`
- **Redis:** `localhost:6379`

Check BullMQ worker logs:

```bash
docker compose logs -f worker
```

To stop:

```bash
docker compose down
```

---

## Option 2: Run Locally (Without Docker for App)

### 1. Install dependencies

```bash
npm run install:all
```

### 2. Configure environment variables

Copy the example files (never commit real `.env` files):

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Set `DATABASE_URL`, `REDIS_URL` (optional — caching degrades gracefully without it), and a strong `JWT_SECRET` in `server/.env`. To run only PostgreSQL and Redis in Docker:

```bash
docker compose up -d db redis
```

### 3. Migrate & seed the database

```bash
npm run db:migrate
npm run db:seed
```

### 4. Start server, worker (optional), and client

```bash
npm run dev:server
```

```bash
npm run dev:worker
```

```bash
npm run dev:client
```

Visit http://localhost:5173. Vite proxies `/api` requests to `http://localhost:5000`.

---

## Running Tests

Run backend tests (Vitest + Supertest — auth, readings CRUD/validation/pagination, reports, Redis cache & invalidation, BullMQ reminders, Doctor role):

```bash
npm run test:server
```

Run frontend component tests (Vitest + React Testing Library — `ReadingForm` validation, edit/cancel, API error rendering):

```bash
npm run test:client
```

Run both suites:

```bash
npm test
```

---

## API Overview

| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Service health check |
| `POST` | `/api/auth/register` | Public | Register a `patient` (default) or `doctor` |
| `POST` | `/api/auth/login` | Public | Log in and receive a JWT (includes `role`) |
| `GET` | `/api/auth/me` | Auth | Return the authenticated user |
| `GET` | `/api/readings` | Auth | Paginated readings (`?page=1&limit=20&from=&to=&slot=&date=`) |
| `GET` | `/api/readings/:id` | Auth | Get one reading owned by the user |
| `POST` | `/api/readings` | Auth | Create a reading (invalidates user's Redis report cache) |
| `PUT` | `/api/readings/:id` | Auth | Update a reading (invalidates user's Redis report cache) |
| `DELETE` | `/api/readings/:id` | Auth | Delete a reading (invalidates user's Redis report cache) |
| `GET` | `/api/reports?date=YYYY-MM-DD` | Auth | Daily, MTD, and Monthly reports (`X-Cache: HIT\|MISS\|BYPASS`) |
| `GET` | `/api/reminders` | Auth | Logged-in user's daily reminder logs |
| `POST` | `/api/reminders/run` | Auth | Queue a BullMQ daily reminder job (or run inline if no Redis) |
| `GET` | `/api/doctor/patients` | Doctor | List patients assigned to the authenticated doctor |
| `POST` | `/api/doctor/patients` | Doctor | Assign an existing patient account by `{ email }` |
| `GET` | `/api/doctor/patients/:patientId/reports?date=YYYY-MM-DD` | Doctor | Read-only reports for an assigned patient (cached via Redis) |

Allowed `slot` keys: `morning_fasting`, `after_breakfast`, `after_lunch`, `after_dinner`.

---

## Notes

### Assumptions
- **Calendar dates & timezones:** Readings are stored as PostgreSQL `DATE` values and returned via `TO_CHAR(reading_date, 'YYYY-MM-DD')` so dates never shift between UTC and local timezones (e.g., IST `+05:30`). The future-date check compares `YYYY-MM-DD` against the server's local calendar date (and client's local date in the browser).
- **Daily validation order:** When creating a reading on a date that already has 4 readings, the API returns `"You can add only 4 readings per day."` first; when a date has 1–3 readings and the slot is already taken, it returns `"You already have <a/an> <Slot label> reading for this date."`. A PostgreSQL `UNIQUE (user_id, reading_date, slot)` constraint backs this up against concurrent requests.
- **Redis cache invalidation:** Updating or deleting a reading can affect Daily, Month-to-date, and next-month Monthly reports, so invalidation clears `reports:<userId>:*` using non-blocking Redis `SCAN`. Doctor report reads share the same patient cache entry safely because authorization (`doctor_patients`) is checked before reading the cache.
- **Reminder job scoping:** BullMQ reminders check only `role = 'patient'` accounts and write idempotent rows into `reminder_logs` (`UNIQUE (user_id, reminder_date)`), so running the job multiple times for the same date never creates duplicate reminders.
- **Reference range indicators:** Badges (`Low < 70`, `In range 70–140`, `Elevated 141–180`, `High > 180`) and dashed chart lines at `70` and `140 mg/dl` are visual aids only and are not medical advice.
- **Authentication storage:** JWTs are stored in `localStorage` for simplicity in this demo app.
- **Backend test isolation:** Backend tests inject in-memory fakes into `createApp({ db, reportCache, enqueueReminderJob })` so `npm run test:server` runs fast without requiring Postgres or Redis, while full PostgreSQL 16 + Redis 7 + BullMQ worker behavior is verified end-to-end via Docker Compose.

### What I'd Improve with More Time
- Move JWT auth to `HttpOnly`, `Secure`, `SameSite=Lax` cookies with CSRF protection and refresh tokens.
- Restrict `POST /api/reminders/run` to an internal admin/scheduler token (and let patients view their reminder logs in a dedicated UI panel).
- Replace direct doctor-by-email patient assignment with an invitation/consent workflow where patients approve their doctor before sharing reports.
- Add request rate limiting (e.g., `express-rate-limit`) on `/api/auth/login` and `/api/auth/register`.
- Add PostgreSQL + Redis service containers in a GitHub Actions CI workflow.
- Add CSV/PDF export for monthly reports, user-configurable timezones/target ranges, and code-split Recharts (`React.lazy`).
