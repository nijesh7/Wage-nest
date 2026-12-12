-- WageNest Initial PostgreSQL Schema
-- Migration: 0001_initial_schema.sql

-- Enable pgcrypto for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- HELPER TRIGGER FUNCTIONS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. PROFILES
-- ============================================================================
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- 2. HOUSEHOLDS
-- ============================================================================
CREATE TABLE public.households (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_name text NOT NULL CHECK (char_length(trim(household_name)) >= 2),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  currency text NOT NULL DEFAULT 'INR',
  half_day_multiplier numeric(4, 2) NOT NULL DEFAULT 0.50 CHECK (half_day_multiplier >= 0 AND half_day_multiplier <= 1),
  monthly_working_days integer NOT NULL DEFAULT 30 CHECK (monthly_working_days >= 1 AND monthly_working_days <= 31),
  monthly_proration_mode text NOT NULL DEFAULT 'deduct_absent' CHECK (monthly_proration_mode IN ('fixed', 'deduct_absent', 'prorate_present')),
  payroll_cycle_start_day integer NOT NULL DEFAULT 1 CHECK (payroll_cycle_start_day >= 1 AND payroll_cycle_start_day <= 28),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_households_updated_at
  BEFORE UPDATE ON public.households
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 3. HOUSEHOLD MEMBERS
-- ============================================================================
CREATE TABLE public.household_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('owner', 'admin', 'member')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (household_id, user_id)
);

CREATE INDEX idx_household_members_user_id ON public.household_members(user_id);
CREATE INDEX idx_household_members_household_id ON public.household_members(household_id);

-- ============================================================================
-- 4. WORKERS
-- ============================================================================
CREATE TABLE public.workers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 1),
  phone text NOT NULL DEFAULT '',
  category text NOT NULL CHECK (category IN ('caretaker', 'cook', 'driver', 'cleaner', 'housekeeping', 'security', 'other')),
  address text DEFAULT '',
  employment_type text NOT NULL CHECK (employment_type IN ('daily', 'hourly', 'monthly')),
  daily_wage numeric(12, 2) NOT NULL DEFAULT 0 CHECK (daily_wage >= 0),
  hourly_wage numeric(12, 2) NOT NULL DEFAULT 0 CHECK (hourly_wage >= 0),
  monthly_wage numeric(12, 2) NOT NULL DEFAULT 0 CHECK (monthly_wage >= 0),
  joining_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_workers_household_id ON public.workers(household_id);
CREATE INDEX idx_workers_household_status ON public.workers(household_id, status);

CREATE TRIGGER trg_workers_updated_at
  BEFORE UPDATE ON public.workers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 5. SHIFTS
-- ============================================================================
CREATE TABLE public.shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  shift_name text NOT NULL CHECK (char_length(trim(shift_name)) >= 1),
  start_time time NOT NULL DEFAULT '08:00:00',
  end_time time NOT NULL DEFAULT '12:00:00',
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (household_id, shift_name)
);

CREATE INDEX idx_shifts_household_id ON public.shifts(household_id);

-- ============================================================================
-- 6. WORKER SHIFTS
-- ============================================================================
CREATE TABLE public.worker_shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
  shift_id uuid NOT NULL REFERENCES public.shifts(id) ON DELETE CASCADE,
  effective_from date NOT NULL DEFAULT CURRENT_DATE,
  effective_until date,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CHECK (effective_until IS NULL OR effective_until >= effective_from)
);

CREATE INDEX idx_worker_shifts_worker_id ON public.worker_shifts(worker_id);
CREATE INDEX idx_worker_shifts_shift_id ON public.worker_shifts(shift_id);
CREATE INDEX idx_worker_shifts_household_id ON public.worker_shifts(household_id);

-- ============================================================================
-- 7. ATTENDANCE
-- ============================================================================
CREATE TABLE public.attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
  shift_id uuid NOT NULL REFERENCES public.shifts(id) ON DELETE CASCADE,
  attendance_date date NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'present', 'absent', 'half_day', 'leave')),
  hours_worked numeric(5, 2) NOT NULL DEFAULT 0 CHECK (hours_worked >= 0 AND hours_worked <= 24),
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (worker_id, shift_id, attendance_date)
);

CREATE INDEX idx_attendance_household_date ON public.attendance(household_id, attendance_date);
CREATE INDEX idx_attendance_worker_date ON public.attendance(worker_id, attendance_date);

CREATE TRIGGER trg_attendance_updated_at
  BEFORE UPDATE ON public.attendance
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 8. SALARY RECORDS
-- ============================================================================
CREATE TABLE public.salary_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
  period_start date NOT NULL,
  period_end date NOT NULL,
  employment_type_snapshot text NOT NULL CHECK (employment_type_snapshot IN ('daily', 'hourly', 'monthly')),
  wage_rate_snapshot numeric(12, 2) NOT NULL DEFAULT 0 CHECK (wage_rate_snapshot >= 0),
  total_present_days integer NOT NULL DEFAULT 0 CHECK (total_present_days >= 0),
  total_half_days integer NOT NULL DEFAULT 0 CHECK (total_half_days >= 0),
  total_leave_days integer NOT NULL DEFAULT 0 CHECK (total_leave_days >= 0),
  total_absent_days integer NOT NULL DEFAULT 0 CHECK (total_absent_days >= 0),
  total_hours_worked numeric(8, 2) NOT NULL DEFAULT 0 CHECK (total_hours_worked >= 0),
  earned_salary numeric(12, 2) NOT NULL DEFAULT 0 CHECK (earned_salary >= 0),
  total_advances numeric(12, 2) NOT NULL DEFAULT 0 CHECK (total_advances >= 0),
  deductions numeric(12, 2) NOT NULL DEFAULT 0 CHECK (deductions >= 0),
  additional_payments numeric(12, 2) NOT NULL DEFAULT 0 CHECK (additional_payments >= 0),
  total_payable numeric(12, 2) NOT NULL DEFAULT 0 CHECK (total_payable >= 0),
  amount_paid numeric(12, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  remaining_balance numeric(12, 2) NOT NULL DEFAULT 0 CHECK (remaining_balance >= 0),
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'partially_paid', 'fully_paid')),
  notes text DEFAULT '',
  is_locked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CHECK (period_end >= period_start),
  UNIQUE (worker_id, period_start, period_end)
);

CREATE INDEX idx_salary_records_household_period ON public.salary_records(household_id, period_start, period_end);
CREATE INDEX idx_salary_records_worker_id ON public.salary_records(worker_id);

CREATE TRIGGER trg_salary_records_updated_at
  BEFORE UPDATE ON public.salary_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 9. ADVANCES
-- ============================================================================
CREATE TABLE public.advances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
  salary_record_id uuid REFERENCES public.salary_records(id) ON DELETE SET NULL,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_method text NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'upi', 'bank_transfer', 'other')),
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_advances_household_date ON public.advances(household_id, payment_date);
CREATE INDEX idx_advances_worker_id ON public.advances(worker_id);
CREATE INDEX idx_advances_salary_record_id ON public.advances(salary_record_id);

-- ============================================================================
-- 10. SALARY PAYMENTS
-- ============================================================================
CREATE TABLE public.salary_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
  salary_record_id uuid NOT NULL REFERENCES public.salary_records(id) ON DELETE CASCADE,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_method text NOT NULL DEFAULT 'upi' CHECK (payment_method IN ('cash', 'upi', 'bank_transfer', 'other')),
  reference text DEFAULT '',
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_salary_payments_household_date ON public.salary_payments(household_id, payment_date);
CREATE INDEX idx_salary_payments_salary_record_id ON public.salary_payments(salary_record_id);
CREATE INDEX idx_salary_payments_worker_id ON public.salary_payments(worker_id);

-- ============================================================================
-- 11. AUDIT LOGS
-- ============================================================================
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_audit_logs_household_created ON public.audit_logs(household_id, created_at DESC);
CREATE INDEX idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);

-- ============================================================================
-- AUTH PROFILE SYNC TRIGGER
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email, ''), '@', 1)),
    COALESCE(NEW.email, '')
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      full_name = CASE
        WHEN public.profiles.full_name = '' THEN EXCLUDED.full_name
        ELSE public.profiles.full_name
      END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- ATOMIC HOUSEHOLD PROVISIONING RPC
-- ============================================================================
CREATE OR REPLACE FUNCTION public.create_household_with_defaults(
  p_household_name text,
  p_currency text DEFAULT 'INR'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_household_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO public.profiles (id, full_name, email)
  SELECT u.id,
         COALESCE(u.raw_user_meta_data->>'full_name', split_part(COALESCE(u.email, ''), '@', 1)),
         COALESCE(u.email, '')
  FROM auth.users u
  WHERE u.id = v_user_id
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.households (household_name, owner_id, currency)
  VALUES (trim(p_household_name), v_user_id, COALESCE(NULLIF(trim(p_currency), ''), 'INR'))
  RETURNING id INTO v_household_id;

  INSERT INTO public.household_members (household_id, user_id, role)
  VALUES (v_household_id, v_user_id, 'owner');

  INSERT INTO public.shifts (household_id, shift_name, start_time, end_time, is_default)
  VALUES
    (v_household_id, 'Morning', '07:00:00', '12:00:00', true),
    (v_household_id, 'Afternoon', '12:00:00', '16:00:00', true),
    (v_household_id, 'Evening', '16:00:00', '20:00:00', true),
    (v_household_id, 'Night', '20:00:00', '07:00:00', true),
    (v_household_id, 'Full Day', '08:00:00', '20:00:00', true);

  RETURN v_household_id;
END;
$$;

-- ============================================================================
-- ATOMIC SALARY PAYMENT RECORDING RPC
-- ============================================================================
CREATE OR REPLACE FUNCTION public.record_salary_payment(
  p_salary_record_id uuid,
  p_amount numeric,
  p_payment_date date,
  p_payment_method text,
  p_reference text DEFAULT '',
  p_notes text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_record public.salary_records%ROWTYPE;
  v_payment_id uuid;
  v_new_amount_paid numeric(12, 2);
  v_new_remaining numeric(12, 2);
  v_new_status text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero';
  END IF;

  SELECT * INTO v_record
  FROM public.salary_records
  WHERE id = p_salary_record_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Salary record not found';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.household_members
    WHERE household_id = v_record.household_id AND user_id = v_user_id
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  IF p_amount > v_record.remaining_balance THEN
    RAISE EXCEPTION 'Payment amount (%) exceeds remaining balance (%)', p_amount, v_record.remaining_balance;
  END IF;

  INSERT INTO public.salary_payments (
    household_id,
    worker_id,
    salary_record_id,
    amount,
    payment_date,
    payment_method,
    reference,
    notes
  )
  VALUES (
    v_record.household_id,
    v_record.worker_id,
    v_record.id,
    p_amount,
    p_payment_date,
    p_payment_method,
    COALESCE(p_reference, ''),
    COALESCE(p_notes, '')
  )
  RETURNING id INTO v_payment_id;

  v_new_amount_paid := ROUND(v_record.amount_paid + p_amount, 2);
  v_new_remaining := GREATEST(0, ROUND(v_record.total_payable - v_new_amount_paid, 2));

  IF v_new_remaining = 0 THEN
    v_new_status := 'fully_paid';
  ELSIF v_new_amount_paid > 0 THEN
    v_new_status := 'partially_paid';
  ELSE
    v_new_status := 'pending';
  END IF;

  UPDATE public.salary_records
  SET amount_paid = v_new_amount_paid,
      remaining_balance = v_new_remaining,
      payment_status = v_new_status,
      is_locked = true
  WHERE id = v_record.id;

  INSERT INTO public.audit_logs (
    household_id,
    user_id,
    action,
    entity_type,
    entity_id,
    old_values,
    new_values
  )
  VALUES (
    v_record.household_id,
    v_user_id,
    'record_payment',
    'salary_record',
    v_record.id,
    jsonb_build_object('amount_paid', v_record.amount_paid, 'remaining_balance', v_record.remaining_balance, 'payment_status', v_record.payment_status),
    jsonb_build_object('payment_id', v_payment_id, 'payment_amount', p_amount, 'amount_paid', v_new_amount_paid, 'remaining_balance', v_new_remaining, 'payment_status', v_new_status)
  );

  RETURN v_payment_id;
END;
$$;
