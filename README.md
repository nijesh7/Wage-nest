# WageNest

**Every Worker. Every Shift. Every Payment. One Place.**

WageNest is a modern household workforce and payroll management SaaS platform built with **Next.js (App Router)**, **React**, **TypeScript**, **Tailwind CSS**, **Recharts**, and **Supabase (PostgreSQL + Auth + Row Level Security)**.

It helps families manage domestic staff — caretakers, cooks, drivers, cleaners, housekeeping staff, and security guards — with independent shift attendance, advance tracking, automatic salary calculation, payment settlements, and printable/CSV reports.

---

## Key Features

- **Multi-Household Isolation (RLS):** Each household has completely isolated workers, shifts, attendance records, advances, salary records, and audit logs enforced by PostgreSQL Row Level Security.
- **Authentication:** Supabase Auth with signup, login, logout, forgot password, password reset, protected routes, and session persistence.
- **Worker & Shift Management:** Daily, hourly, and monthly wage structures; default shifts (`Morning`, `Afternoon`, `Evening`, `Night`, `Full Day`) plus custom shifts; multiple shifts per worker on the same date.
- **Mobile-First Daily Attendance:** One-tap `Present`, `Half-Day`, `Leave`, `Absent`, and `Unmarked/Pending` states (never auto-marked absent), monthly attendance calendar, and full correction audit logs.
- **Payroll Calculation Engine:**
  - Daily: `Present Days × Daily Wage + Half Days × (Daily Wage × Multiplier)`
  - Hourly: `Approved Hours × Hourly Wage`
  - Monthly: Configurable fixed, absent-deduction, or prorated modes
  - **Zero double-counting:** Unallocated advances are linked to the generated salary record so an advance is never deducted twice.
  - **Duplicate prevention & historical safety:** Unique `(worker_id, period_start, period_end)` constraint and immutable locked snapshots once paid or finalized.
- **Advances & Settlements:** Separate tracking for cash/UPI/bank advances and partial/full salary payments via atomic PostgreSQL RPC.
- **Reports & Exports:** Monthly salary, pending balance, worker attendance, advance, and payment reports in Indian Rupee (`₹`) formatting with Excel-ready UTF-8 CSV export and print layout.

---

## Project Structure

```text
src/
  app/
    (auth)/           # Login, Register, Forgot Password, Reset Password
    (dashboard)/      # Protected workspace: Overview, Workers, Attendance, Shifts, Payroll, Advances, Payments, Reports, Settings
    auth/callback/    # Supabase PKCE auth callback route
    onboarding/       # Household creation flow
    page.tsx          # Public landing page
  components/         # Reusable UI primitives and module client views
  lib/
    payroll-engine.ts # Deterministic salary & advance calculation engine
    validations.ts    # Zod schemas for all forms
    format.ts         # INR currency, dates, and CSV builders
    supabase/         # SSR & browser Supabase clients + auth middleware
supabase/
  migrations/
    0001_initial_schema.sql  # All 11 tables, constraints, indexes, triggers, and RPCs
    0002_rls_policies.sql    # Household-isolated Row Level Security policies
  seed.sql                   # Optional sample worker seed script
```

---

## Local Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your Supabase project credentials:

```bash
cp .env.example .env.local
```

Required variables:

- `NEXT_PUBLIC_SUPABASE_URL` — Your Supabase Project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Your Supabase `anon` public key
- `NEXT_PUBLIC_APP_URL` — `http://localhost:3000` (or your deployed Vercel URL)

> Never expose `SUPABASE_SERVICE_ROLE_KEY` to the frontend or prefix it with `NEXT_PUBLIC_`.

### 3. Run Database Migrations in Supabase

Open your Supabase Dashboard → **SQL Editor**, and run the migration files in order:

1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_rls_policies.sql`

*(Optional)* After signing up and creating your first household in the app, you may run `supabase/seed.sql` in the SQL Editor to insert sample workers.

### 4. Configure Supabase Auth Redirect URLs

In Supabase Dashboard → **Authentication → URL Configuration**, add:

- Site URL: `http://localhost:3000` (or your production domain)
- Redirect URLs: `http://localhost:3000/auth/callback` and `https://your-domain.vercel.app/auth/callback`

### 5. Run the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Verification Commands

```bash
# Run payroll engine unit tests
npm test

# TypeScript check
npm run typecheck

# Production build
npm run build
```

---

## Deploying to Vercel

1. Push this repository to GitHub.
2. Import the project in **Vercel**.
3. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_APP_URL` in Vercel Environment Variables.
4. Add your production `/auth/callback` URL to Supabase Auth Redirect URLs.
5. Deploy!
