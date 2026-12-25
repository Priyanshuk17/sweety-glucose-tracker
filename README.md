# Sweety — Blood Glucose Tracker

Sweety is a full-stack web application that helps a diabetes patient record up to **4 blood glucose readings per day** (`Morning (fasting)`, `After breakfast`, `After lunch`, `After dinner`) and review **Daily**, **Month-to-date**, and **Monthly** summary reports with interactive trend charts.

Built with **Node.js + Express**, **PostgreSQL**, and **React (Vite + Recharts)**.

---

## Screenshots

![Sweety Dashboard — Daily and Month-to-date Reports](docs/screenshots/dashboard-reports.png)

![Sweety Dashboard — Daily Readings, Quick Add Form, and Glucose Trend Chart](docs/screenshots/dashboard-chart.png)

---

## Features

### Required
- **Authentication:** Sign up with name, email, and password; log in with JWT session persistence. Passwords are hashed with `bcrypt` (never stored in plain text), and every query is scoped strictly to the logged-in user (`user_id`).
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

### Bonus Tasks Completed
- **Pagination & filtering** on `GET /api/readings?page=1&limit=20` (with optional `from`, `to`, `slot`, and `date` filters, capped at `limit=100`).
- **Interactive Charts** with **Recharts**: line chart toggling between **Month-to-date** and **Previous month**, tooltip details per slot, and dashed `70–140 mg/dl` reference lines.
- **Docker Compose** (`docker-compose.yml`): runs PostgreSQL 16 (healthcheck + named volume), the Express API (auto-migrates on start), and a multi-stage React + nginx frontend.
- **Frontend tests** with **Vitest + React Testing Library** covering `ReadingForm` validation, submission, edit/cancel flow, and server conflict error display.

---

## Demo Account

After running the seed script (`seed.js`), log in with:
- **Email:** `demo@sweety.app`
- **Password:** `Sweety123!`

The seed script is **idempotent** (`ON CONFLICT DO NOTHING`) and creates realistic readings across the entire previous month and the current month up to today (leaving today with 3 of 4 slots so you can immediately try adding the 4th reading or testing duplicate-slot validation).

---

## Tech Stack & Project Structure

```text
sweety/
├── docker-compose.yml          # PostgreSQL 16 + Express API + React/nginx
├── .env.example                # Complete environment variable template
├── package.json                # Convenience scripts
├── server/
│   ├── Dockerfile
│   ├── .env.example
│   ├── src/
│   │   ├── app.js              # Express app factory (injectable db for tests)
│   │   ├── server.js           # HTTP entry point
│   │   ├── constants/slots.js  # Shared slot definitions & error messages
│   │   ├── db/
│   │   │   ├── pool.js         # pg Pool
│   │   │   ├── schema.sql      # users & readings tables + constraints
│   │   │   ├── migrate.js      # Schema runner
│   │   │   └── seed.js         # Idempotent demo seed script
│   │   ├── middleware/auth.js  # JWT Bearer middleware
│   │   ├── validators/         # Input validation
│   │   ├── controllers/        # auth, readings, reports handlers
│   │   ├── routes/             # Express routers
│   │   └── utils/              # dates, jwt, reportStats, asyncHandler
│   └── tests/                  # Vitest + Supertest integration & unit tests
└── client/
    ├── Dockerfile
    ├── nginx.conf              # SPA fallback + /api proxy to server:5000
    ├── .env.example
    └── src/
        ├── api/client.js       # Fetch wrapper + ApiError
        ├── context/AuthContext.jsx
        ├── constants/slots.js
        ├── components/         # Layout, ProtectedRoute, ReadingForm, ReportCard, GlucoseChart
        ├── pages/              # LoginPage, RegisterPage, DashboardPage, ReadingsPage
        ├── styles/index.css
        └── test/setup.js
```

---

## Option 1: Run Everything with Docker Compose (Recommended)

Make sure Docker Desktop is running, then from the repo root:

```bash
docker compose up -d --build
```

Seed the demo user and sample readings:

```bash
docker compose exec server node src/db/seed.js
```

Open the app:
- **Frontend:** http://localhost:5173
- **API health check:** http://localhost:5000/api/health *(if port `5000` is busy locally, run with `PORT=5001 docker compose up -d --build`)*
- **PostgreSQL:** `localhost:5432` (default DB/user/password from `.env.example`)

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

Set `DATABASE_URL` and a strong `JWT_SECRET` in `server/.env`. If you only want PostgreSQL in Docker:

```bash
docker compose up -d db
```

### 3. Migrate & seed the database

```bash
npm run db:migrate
npm run db:seed
```

### 4. Start server and client (in two terminals)

```bash
npm run dev:server
```

```bash
npm run dev:client
```

Visit http://localhost:5173. Vite proxies `/api` requests to `http://localhost:5000`.

---

## Running Tests

Run backend API tests (Vitest + Supertest — auth, readings validation/CRUD/pagination, reports & date edge cases):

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

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | No | Service health check |
| `POST` | `/api/auth/register` | No | Register a new user (`name`, `email`, `password`) |
| `POST` | `/api/auth/login` | No | Log in and receive a JWT |
| `GET` | `/api/auth/me` | Yes | Return the authenticated user |
| `GET` | `/api/readings` | Yes | Paginated readings (`?page=1&limit=20&from=&to=&slot=&date=`) |
| `GET` | `/api/readings/:id` | Yes | Get one reading owned by the user |
| `POST` | `/api/readings` | Yes | Create a reading (`date`, `slot`, `value`) |
| `PUT` | `/api/readings/:id` | Yes | Update a reading owned by the user |
| `DELETE` | `/api/readings/:id` | Yes | Delete a reading owned by the user |
| `GET` | `/api/reports?date=YYYY-MM-DD` | Yes | Daily, Month-to-date, and previous-month reports |

Allowed `slot` keys: `morning_fasting`, `after_breakfast`, `after_lunch`, `after_dinner`.

---

## Notes

### Assumptions
- **Calendar dates & timezones:** Readings are stored as PostgreSQL `DATE` values and returned via `TO_CHAR(reading_date, 'YYYY-MM-DD')` so dates never shift between UTC and local timezones (e.g., IST `+05:30`). The future-date check compares `YYYY-MM-DD` against the server's local calendar date (and client's local date in the browser).
- **Daily validation order:** When creating a reading on a date that already has 4 readings, the API returns `"You can add only 4 readings per day."` first; when a date has 1–3 readings and the slot is already taken, it returns `"You already have <a/an> <Slot label> reading for this date."`. A PostgreSQL `UNIQUE (user_id, reading_date, slot)` constraint backs this up against concurrent requests.
- **Reference range indicators:** Badges (`Low < 70`, `In range 70–140`, `Elevated 141–180`, `High > 180`) and dashed chart lines at `70` and `140 mg/dl` are visual aids only and are not medical advice.
- **Authentication storage:** JWTs are stored in `localStorage` for simplicity in this demo app.
- **Backend test isolation:** Backend API tests inject an in-memory fake `db` into `createApp({ db })` so `npm run test:server` passes cleanly without requiring a running PostgreSQL instance, while live PostgreSQL behavior (schema, constraints, `seed.js`, migrations, pagination, reports, and `409` conflicts) is verified via Docker Compose.

### What I'd Improve with More Time
- Move JWT auth to `HttpOnly`, `Secure`, `SameSite=Lax` cookies with CSRF protection and refresh tokens.
- Add request rate limiting (e.g., `express-rate-limit`) on `/api/auth/login` and `/api/auth/register`.
- Add PostgreSQL-backed integration tests in CI using a `postgres` service container in GitHub Actions.
- Implement the remaining bonus features: Redis caching for `/api/reports` (invalidated on reading writes), BullMQ daily reminder jobs for users with fewer than 4 readings, and a Doctor role for viewing assigned patients' reports.
- Add CSV/PDF export for monthly reports to share directly with a physician, and support user-configurable timezone and target glucose ranges.
- Code-split the Recharts bundle (`React.lazy`) to shrink the initial frontend chunk size.
