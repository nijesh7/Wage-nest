import type {
  AdvanceRecord,
  AttendanceRecord,
  EmploymentType,
  MonthlyProrationMode,
  SalaryPaymentStatus,
  Worker,
} from "@/types/database";

export interface PayrollSettings {
  halfDayMultiplier: number;
  monthlyWorkingDays: number;
  monthlyProrationMode: MonthlyProrationMode;
}

export interface SalaryCalculationInput {
  worker: Pick<
    Worker,
    "id" | "employment_type" | "daily_wage" | "hourly_wage" | "monthly_wage"
  >;
  attendance: Array<
    Pick<
      AttendanceRecord,
      "worker_id" | "attendance_date" | "status" | "hours_worked"
    >
  >;
  advances: Array<
    Pick<
      AdvanceRecord,
      "id" | "worker_id" | "amount" | "payment_date" | "salary_record_id"
    >
  >;
  periodStart: string;
  periodEnd: string;
  deductions?: number;
  additionalPayments?: number;
  amountPaid?: number;
  currentSalaryRecordId?: string | null;
  settings?: Partial<PayrollSettings>;
}

export interface SalaryCalculationResult {
  employmentTypeSnapshot: EmploymentType;
  wageRateSnapshot: number;
  totalPresentDays: number;
  totalHalfDays: number;
  totalLeaveDays: number;
  totalAbsentDays: number;
  totalHoursWorked: number;
  earnedSalary: number;
  totalAdvances: number;
  eligibleAdvanceIds: string[];
  deductions: number;
  additionalPayments: number;
  totalPayable: number;
  amountPaid: number;
  remainingBalance: number;
  paymentStatus: SalaryPaymentStatus;
  excessDeductionAmount: number;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getWorkerBaseRate(
  worker: Pick<
    Worker,
    "employment_type" | "daily_wage" | "hourly_wage" | "monthly_wage"
  >
): number {
  switch (worker.employment_type) {
    case "daily":
      return Number(worker.daily_wage) || 0;
    case "hourly":
      return Number(worker.hourly_wage) || 0;
    case "monthly":
      return Number(worker.monthly_wage) || 0;
  }
}

/**
 * Filters advances that belong to the worker, occurred on or before periodEnd,
 * and have NOT already been deducted in another salary record.
 */
export function filterEligibleAdvances(
  advances: Array<
    Pick<
      AdvanceRecord,
      "id" | "worker_id" | "amount" | "payment_date" | "salary_record_id"
    >
  >,
  workerId: string,
  periodEnd: string,
  currentSalaryRecordId?: string | null
) {
  return advances.filter(
    (adv) =>
      adv.worker_id === workerId &&
      adv.payment_date <= periodEnd &&
      (adv.salary_record_id === null ||
        (currentSalaryRecordId != null &&
          adv.salary_record_id === currentSalaryRecordId))
  );
}

export function resolvePaymentStatus(
  totalPayable: number,
  amountPaid: number,
  remainingBalance: number,
  hadOffsets = false
): SalaryPaymentStatus {
  if (remainingBalance <= 0 && (amountPaid > 0 || (totalPayable === 0 && hadOffsets))) {
    return "fully_paid";
  }
  if (amountPaid > 0 && remainingBalance > 0) {
    return "partially_paid";
  }
  return "pending";
}

/**
 * Deterministic payroll calculation engine.
 * - Daily wage: Present Days * Daily Wage + Half Days * (Daily Wage * halfDayMultiplier)
 * - Hourly wage: Total Approved Hours * Hourly Wage
 * - Monthly salary: Fixed or pro-rated based on household payroll settings
 * - Advances: Only unallocated (or currently linked) advances up to periodEnd are counted
 */
export function calculateWorkerSalary(
  input: SalaryCalculationInput
): SalaryCalculationResult {
  const halfDayMultiplier = input.settings?.halfDayMultiplier ?? 0.5;
  const monthlyWorkingDays = Math.max(
    1,
    input.settings?.monthlyWorkingDays ?? 30
  );
  const monthlyProrationMode: MonthlyProrationMode =
    input.settings?.monthlyProrationMode ?? "deduct_absent";

  const periodAttendance = input.attendance.filter(
    (rec) =>
      rec.worker_id === input.worker.id &&
      rec.attendance_date >= input.periodStart &&
      rec.attendance_date <= input.periodEnd
  );

  let totalPresentDays = 0;
  let totalHalfDays = 0;
  let totalLeaveDays = 0;
  let totalAbsentDays = 0;
  let totalHoursWorked = 0;

  for (const record of periodAttendance) {
    switch (record.status) {
      case "present":
        totalPresentDays += 1;
        totalHoursWorked += Number(record.hours_worked) || 0;
        break;
      case "half_day":
        totalHalfDays += 1;
        totalHoursWorked += Number(record.hours_worked) || 0;
        break;
      case "leave":
        totalLeaveDays += 1;
        break;
      case "absent":
        totalAbsentDays += 1;
        break;
      case "pending":
      default:
        // Unmarked/pending attendance does not count as present or absent
        break;
    }
  }

  totalHoursWorked = roundCurrency(totalHoursWorked);
  const wageRateSnapshot = roundCurrency(getWorkerBaseRate(input.worker));

  let earnedSalary = 0;
  if (input.worker.employment_type === "daily") {
    earnedSalary = roundCurrency(
      totalPresentDays * wageRateSnapshot +
        totalHalfDays * (wageRateSnapshot * halfDayMultiplier)
    );
  } else if (input.worker.employment_type === "hourly") {
    earnedSalary = roundCurrency(totalHoursWorked * wageRateSnapshot);
  } else {
    // Monthly employment type
    const dailyEquivalent = wageRateSnapshot / monthlyWorkingDays;
    if (monthlyProrationMode === "fixed") {
      earnedSalary = wageRateSnapshot;
    } else if (monthlyProrationMode === "prorate_present") {
      const payableDays =
        totalPresentDays + totalLeaveDays + totalHalfDays * halfDayMultiplier;
      earnedSalary = roundCurrency(
        Math.min(wageRateSnapshot, payableDays * dailyEquivalent)
      );
    } else {
      // 'deduct_absent' (default): start with monthly wage and deduct absent & half-day portions
      const deductionDays =
        totalAbsentDays + totalHalfDays * (1 - halfDayMultiplier);
      earnedSalary = roundCurrency(
        Math.max(0, wageRateSnapshot - deductionDays * dailyEquivalent)
      );
    }
  }

  const eligibleAdvances = filterEligibleAdvances(
    input.advances,
    input.worker.id,
    input.periodEnd,
    input.currentSalaryRecordId
  );

  const totalAdvances = roundCurrency(
    eligibleAdvances.reduce((sum, adv) => sum + (Number(adv.amount) || 0), 0)
  );
  const deductions = roundCurrency(Math.max(0, input.deductions ?? 0));
  const additionalPayments = roundCurrency(
    Math.max(0, input.additionalPayments ?? 0)
  );

  const rawPayable = roundCurrency(
    earnedSalary + additionalPayments - totalAdvances - deductions
  );
  const excessDeductionAmount = rawPayable < 0 ? Math.abs(rawPayable) : 0;
  const totalPayable = Math.max(0, rawPayable);

  const amountPaid = roundCurrency(Math.max(0, input.amountPaid ?? 0));
  const remainingBalance = Math.max(0, roundCurrency(totalPayable - amountPaid));
  const paymentStatus = resolvePaymentStatus(
    totalPayable,
    amountPaid,
    remainingBalance,
    totalAdvances > 0 || deductions > 0
  );

  return {
    employmentTypeSnapshot: input.worker.employment_type,
    wageRateSnapshot,
    totalPresentDays,
    totalHalfDays,
    totalLeaveDays,
    totalAbsentDays,
    totalHoursWorked,
    earnedSalary,
    totalAdvances,
    eligibleAdvanceIds: eligibleAdvances.map((a) => a.id),
    deductions,
    additionalPayments,
    totalPayable,
    amountPaid,
    remainingBalance,
    paymentStatus,
    excessDeductionAmount,
  };
}
