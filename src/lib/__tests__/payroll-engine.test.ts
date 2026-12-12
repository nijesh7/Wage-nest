import { describe, it, expect } from "vitest";
import {
  calculateWorkerSalary,
  filterEligibleAdvances,
  roundCurrency,
} from "../payroll-engine";
import { buildCsvContent, formatCurrency } from "../format";

describe("WageNest Payroll Engine", () => {
  it("calculates daily wage salary accurately including half days, advances, and deductions (Ravi example)", () => {
    const attendance = [
      ...Array.from({ length: 25 }, (_, i) => ({
        worker_id: "w-ravi",
        attendance_date: `2026-12-${String(i + 1).padStart(2, "0")}`,
        status: "present" as const,
        hours_worked: 5,
      })),
      {
        worker_id: "w-ravi",
        attendance_date: "2026-12-26",
        status: "half_day" as const,
        hours_worked: 2.5,
      },
      {
        worker_id: "w-ravi",
        attendance_date: "2026-12-27",
        status: "half_day" as const,
        hours_worked: 2.5,
      },
      {
        worker_id: "w-ravi",
        attendance_date: "2026-12-28",
        status: "pending" as const,
        hours_worked: 0,
      },
    ];

    const advances = [
      {
        id: "adv-1",
        worker_id: "w-ravi",
        amount: 2000,
        payment_date: "2026-12-10",
        salary_record_id: null,
      },
    ];

    const result = calculateWorkerSalary({
      worker: {
        id: "w-ravi",
        employment_type: "daily",
        daily_wage: 500,
        hourly_wage: 0,
        monthly_wage: 0,
      },
      attendance,
      advances,
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      deductions: 500,
      additionalPayments: 0,
      amountPaid: 0,
    });

    expect(result.totalPresentDays).toBe(25);
    expect(result.totalHalfDays).toBe(2);
    expect(result.earnedSalary).toBe(13000);
    expect(result.totalAdvances).toBe(2000);
    expect(result.deductions).toBe(500);
    expect(result.totalPayable).toBe(10500);
    expect(result.remainingBalance).toBe(10500);
    expect(result.paymentStatus).toBe("pending");
  });

  it("never counts an advance twice when already claimed by another salary record", () => {
    const advances = [
      {
        id: "adv-old",
        worker_id: "w-1",
        amount: 1500,
        payment_date: "2026-11-15",
        salary_record_id: "sal-nov",
      },
      {
        id: "adv-new",
        worker_id: "w-1",
        amount: 1000,
        payment_date: "2026-12-05",
        salary_record_id: null,
      },
      {
        id: "adv-future",
        worker_id: "w-1",
        amount: 500,
        payment_date: "2027-01-02",
        salary_record_id: null,
      },
    ];

    const eligible = filterEligibleAdvances(
      advances,
      "w-1",
      "2026-12-31",
      "sal-dec"
    );
    expect(eligible.map((a) => a.id)).toEqual(["adv-new"]);
  });

  it("calculates hourly worker salary from approved hours", () => {
    const result = calculateWorkerSalary({
      worker: {
        id: "w-hourly",
        employment_type: "hourly",
        daily_wage: 0,
        hourly_wage: 150,
        monthly_wage: 0,
      },
      attendance: [
        {
          worker_id: "w-hourly",
          attendance_date: "2026-12-01",
          status: "present",
          hours_worked: 4.5,
        },
        {
          worker_id: "w-hourly",
          attendance_date: "2026-12-02",
          status: "half_day",
          hours_worked: 2,
        },
        {
          worker_id: "w-hourly",
          attendance_date: "2026-12-03",
          status: "absent",
          hours_worked: 5, // absent day hours must not be counted
        },
      ],
      advances: [],
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
    });

    expect(result.totalHoursWorked).toBe(6.5);
    expect(result.earnedSalary).toBe(975);
    expect(result.totalPayable).toBe(975);
  });

  it("calculates monthly salary with absent deduction and partial payment status", () => {
    const result = calculateWorkerSalary({
      worker: {
        id: "w-monthly",
        employment_type: "monthly",
        daily_wage: 0,
        hourly_wage: 0,
        monthly_wage: 15000,
      },
      attendance: [
        {
          worker_id: "w-monthly",
          attendance_date: "2026-12-01",
          status: "present",
          hours_worked: 8,
        },
        {
          worker_id: "w-monthly",
          attendance_date: "2026-12-02",
          status: "absent",
          hours_worked: 0,
        },
        {
          worker_id: "w-monthly",
          attendance_date: "2026-12-03",
          status: "absent",
          hours_worked: 0,
        },
      ],
      advances: [],
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      amountPaid: 5000,
      settings: {
        monthlyWorkingDays: 30,
        monthlyProrationMode: "deduct_absent",
      },
    });

    // 15000 / 30 = 500/day; 2 absent days = 1000 deduction => 14000
    expect(result.earnedSalary).toBe(14000);
    expect(result.totalPayable).toBe(14000);
    expect(result.remainingBalance).toBe(9000);
    expect(result.paymentStatus).toBe("partially_paid");
  });

  it("supports multiple shifts for the same worker on the same date independently", () => {
    const result = calculateWorkerSalary({
      worker: {
        id: "w-multi",
        employment_type: "daily",
        daily_wage: 500,
        hourly_wage: 0,
        monthly_wage: 0,
      },
      attendance: [
        {
          worker_id: "w-multi",
          attendance_date: "2026-12-12",
          status: "present",
          hours_worked: 4,
        },
        {
          worker_id: "w-multi",
          attendance_date: "2026-12-12",
          status: "present",
          hours_worked: 4,
        },
      ],
      advances: [],
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
    });

    expect(result.totalPresentDays).toBe(2);
    expect(result.earnedSalary).toBe(1000);
  });

  it("formats INR currency and escapes CSV properly", () => {
    expect(roundCurrency(10.005)).toBe(10.01);
    expect(formatCurrency(12500, "INR")).toContain("12,500.00");
    const csv = buildCsvContent(["Worker", "Notes"], [['Ravi, "Morning"', "Paid ₹500"]]);
    expect(csv).toContain('"Ravi, ""Morning"""');
  });
});
