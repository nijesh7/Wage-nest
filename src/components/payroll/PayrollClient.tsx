"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format, startOfMonth, endOfMonth } from "date-fns";
import {
  Calculator,
  Lock,
  Unlock,
  RefreshCw,
  CreditCard,
  Search,
  CheckCircle2,
  Edit3,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { calculateWorkerSalary } from "@/lib/payroll-engine";
import { recordAuditLog } from "@/lib/audit";
import { formatCurrency, formatDate, capitalizeLabel } from "@/lib/format";
import { useHousehold } from "@/components/providers/HouseholdProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import type {
  AdvanceRecord,
  AttendanceRecord,
  SalaryRecord,
  Worker,
} from "@/types/database";

export function PayrollClient({
  workers,
  initialSalaryRecords,
}: {
  workers: Worker[];
  initialSalaryRecords: SalaryRecord[];
}) {
  const router = useRouter();
  const { activeHousehold, user } = useHousehold();
  const { success, error: toastError, info } = useToast();

  const today = new Date();
  const [periodStart, setPeriodStart] = useState(
    format(startOfMonth(today), "yyyy-MM-dd")
  );
  const [periodEnd, setPeriodEnd] = useState(
    format(endOfMonth(today), "yyyy-MM-dd")
  );
  const [selectedWorkerId, setSelectedWorkerId] = useState("all");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [salaryRecords, setSalaryRecords] =
    useState<SalaryRecord[]>(initialSalaryRecords);
  const [calculating, setCalculating] = useState(false);

  // Adjustment modal state
  const [adjustRecord, setAdjustRecord] = useState<SalaryRecord | null>(null);
  const [adjDeductions, setAdjDeductions] = useState(0);
  const [adjAdditional, setAdjAdditional] = useState(0);
  const [adjNotes, setAdjNotes] = useState("");
  const [savingAdjust, setSavingAdjust] = useState(false);

  const currency = activeHousehold?.currency || "INR";

  const handleCalculatePayroll = async () => {
    if (!activeHousehold) return;
    if (periodEnd < periodStart) {
      toastError(
        "Invalid period",
        "Period end date must be on or after start date."
      );
      return;
    }

    const targetWorkers =
      selectedWorkerId === "all"
        ? workers.filter((w) => w.status === "active")
        : workers.filter((w) => w.id === selectedWorkerId);

    if (targetWorkers.length === 0) {
      info("No workers selected", "Add active workers first.");
      return;
    }

    setCalculating(true);
    try {
      const supabase = createClient();
      const targetIds = targetWorkers.map((w) => w.id);

      const [{ data: attData }, { data: advData }, { data: existingData }] =
        await Promise.all([
          supabase
            .from("attendance")
            .select("worker_id, attendance_date, status, hours_worked")
            .eq("household_id", activeHousehold.id)
            .in("worker_id", targetIds)
            .gte("attendance_date", periodStart)
            .lte("attendance_date", periodEnd),
          supabase
            .from("advances")
            .select("id, worker_id, amount, payment_date, salary_record_id")
            .eq("household_id", activeHousehold.id)
            .in("worker_id", targetIds)
            .lte("payment_date", periodEnd),
          supabase
            .from("salary_records")
            .select("*")
            .eq("household_id", activeHousehold.id)
            .in("worker_id", targetIds)
            .eq("period_start", periodStart)
            .eq("period_end", periodEnd),
        ]);

      const attendanceList = (attData ?? []) as AttendanceRecord[];
      const advancesList = (advData ?? []) as AdvanceRecord[];
      const existingList = (existingData ?? []) as SalaryRecord[];

      let createdOrUpdated = 0;
      let skippedLocked = 0;
      const nextRecords = [...salaryRecords];

      for (const worker of targetWorkers) {
        const existing = existingList.find((r) => r.worker_id === worker.id);

        if (existing?.is_locked) {
          skippedLocked++;
          continue;
        }

        const calc = calculateWorkerSalary({
          worker,
          attendance: attendanceList,
          advances: advancesList,
          periodStart,
          periodEnd,
          deductions: existing ? Number(existing.deductions) : 0,
          additionalPayments: existing
            ? Number(existing.additional_payments)
            : 0,
          amountPaid: existing ? Number(existing.amount_paid) : 0,
          currentSalaryRecordId: existing?.id ?? null,
          settings: {
            halfDayMultiplier: Number(activeHousehold.half_day_multiplier),
            monthlyWorkingDays: activeHousehold.monthly_working_days,
            monthlyProrationMode: activeHousehold.monthly_proration_mode,
          },
        });

        const payload = {
          household_id: activeHousehold.id,
          worker_id: worker.id,
          period_start: periodStart,
          period_end: periodEnd,
          employment_type_snapshot: calc.employmentTypeSnapshot,
          wage_rate_snapshot: calc.wageRateSnapshot,
          total_present_days: calc.totalPresentDays,
          total_half_days: calc.totalHalfDays,
          total_leave_days: calc.totalLeaveDays,
          total_absent_days: calc.totalAbsentDays,
          total_hours_worked: calc.totalHoursWorked,
          earned_salary: calc.earnedSalary,
          total_advances: calc.totalAdvances,
          deductions: calc.deductions,
          additional_payments: calc.additionalPayments,
          total_payable: calc.totalPayable,
          amount_paid: calc.amountPaid,
          remaining_balance: calc.remainingBalance,
          payment_status: calc.paymentStatus,
          notes: existing?.notes ?? "",
          is_locked: existing?.is_locked ?? false,
        };

        let savedRecord: SalaryRecord | null = null;
        if (existing) {
          const { data, error } = await supabase
            .from("salary_records")
            .update(payload)
            .eq("id", existing.id)
            .select("*, worker:workers(*)")
            .single();
          if (error) throw error;
          savedRecord = data as SalaryRecord;
        } else {
          const { data, error } = await supabase
            .from("salary_records")
            .insert(payload)
            .select("*, worker:workers(*)")
            .single();
          if (error) throw error;
          savedRecord = data as SalaryRecord;
        }

        if (savedRecord) {
          // Claim eligible unallocated advances so they are NEVER counted twice
          if (calc.eligibleAdvanceIds.length > 0) {
            await supabase
              .from("advances")
              .update({ salary_record_id: savedRecord.id })
              .in("id", calc.eligibleAdvanceIds)
              .is("salary_record_id", null);
          }

          await recordAuditLog(supabase, {
            householdId: activeHousehold.id,
            userId: user?.id ?? null,
            action: existing ? "recalculate_salary" : "calculate_salary",
            entityType: "salary_record",
            entityId: savedRecord.id,
            newValues: {
              worker: worker.full_name,
              periodStart,
              periodEnd,
              earnedSalary: calc.earnedSalary,
              totalAdvances: calc.totalAdvances,
              totalPayable: calc.totalPayable,
            },
          });

          const idx = nextRecords.findIndex((r) => r.id === savedRecord!.id);
          if (idx >= 0) nextRecords[idx] = savedRecord;
          else nextRecords.unshift(savedRecord);
          createdOrUpdated++;
        }
      }

      setSalaryRecords(nextRecords);
      if (createdOrUpdated > 0) {
        success(
          "Payroll calculated",
          `Updated ${createdOrUpdated} salary record(s)${
            skippedLocked > 0
              ? ` (${skippedLocked} locked historical record(s) preserved)`
              : ""
          }.`
        );
      } else if (skippedLocked > 0) {
        info(
          "Historical records preserved",
          `${skippedLocked} locked/paid record(s) were kept unchanged.`
        );
      }
      router.refresh();
    } catch (err) {
      toastError(
        "Payroll calculation failed",
        err instanceof Error ? err.message : "Unknown error"
      );
    } finally {
      setCalculating(false);
    }
  };

  const openAdjustModal = (rec: SalaryRecord) => {
    setAdjustRecord(rec);
    setAdjDeductions(Number(rec.deductions) || 0);
    setAdjAdditional(Number(rec.additional_payments) || 0);
    setAdjNotes(rec.notes ?? "");
  };

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustRecord || !activeHousehold) return;
    if (adjustRecord.is_locked) {
      toastError("Record is locked", "Paid or finalized records cannot be edited.");
      return;
    }

    setSavingAdjust(true);
    try {
      const supabase = createClient();
      const worker = workers.find((w) => w.id === adjustRecord.worker_id);
      if (!worker) return;

      const [{ data: attData }, { data: advData }] = await Promise.all([
        supabase
          .from("attendance")
          .select("worker_id, attendance_date, status, hours_worked")
          .eq("worker_id", worker.id)
          .gte("attendance_date", adjustRecord.period_start)
          .lte("attendance_date", adjustRecord.period_end),
        supabase
          .from("advances")
          .select("id, worker_id, amount, payment_date, salary_record_id")
          .eq("worker_id", worker.id)
          .lte("payment_date", adjustRecord.period_end),
      ]);

      const calc = calculateWorkerSalary({
        worker,
        attendance: (attData ?? []) as AttendanceRecord[],
        advances: (advData ?? []) as AdvanceRecord[],
        periodStart: adjustRecord.period_start,
        periodEnd: adjustRecord.period_end,
        deductions: adjDeductions,
        additionalPayments: adjAdditional,
        amountPaid: Number(adjustRecord.amount_paid) || 0,
        currentSalaryRecordId: adjustRecord.id,
        settings: {
          halfDayMultiplier: Number(activeHousehold.half_day_multiplier),
          monthlyWorkingDays: activeHousehold.monthly_working_days,
          monthlyProrationMode: activeHousehold.monthly_proration_mode,
        },
      });

      const { data: updated, error } = await supabase
        .from("salary_records")
        .update({
          deductions: calc.deductions,
          additional_payments: calc.additionalPayments,
          total_payable: calc.totalPayable,
          remaining_balance: calc.remainingBalance,
          payment_status: calc.paymentStatus,
          notes: adjNotes,
        })
        .eq("id", adjustRecord.id)
        .select("*, worker:workers(*)")
        .single();

      if (error || !updated) {
        toastError("Failed to save adjustment", error?.message);
        return;
      }

      setSalaryRecords((prev) =>
        prev.map((r) =>
          r.id === adjustRecord.id ? (updated as SalaryRecord) : r
        )
      );
      success("Salary adjusted", "Deductions and bonuses updated.");
      setAdjustRecord(null);
      router.refresh();
    } finally {
      setSavingAdjust(false);
    }
  };

  const toggleLock = async (rec: SalaryRecord) => {
    if (Number(rec.amount_paid) > 0 && rec.is_locked) {
      toastError(
        "Cannot unlock paid record",
        "Records with recorded payments remain locked for audit integrity."
      );
      return;
    }

    const supabase = createClient();
    const { data: updated, error } = await supabase
      .from("salary_records")
      .update({ is_locked: !rec.is_locked })
      .eq("id", rec.id)
      .select("*, worker:workers(*)")
      .single();

    if (error || !updated) {
      toastError("Failed to toggle lock", error?.message);
      return;
    }

    setSalaryRecords((prev) =>
      prev.map((r) => (r.id === rec.id ? (updated as SalaryRecord) : r))
    );
    success(
      !rec.is_locked ? "Salary record finalized" : "Salary record unlocked"
    );
    router.refresh();
  };

  const filteredRecords = useMemo(() => {
    return salaryRecords.filter((rec) => {
      const workerName =
        rec.worker?.full_name ??
        workers.find((w) => w.id === rec.worker_id)?.full_name ??
        "";
      const matchesSearch =
        !search.trim() ||
        workerName.toLowerCase().includes(search.toLowerCase());
      const matchesStatus =
        statusFilter === "all" || rec.payment_status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [salaryRecords, workers, search, statusFilter]);

  const totals = useMemo(() => {
    return filteredRecords.reduce(
      (acc, r) => {
        acc.earned += Number(r.earned_salary || 0);
        acc.advances += Number(r.total_advances || 0);
        acc.payable += Number(r.total_payable || 0);
        acc.paid += Number(r.amount_paid || 0);
        acc.remaining += Number(r.remaining_balance || 0);
        return acc;
      },
      { earned: 0, advances: 0, payable: 0, paid: 0, remaining: 0 }
    );
  }, [filteredRecords]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Salary &amp; Payroll
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Automatically compute earned pay from attendance, deduct unallocated
            advances once, and settle balances.
          </p>
        </div>
      </div>

      {/* Payroll Runner Card */}
      <Card>
        <CardHeader
          title="Run Payroll Calculation"
          description="Select a monthly or custom date range and generate or refresh unlocked salary records."
        />
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Period Start
            </label>
            <input
              type="date"
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Period End
            </label>
            <input
              type="date"
              value={periodEnd}
              onChange={(e) => setPeriodEnd(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Worker Scope
            </label>
            <select
              value={selectedWorkerId}
              onChange={(e) => setSelectedWorkerId(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            >
              <option value="all">All Active Workers</option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.full_name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <Button
              type="button"
              loading={calculating}
              onClick={handleCalculatePayroll}
              icon={<Calculator className="h-4 w-4" />}
              className="w-full"
            >
              Calculate Payroll
            </Button>
          </div>
        </div>
      </Card>

      {/* Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-slate-500">Total Earned</p>
          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
            {formatCurrency(totals.earned, currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Advances Deducted</p>
          <p className="mt-1 text-lg font-bold text-amber-700 dark:text-amber-300">
            {formatCurrency(totals.advances, currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Total Paid</p>
          <p className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(totals.paid, currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Remaining Payable</p>
          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
            {formatCurrency(totals.remaining, currency)}
          </p>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search worker..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by payment status"
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
          >
            <option value="all">All Payment Statuses</option>
            <option value="pending">Pending</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="fully_paid">Fully Paid</option>
          </select>
        </div>
      </Card>

      {/* Payroll Records Table */}
      {filteredRecords.length === 0 ? (
        <EmptyState
          icon={<Calculator className="h-6 w-6" />}
          title="No salary records found"
          description="Select a date range above and click Calculate Payroll to generate worker salary breakdowns."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/70 uppercase tracking-wider text-slate-500 dark:border-emerald-950/50 dark:bg-[#0e1714] dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3.5 font-semibold">Worker</th>
                  <th className="px-4 py-3.5 font-semibold">Period</th>
                  <th className="px-4 py-3.5 font-semibold">Attendance</th>
                  <th className="px-4 py-3.5 font-semibold">Earned</th>
                  <th className="px-4 py-3.5 font-semibold">Advances / Ded.</th>
                  <th className="px-4 py-3.5 font-semibold">Net Payable</th>
                  <th className="px-4 py-3.5 font-semibold">Remaining</th>
                  <th className="px-4 py-3.5 font-semibold">Status</th>
                  <th className="px-4 py-3.5 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/40">
                {filteredRecords.map((rec) => {
                  const workerName =
                    rec.worker?.full_name ??
                    workers.find((w) => w.id === rec.worker_id)?.full_name ??
                    "Worker";
                  return (
                    <tr
                      key={rec.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/20"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                          {workerName}
                          {rec.is_locked && (
                            <Lock
                              className="h-3 w-3 text-slate-400"
                              aria-label="Locked snapshot"
                            />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {capitalizeLabel(rec.employment_type_snapshot)} @{" "}
                          {formatCurrency(rec.wage_rate_snapshot, currency)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {formatDate(rec.period_start, "dd MMM")} –{" "}
                        {formatDate(rec.period_end, "dd MMM yyyy")}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                        {rec.employment_type_snapshot === "hourly"
                          ? `${rec.total_hours_worked} hrs`
                          : `${rec.total_present_days}P · ${rec.total_half_days}H · ${rec.total_absent_days}A`}
                      </td>
                      <td className="px-4 py-3.5 font-medium">
                        {formatCurrency(rec.earned_salary, currency)}
                        {Number(rec.additional_payments) > 0 && (
                          <span className="block text-[11px] text-emerald-600">
                            +{formatCurrency(rec.additional_payments, currency)}{" "}
                            bonus
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-amber-700 dark:text-amber-300">
                        -{formatCurrency(rec.total_advances, currency)}
                        {Number(rec.deductions) > 0 && (
                          <span className="block text-[11px] text-red-600 dark:text-red-400">
                            -{formatCurrency(rec.deductions, currency)} ded.
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-bold text-slate-900 dark:text-white">
                        {formatCurrency(rec.total_payable, currency)}
                      </td>
                      <td className="px-4 py-3.5 font-semibold">
                        {formatCurrency(rec.remaining_balance, currency)}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge
                          tone={
                            rec.payment_status === "fully_paid"
                              ? "emerald"
                              : rec.payment_status === "partially_paid"
                              ? "amber"
                              : "slate"
                          }
                        >
                          {capitalizeLabel(rec.payment_status)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {!rec.is_locked && (
                            <button
                              type="button"
                              onClick={() => openAdjustModal(rec)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                              title="Edit deductions / bonus"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleLock(rec)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                            title={
                              rec.is_locked
                                ? "Unlock record"
                                : "Lock historical snapshot"
                            }
                          >
                            {rec.is_locked ? (
                              <Unlock className="h-3.5 w-3.5" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {rec.payment_status !== "fully_paid" && (
                            <Link
                              href={`/payments?salaryId=${rec.id}`}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-700 px-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              Pay
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Adjustment Modal */}
      <Modal
        open={Boolean(adjustRecord)}
        onClose={() => setAdjustRecord(null)}
        title="Adjust Deductions &amp; Additional Payments"
        description="Update extra deductions or bonuses for this unlocked payroll record."
      >
        <form onSubmit={handleSaveAdjustment} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Other Deductions ({currency})
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={adjDeductions}
              onChange={(e) => setAdjDeductions(Number(e.target.value) || 0)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Additional Payment / Bonus ({currency})
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={adjAdditional}
              onChange={(e) => setAdjAdditional(Number(e.target.value) || 0)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Notes
            </label>
            <textarea
              rows={2}
              value={adjNotes}
              onChange={(e) => setAdjNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAdjustRecord(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={savingAdjust}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Recalculate &amp; Save
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
