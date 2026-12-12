export type WorkerCategory =
  | "caretaker"
  | "cook"
  | "driver"
  | "cleaner"
  | "housekeeping"
  | "security"
  | "other";

export type EmploymentType = "daily" | "hourly" | "monthly";
export type WorkerStatus = "active" | "inactive";
export type AttendanceStatus =
  | "pending"
  | "present"
  | "absent"
  | "half_day"
  | "leave";
export type PaymentMethod = "cash" | "upi" | "bank_transfer" | "other";
export type SalaryPaymentStatus = "pending" | "partially_paid" | "fully_paid";
export type MonthlyProrationMode =
  | "fixed"
  | "deduct_absent"
  | "prorate_present";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  created_at: string;
}

export interface Household {
  id: string;
  household_name: string;
  owner_id: string;
  currency: string;
  half_day_multiplier: number;
  monthly_working_days: number;
  monthly_proration_mode: MonthlyProrationMode;
  payroll_cycle_start_day: number;
  created_at: string;
  updated_at: string;
}

export interface HouseholdMember {
  id: string;
  household_id: string;
  user_id: string;
  role: "owner" | "admin" | "member";
  created_at: string;
}

export interface Worker {
  id: string;
  household_id: string;
  full_name: string;
  phone: string;
  category: WorkerCategory;
  address: string | null;
  employment_type: EmploymentType;
  daily_wage: number;
  hourly_wage: number;
  monthly_wage: number;
  joining_date: string;
  status: WorkerStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Shift {
  id: string;
  household_id: string;
  shift_name: string;
  start_time: string;
  end_time: string;
  is_default: boolean;
  created_at: string;
}

export interface WorkerShift {
  id: string;
  household_id: string;
  worker_id: string;
  shift_id: string;
  effective_from: string;
  effective_until: string | null;
  created_at: string;
  shift?: Shift;
  worker?: Worker;
}

export interface AttendanceRecord {
  id: string;
  household_id: string;
  worker_id: string;
  shift_id: string;
  attendance_date: string;
  status: AttendanceStatus;
  hours_worked: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
  worker?: Worker;
  shift?: Shift;
}

export interface SalaryRecord {
  id: string;
  household_id: string;
  worker_id: string;
  period_start: string;
  period_end: string;
  employment_type_snapshot: EmploymentType;
  wage_rate_snapshot: number;
  total_present_days: number;
  total_half_days: number;
  total_leave_days: number;
  total_absent_days: number;
  total_hours_worked: number;
  earned_salary: number;
  total_advances: number;
  deductions: number;
  additional_payments: number;
  total_payable: number;
  amount_paid: number;
  remaining_balance: number;
  payment_status: SalaryPaymentStatus;
  notes: string | null;
  is_locked: boolean;
  created_at: string;
  updated_at: string;
  worker?: Worker;
}

export interface AdvanceRecord {
  id: string;
  household_id: string;
  worker_id: string;
  salary_record_id: string | null;
  amount: number;
  payment_date: string;
  payment_method: PaymentMethod;
  notes: string | null;
  created_at: string;
  worker?: Worker;
}

export interface SalaryPayment {
  id: string;
  household_id: string;
  worker_id: string;
  salary_record_id: string;
  amount: number;
  payment_date: string;
  payment_method: PaymentMethod;
  reference: string | null;
  notes: string | null;
  created_at: string;
  worker?: Worker;
  salary_record?: SalaryRecord;
}

export interface AuditLog {
  id: string;
  household_id: string;
  user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  created_at: string;
}
