# JIT Library Management System (JIT LMS)

A full-stack **PERN** (PostgreSQL 16, Express.js, React.js, Node.js) web application implementing the Jimma Institute of Technology Library Management System strictly according to the **SRS (SEng3051)** and **Software Architecture & Design Document (SEng3052/SEng3061)**.

## Architecture Overview (Strict 5-Layer Architecture)

1. **Presentation Layer (`frontend/`)** — React 18 + Vite role-based portals:
   - **Student / Academic Staff Portal:** Unified catalog search, real-time availability & book details, FIFO reservations, active loans & renewal requests.
   - **Librarian Portal:** Dashboard metrics, barcode-ready Borrow/Return circulation desk (`Standard` 2hr / `Stack` 15–30d), catalog management, member activation workflow, and operational/CSV reports.
   - **System Administrator Portal:** Staff/admin user management, policy configuration, logical backup snapshots, and monitoring/Observer notification logs.
2. **API Gateway / Controller Layer (`backend/src/routes`, `controllers`, `middleware`)** — RESTful JSON endpoints with JWT authentication and RBAC authorization.
3. **Business Logic / Service Layer (`backend/src/services`)** — Domain services applying explicit GoF design patterns:
   - **Singleton:** `AuthService`
   - **Strategy:** `LoanService` (`StandardLoanStrategy`, `StackLoanStrategy`)
   - **Observer:** `ReservationService` (Subject) → `NotificationService` (Observer, persisted to PostgreSQL `notifications`)
   - Plus `CatalogService`, `ReportService`, and `AdminService`
4. **Data Access / Repository Layer (`backend/src/repositories`)** — Parameterized SQL & multi-table ACID transactions (`UserRepository`, `BookRepository`, `LoanRepository`, `ReservationRepository`, `ReportRepository`, `NotificationRepository`).
5. **Data Layer (`backend/db/`)** — PostgreSQL 16 relational schema with ENUM types, ID regex & domain `CHECK` constraints, and all 5 Design Section 3.6 indexes.

## Environment Variables (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and configure:

```env
NODE_ENV=development
PORT=5000
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/jit_lms
JWT_SECRET=replace_with_a_strong_random_secret_key
JWT_EXPIRES_IN=8h
BCRYPT_SALT_ROUNDS=12

MAX_BORROWING_LIMIT=3
STANDARD_LOAN_HOURS=2
STACK_LOAN_DEFAULT_DAYS=15
STACK_LOAN_MIN_DAYS=15
STACK_LOAN_MAX_DAYS=30
RESERVATION_HOLD_HOURS=24
OVERDUE_GRACE_PERIOD_DAYS=7
```

## Database Setup

Ensure PostgreSQL 16 is running and database `jit_lms` exists, then execute:

```powershell
psql "postgresql://postgres:postgres@localhost:5432/jit_lms" -f backend/db/schema.sql
psql "postgresql://postgres:postgres@localhost:5432/jit_lms" -f backend/db/seed.sql
```

For an existing database created before Phase 4, apply the migration:

```powershell
psql "postgresql://postgres:postgres@localhost:5432/jit_lms" -f backend/db/migrations/001_add_expired_reservation_status.sql
```

## Seeded Demo Accounts (bcrypt cost factor 12)

| Role | Username | Password | Role ID / University ID | Status |
|------|----------|----------|-------------------------|--------|
| Admin | `admin` | `Admin@123!` | `ADM-001` | Full |
| Librarian | `librarian` | `Librarian@123!` | `LIB-0001` | Active |
| Student | `alazar.student` | `Student@123!` | `MEM00001` / `JU/0079/16` | Active |
| Student | `biruk.pending` | `Pending@123!` | `MEM00002` / `JU/0207/16` | PendingActivation |

## Running the Application

**Backend API (port 5000):**
```powershell
cd backend
npm install
npm run dev
```

**Frontend UI (port 5173, proxies `/api` to `http://localhost:5000`):**
```powershell
cd frontend
npm install
npm run dev
```

**Production Frontend Build:**
```powershell
cd frontend
npm run build
```

## Running Tests

Run the full Jest + Supertest suite (unit, integration, and Black-Box state-transition/ACID rollback tests):

```powershell
cd backend
npm test
```

## Main API Endpoint Groups

- `/api/health` — Service health probe
- `/api/auth` — `POST /register`, `POST /login`, `GET /me`
- `/api/members` — List, view, activate, reject, suspend, deactivate (`librarian`, `admin`)
- `/api/catalog` — Unified search, book details, create, update, status transitions
- `/api/loans` — Borrow, return, renew, my loans, active loans
- `/api/reservations` — Place FIFO reservation, my reservations, book queue, cancel
- `/api/reports` — Circulation stats, popular books, overdue items, user activity, CSV export (`librarian`, `admin`)
- `/api/admin` — Staff/admin user CRUD, system config, backup snapshots, monitoring & logs (`admin` only)
