-- Optional Development Seed Script for WageNest
-- Run this ONLY after creating an authenticated user and household in Supabase.
-- Replace :household_id with your actual household UUID if running manually in SQL Editor.

DO $$
DECLARE
  v_household_id uuid;
  v_morning_shift uuid;
  v_evening_shift uuid;
  v_full_day_shift uuid;
  v_ravi_id uuid;
  v_kumar_id uuid;
  v_priya_id uuid;
BEGIN
  SELECT id INTO v_household_id FROM public.households LIMIT 1;
  IF v_household_id IS NULL THEN
    RAISE NOTICE 'No household found. Sign up in the app first to create a household.';
    RETURN;
  END IF;

  SELECT id INTO v_morning_shift FROM public.shifts WHERE household_id = v_household_id AND shift_name = 'Morning';
  SELECT id INTO v_evening_shift FROM public.shifts WHERE household_id = v_household_id AND shift_name = 'Evening';
  SELECT id INTO v_full_day_shift FROM public.shifts WHERE household_id = v_household_id AND shift_name = 'Full Day';

  INSERT INTO public.workers (household_id, full_name, phone, category, employment_type, daily_wage, joining_date, status, notes)
  VALUES
    (v_household_id, 'Ravi Sharma', '+91 98765 43210', 'caretaker', 'daily', 500.00, CURRENT_DATE - INTERVAL '60 days', 'active', 'Morning shift caretaker'),
    (v_household_id, 'Kumar Nair', '+91 98765 43211', 'caretaker', 'daily', 500.00, CURRENT_DATE - INTERVAL '45 days', 'active', 'Evening shift caretaker'),
    (v_household_id, 'Priya Devi', '+91 98765 43212', 'cook', 'monthly', 0.00, CURRENT_DATE - INTERVAL '90 days', 'active', 'Prepares breakfast and dinner')
  ON CONFLICT DO NOTHING;

  SELECT id INTO v_ravi_id FROM public.workers WHERE household_id = v_household_id AND full_name = 'Ravi Sharma' LIMIT 1;
  SELECT id INTO v_kumar_id FROM public.workers WHERE household_id = v_household_id AND full_name = 'Kumar Nair' LIMIT 1;
  SELECT id INTO v_priya_id FROM public.workers WHERE household_id = v_household_id AND full_name = 'Priya Devi' LIMIT 1;

  IF v_priya_id IS NOT NULL THEN
    UPDATE public.workers SET monthly_wage = 14000.00 WHERE id = v_priya_id;
  END IF;

  IF v_ravi_id IS NOT NULL AND v_morning_shift IS NOT NULL THEN
    INSERT INTO public.worker_shifts (household_id, worker_id, shift_id, effective_from)
    VALUES (v_household_id, v_ravi_id, v_morning_shift, CURRENT_DATE - INTERVAL '60 days');
  END IF;

  IF v_kumar_id IS NOT NULL AND v_evening_shift IS NOT NULL THEN
    INSERT INTO public.worker_shifts (household_id, worker_id, shift_id, effective_from)
    VALUES (v_household_id, v_kumar_id, v_evening_shift, CURRENT_DATE - INTERVAL '45 days');
  END IF;

  IF v_priya_id IS NOT NULL AND v_full_day_shift IS NOT NULL THEN
    INSERT INTO public.worker_shifts (household_id, worker_id, shift_id, effective_from)
    VALUES (v_household_id, v_priya_id, v_full_day_shift, CURRENT_DATE - INTERVAL '90 days');
  END IF;
END $$;
