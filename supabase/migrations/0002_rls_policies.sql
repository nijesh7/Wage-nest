-- WageNest Row Level Security (RLS) Policies
-- Migration: 0002_rls_policies.sql

-- ============================================================================
-- HOUSEHOLD MEMBERSHIP HELPER (avoids recursive policy lookups)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_household_member(p_household_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.household_members
    WHERE household_id = p_household_id
      AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_household_owner(p_household_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.household_members
    WHERE household_id = p_household_id
      AND user_id = auth.uid()
      AND role = 'owner'
  );
$$;

-- ============================================================================
-- ENABLE RLS ON ALL TABLES
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.households ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.household_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salary_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salary_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 1. PROFILES
-- ============================================================================
CREATE POLICY "profiles_select_own_or_coworker"
  ON public.profiles FOR SELECT
  USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.household_members hm_me
      JOIN public.household_members hm_other ON hm_me.household_id = hm_other.household_id
      WHERE hm_me.user_id = auth.uid()
        AND hm_other.user_id = profiles.id
    )
  );

CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  WITH CHECK (id = auth.uid());

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- ============================================================================
-- 2. HOUSEHOLDS
-- ============================================================================
CREATE POLICY "households_select_member"
  ON public.households FOR SELECT
  USING (public.is_household_member(id));

CREATE POLICY "households_insert_owner"
  ON public.households FOR INSERT
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "households_update_member"
  ON public.households FOR UPDATE
  USING (public.is_household_member(id))
  WITH CHECK (public.is_household_member(id));

CREATE POLICY "households_delete_owner"
  ON public.households FOR DELETE
  USING (public.is_household_owner(id));

-- ============================================================================
-- 3. HOUSEHOLD MEMBERS
-- ============================================================================
CREATE POLICY "household_members_select"
  ON public.household_members FOR SELECT
  USING (public.is_household_member(household_id));

CREATE POLICY "household_members_insert_owner"
  ON public.household_members FOR INSERT
  WITH CHECK (public.is_household_owner(household_id) OR user_id = auth.uid());

CREATE POLICY "household_members_delete_owner"
  ON public.household_members FOR DELETE
  USING (public.is_household_owner(household_id));

-- ============================================================================
-- 4. WORKERS
-- ============================================================================
CREATE POLICY "workers_select_member"
  ON public.workers FOR SELECT
  USING (public.is_household_member(household_id));

CREATE POLICY "workers_insert_member"
  ON public.workers FOR INSERT
  WITH CHECK (public.is_household_member(household_id));

CREATE POLICY "workers_update_member"
  ON public.workers FOR UPDATE
  USING (public.is_household_member(household_id))
  WITH CHECK (public.is_household_member(household_id));

CREATE POLICY "workers_delete_member"
  ON public.workers FOR DELETE
  USING (public.is_household_member(household_id));

-- ============================================================================
-- 5. SHIFTS
-- ============================================================================
CREATE POLICY "shifts_select_member"
  ON public.shifts FOR SELECT
  USING (public.is_household_member(household_id));

CREATE POLICY "shifts_insert_member"
  ON public.shifts FOR INSERT
  WITH CHECK (public.is_household_member(household_id));

CREATE POLICY "shifts_update_member"
  ON public.shifts FOR UPDATE
  USING (public.is_household_member(household_id))
  WITH CHECK (public.is_household_member(household_id));

CREATE POLICY "shifts_delete_member"
  ON public.shifts FOR DELETE
  USING (public.is_household_member(household_id));

-- ============================================================================
-- 6. WORKER SHIFTS
-- ============================================================================
CREATE POLICY "worker_shifts_select_member"
  ON public.worker_shifts FOR SELECT
  USING (public.is_household_member(household_id));

CREATE POLICY "worker_shifts_insert_member"
  ON public.worker_shifts FOR INSERT
  WITH CHECK (public.is_household_member(household_id));

CREATE POLICY "worker_shifts_update_member"
  ON public.worker_shifts FOR UPDATE
  USING (public.is_household_member(household_id))
  WITH CHECK (public.is_household_member(household_id));

CREATE POLICY "worker_shifts_delete_member"
  ON public.worker_shifts FOR DELETE
  USING (public.is_household_member(household_id));

-- ============================================================================
-- 7. ATTENDANCE
-- ============================================================================
CREATE POLICY "attendance_select_member"
  ON public.attendance FOR SELECT
  USING (public.is_household_member(household_id));

CREATE POLICY "attendance_insert_member"
  ON public.attendance FOR INSERT
  WITH CHECK (public.is_household_member(household_id));

CREATE POLICY "attendance_update_member"
  ON public.attendance FOR UPDATE
  USING (public.is_household_member(household_id))
  WITH CHECK (public.is_household_member(household_id));

CREATE POLICY "attendance_delete_member"
  ON public.attendance FOR DELETE
  USING (public.is_household_member(household_id));

-- ============================================================================
-- 8. SALARY RECORDS
-- ============================================================================
CREATE POLICY "salary_records_select_member"
  ON public.salary_records FOR SELECT
  USING (public.is_household_member(household_id));

CREATE POLICY "salary_records_insert_member"
  ON public.salary_records FOR INSERT
  WITH CHECK (public.is_household_member(household_id));

CREATE POLICY "salary_records_update_member"
  ON public.salary_records FOR UPDATE
  USING (public.is_household_member(household_id))
  WITH CHECK (public.is_household_member(household_id));

CREATE POLICY "salary_records_delete_member"
  ON public.salary_records FOR DELETE
  USING (public.is_household_member(household_id));

-- ============================================================================
-- 9. ADVANCES
-- ============================================================================
CREATE POLICY "advances_select_member"
  ON public.advances FOR SELECT
  USING (public.is_household_member(household_id));

CREATE POLICY "advances_insert_member"
  ON public.advances FOR INSERT
  WITH CHECK (public.is_household_member(household_id));

CREATE POLICY "advances_update_member"
  ON public.advances FOR UPDATE
  USING (public.is_household_member(household_id))
  WITH CHECK (public.is_household_member(household_id));

CREATE POLICY "advances_delete_member"
  ON public.advances FOR DELETE
  USING (public.is_household_member(household_id));

-- ============================================================================
-- 10. SALARY PAYMENTS
-- ============================================================================
CREATE POLICY "salary_payments_select_member"
  ON public.salary_payments FOR SELECT
  USING (public.is_household_member(household_id));

CREATE POLICY "salary_payments_insert_member"
  ON public.salary_payments FOR INSERT
  WITH CHECK (public.is_household_member(household_id));

CREATE POLICY "salary_payments_delete_member"
  ON public.salary_payments FOR DELETE
  USING (public.is_household_member(household_id));

-- ============================================================================
-- 11. AUDIT LOGS
-- ============================================================================
CREATE POLICY "audit_logs_select_member"
  ON public.audit_logs FOR SELECT
  USING (public.is_household_member(household_id));

CREATE POLICY "audit_logs_insert_member"
  ON public.audit_logs FOR INSERT
  WITH CHECK (public.is_household_member(household_id));
