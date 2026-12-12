"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  format,
  addDays,
  subDays,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  parseISO,
} from "date-fns";
import {
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  Clock,
  Coffee,
  History,
  Calendar as CalendarIcon,
  Plus,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { recordAuditLog } from "@/lib/audit";
import { calculateWorkerSalary } from "@/lib/payroll-engine";
import { capitalizeLabel, formatDate, formatTime } from "@/lib/format";
import { useHousehold } from "@/components/providers/HouseholdProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import type {
  AttendanceRecord,
  AttendanceStatus,
  AuditLog,
  Shift,
  Worker,
  WorkerShift,
} from "@/types/database";

type TabMode = "daily" | "calendar" | "history";

export function AttendanceClient({
  workers,
  shifts,
  workerShifts,
  initialAttendance,
  initialAuditLogs,
  todayStr,
}: {
  workers: Worker[];
  shifts: Shift[];
  workerShifts: WorkerShift[];
  initialAttendance: AttendanceRecord[];
  initialAuditLogs: AuditLog[];
  todayStr: string;
}) {
  const router = useRouter();
  const { activeHousehold, user } = useHousehold();
  const { success, error: toastError } = useToast();

  const [tab, setTab] = useState<TabMode>("daily");
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [selectedMonth, setSelectedMonth] = useState(todayStr.slice(0, 7));
  const [workerFilter, setWorkerFilter] = useState("all");
  const [shiftFilter, setShiftFilter] = useState("all");
  const [attendance, setAttendance] =
    useState<AttendanceRecord[]>(initialAttendance);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(initialAuditLogs);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [noteModal, setNoteModal] = useState<{
    workerId: string;
    shiftId: string;
    workerName: string;
    shiftName: string;
    status: AttendanceStatus;
    hours: number;
    notes: string;
  } | null>(null);
  const [extraShiftModal, setExtraShiftModal] = useState(false);
  const [extraWorkerId, setExtraWorkerId] = useState(workers[0]?.id ?? "");
  const [extraShiftId, setExtraShiftId] = useState(shifts[0]?.id ?? "");

  const activeWorkers = useMemo(
    () => workers.filter((w) => w.status === "active"),
    [workers]
  );

  // Build rows for daily marking: every active worker's assigned shifts + any ad-hoc attendance rows for selectedDate
  const dailyRows = useMemo(() => {
    const pairMap = new Map<string, { worker: Worker; shift: Shift }>();

    for (const worker of activeWorkers) {
      const assigned = workerShifts.filter(
        (ws) =>
          ws.worker_id === worker.id &&
          ws.effective_from <= selectedDate &&
          (!ws.effective_until || ws.effective_until >= selectedDate)
      );

      if (assigned.length > 0) {
        for (const ws of assigned) {
          const shift = shifts.find((s) => s.id === ws.shift_id);
          if (shift) {
            pairMap.set(`${worker.id}:${shift.id}`, { worker, shift });
          }
        }
      } else if (shifts[0]) {
        // Fallback so workers without explicit shift assignments still appear under default first shift
        pairMap.set(`${worker.id}:${shifts[0].id}`, {
          worker,
          shift: shifts[0],
        });
      }
    }

    // Include any already-marked attendance records for selectedDate (even extra shifts)
    for (const rec of attendance) {
      if (rec.attendance_date !== selectedDate) continue;
      const worker = workers.find((w) => w.id === rec.worker_id);
      const shift = shifts.find((s) => s.id === rec.shift_id);
      if (worker && shift) {
        pairMap.set(`${worker.id}:${shift.id}`, { worker, shift });
      }
    }

    return Array.from(pairMap.values()).filter((pair) => {
      if (workerFilter !== "all" && pair.worker.id !== workerFilter)
        return false;
      if (shiftFilter !== "all" && pair.shift.id !== shiftFilter) return false;
      return true;
    });
  }, [
    activeWorkers,
    workerShifts,
    shifts,
    selectedDate,
    attendance,
    workers,
    workerFilter,
    shiftFilter,
  ]);

  const getRecord = (workerId: string, shiftId: string, dateStr: string) =>
    attendance.find(
      (a) =>
        a.worker_id === workerId &&
        a.shift_id === shiftId &&
        a.attendance_date === dateStr
    );

  // Immediately recalculate any UNLOCKED salary records overlapping this attendance date
  const syncUnlockedSalaryRecords = async (
    worker: Worker,
    dateStr: string
  ) => {
    if (!activeHousehold) return;
    const supabase = createClient();

    const { data: openRecords } = await supabase
      .from("salary_records")
      .select("*")
      .eq("household_id", activeHousehold.id)
      .eq("worker_id", worker.id)
      .eq("is_locked", false)
      .lte("period_start", dateStr)
      .gte("period_end", dateStr);

    if (!openRecords || openRecords.length === 0) return;

    const [{ data: workerAtt }, { data: workerAdv }] = await Promise.all([
      supabase
        .from("attendance")
        .select("worker_id, attendance_date, status, hours_worked")
        .eq("worker_id", worker.id),
      supabase
        .from("advances")
        .select("id, worker_id, amount, payment_date, salary_record_id")
        .eq("worker_id", worker.id),
    ]);

    for (const rec of openRecords) {
      const calc = calculateWorkerSalary({
        worker,
        attendance: workerAtt ?? [],
        advances: workerAdv ?? [],
        periodStart: rec.period_start,
        periodEnd: rec.period_end,
        deductions: Number(rec.deductions) || 0,
        additionalPayments: Number(rec.additional_payments) || 0,
        amountPaid: Number(rec.amount_paid) || 0,
        currentSalaryRecordId: rec.id,
        settings: {
          halfDayMultiplier: Number(activeHousehold.half_day_multiplier),
          monthlyWorkingDays: activeHousehold.monthly_working_days,
          monthlyProrationMode: activeHousehold.monthly_proration_mode,
        },
      });

      await supabase
        .from("salary_records")
        .update({
          total_present_days: calc.totalPresentDays,
          total_half_days: calc.totalHalfDays,
          total_leave_days: calc.totalLeaveDays,
          total_absent_days: calc.totalAbsentDays,
          total_hours_worked: calc.totalHoursWorked,
          earned_salary: calc.earnedSalary,
          total_advances: calc.totalAdvances,
          total_payable: calc.totalPayable,
          remaining_balance: calc.remainingBalance,
          payment_status: calc.paymentStatus,
        })
        .eq("id", rec.id);
    }
  };

  const markAttendance = async (
    worker: Worker,
    shift: Shift,
    status: AttendanceStatus,
    hoursWorked?: number,
    notes?: string
  ) => {
    if (!activeHousehold) return;
    const key = `${worker.id}:${shift.id}`;
    setSavingKey(key);

    try {
      const supabase = createClient();
      const existing = getRecord(worker.id, shift.id, selectedDate);
      const nextHours =
        hoursWorked !== undefined
          ? hoursWorked
          : existing?.hours_worked ??
            (status === "present" ? 8 : status === "half_day" ? 4 : 0);
      const nextNotes = notes !== undefined ? notes : existing?.notes ?? "";

      const { data: saved, error } = await supabase
        .from("attendance")
        .upsert(
          {
            household_id: activeHousehold.id,
            worker_id: worker.id,
            shift_id: shift.id,
            attendance_date: selectedDate,
            status,
            hours_worked: nextHours,
            notes: nextNotes,
          },
          { onConflict: "worker_id,shift_id,attendance_date" }
        )
        .select("*")
        .single();

      if (error || !saved) {
        toastError("Failed to save attendance", error?.message);
        return;
      }

      const savedRecord: AttendanceRecord = {
        ...(saved as AttendanceRecord),
        worker,
        shift,
      };

      setAttendance((prev) => {
        const idx = prev.findIndex(
          (a) =>
            a.worker_id === worker.id &&
            a.shift_id === shift.id &&
            a.attendance_date === selectedDate
        );
        if (idx >= 0) {
          const clone = [...prev];
          clone[idx] = savedRecord;
          return clone;
        }
        return [savedRecord, ...prev];
      });

      // Log correction or creation in audit_logs
      const actionType = existing ? "correct_attendance" : "mark_attendance";
      await recordAuditLog(supabase, {
        householdId: activeHousehold.id,
        userId: user?.id ?? null,
        action: actionType,
        entityType: "attendance",
        entityId: saved.id,
        oldValues: existing
          ? {
              worker: worker.full_name,
              shift: shift.shift_name,
              date: selectedDate,
              status: existing.status,
              hours_worked: existing.hours_worked,
            }
          : null,
        newValues: {
          worker: worker.full_name,
          shift: shift.shift_name,
          date: selectedDate,
          status,
          hours_worked: nextHours,
          notes: nextNotes,
        },
      });

      setAuditLogs((prev) => [
        {
          id: `local-${Date.now()}`,
          household_id: activeHousehold.id,
          user_id: user?.id ?? null,
          action: actionType,
          entity_type: "attendance",
          entity_id: saved.id,
          old_values: existing
            ? {
                worker: worker.full_name,
                shift: shift.shift_name,
                date: selectedDate,
                status: existing.status,
              }
            : null,
          new_values: {
            worker: worker.full_name,
            shift: shift.shift_name,
            date: selectedDate,
            status,
          },
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);

      await syncUnlockedSalaryRecords(worker, selectedDate);

      success(
        `${worker.full_name} (${shift.shift_name})`,
        `Marked ${capitalizeLabel(status)} for ${formatDate(selectedDate)}.`
      );
      router.refresh();
    } finally {
      setSavingKey(null);
    }
  };

  // Daily Summary counts
  const dayStats = useMemo(() => {
    let present = 0;
    let halfDay = 0;
    let absent = 0;
    let leave = 0;
    let pending = 0;

    for (const pair of dailyRows) {
      const rec = getRecord(pair.worker.id, pair.shift.id, selectedDate);
      const st = rec?.status ?? "pending";
      if (st === "present") present++;
      else if (st === "half_day") halfDay++;
      else if (st === "absent") absent++;
      else if (st === "leave") leave++;
      else pending++;
    }
    return { present, halfDay, absent, leave, pending };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dailyRows, attendance, selectedDate]);

  // Calendar days for selectedMonth
  const calendarDays = useMemo(() => {
    const start = startOfMonth(parseISO(`${selectedMonth}-01`));
    const end = endOfMonth(start);
    return eachDayOfInterval({ start, end });
  }, [selectedMonth]);

  // Filtered history logs
  const historyRows = useMemo(() => {
    return attendance
      .filter((rec) => {
        if (workerFilter !== "all" && rec.worker_id !== workerFilter)
          return false;
        if (shiftFilter !== "all" && rec.shift_id !== shiftFilter) return false;
        return rec.attendance_date.startsWith(selectedMonth);
      })
      .sort((a, b) => b.attendance_date.localeCompare(a.attendance_date));
  }, [attendance, workerFilter, shiftFilter, selectedMonth]);

  const handleAddExtraShift = async () => {
    const worker = workers.find((w) => w.id === extraWorkerId);
    const shift = shifts.find((s) => s.id === extraShiftId);
    if (!worker || !shift) return;
    await markAttendance(worker, shift, "pending", 0, "");
    setExtraShiftModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Daily Attendance
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Track shift-wise attendance independently. Unmarked records remain
            Pending until explicitly marked.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "daily", label: "Daily Marking", icon: CalendarCheck2 },
              { id: "calendar", label: "Monthly Calendar", icon: CalendarIcon },
              { id: "history", label: "History & Audits", icon: History },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-700 text-white shadow-xs"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#121c18] dark:text-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters & Date Controls */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          {tab === "daily" ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedDate(
                    format(subDays(parseISO(selectedDate), 1), "yyyy-MM-dd")
                  )
                }
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0b1210] dark:text-slate-300"
                aria-label="Previous day"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
              <button
                type="button"
                onClick={() =>
                  setSelectedDate(
                    format(addDays(parseISO(selectedDate), 1), "yyyy-MM-dd")
                  )
                }
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0b1210] dark:text-slate-300"
                aria-label="Next day"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSelectedDate(todayStr)}
              >
                Today
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Month:
              </label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={workerFilter}
              onChange={(e) => setWorkerFilter(e.target.value)}
              aria-label="Filter by worker"
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            >
              <option value="all">All Workers</option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.full_name}
                </option>
              ))}
            </select>

            <select
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value)}
              aria-label="Filter by shift"
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            >
              <option value="all">All Shifts</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shift_name}
                </option>
              ))}
            </select>

            {tab === "daily" && activeWorkers.length > 0 && shifts.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => setExtraShiftModal(true)}
              >
                Add Shift Entry
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* DAILY TAB */}
      {tab === "daily" && (
        <>
          {/* Summary Pills */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: "Present", val: dayStats.present, tone: "emerald" as const },
              { label: "Half Day", val: dayStats.halfDay, tone: "amber" as const },
              { label: "Leave", val: dayStats.leave, tone: "blue" as const },
              { label: "Absent", val: dayStats.absent, tone: "red" as const },
              { label: "Unmarked", val: dayStats.pending, tone: "slate" as const },
            ].map((s) => (
              <Card key={s.label} className="flex items-center justify-between p-3.5">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {s.label}
                </span>
                <Badge tone={s.tone}>{s.val}</Badge>
              </Card>
            ))}
          </div>

          {dailyRows.length === 0 ? (
            <EmptyState
              icon={<CalendarCheck2 className="h-6 w-6" />}
              title="No active workers or shifts"
              description="Add active workers and assign their shifts first to begin daily attendance tracking."
            />
          ) : (
            <div className="space-y-3">
              {dailyRows.map(({ worker, shift }) => {
                const rec = getRecord(worker.id, shift.id, selectedDate);
                const currentStatus: AttendanceStatus = rec?.status ?? "pending";
                const key = `${worker.id}:${shift.id}`;
                const isSaving = savingKey === key;

                return (
                  <Card key={key} className="p-4">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                              {worker.full_name}
                            </h3>
                            <Badge tone="blue">{shift.shift_name}</Badge>
                            <Badge
                              tone={
                                currentStatus === "present"
                                  ? "emerald"
                                  : currentStatus === "half_day"
                                  ? "amber"
                                  : currentStatus === "absent"
                                  ? "red"
                                  : currentStatus === "leave"
                                  ? "blue"
                                  : "slate"
                              }
                            >
                              {currentStatus === "pending"
                                ? "Unmarked / Pending"
                                : capitalizeLabel(currentStatus)}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {capitalizeLabel(worker.category)} ·{" "}
                            {formatTime(shift.start_time)} –{" "}
                            {formatTime(shift.end_time)}
                            {rec?.hours_worked
                              ? ` · ${rec.hours_worked} hrs`
                              : ""}
                            {rec?.notes ? ` · "${rec.notes}"` : ""}
                          </p>
                        </div>
                      </div>

                      {/* Mobile-friendly action buttons */}
                      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            markAttendance(worker, shift, "present")
                          }
                          className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition ${
                            currentStatus === "present"
                              ? "border-emerald-700 bg-emerald-700 text-white shadow-xs"
                              : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 dark:border-slate-700 dark:bg-[#0b1210] dark:text-slate-200"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" /> Present
                        </button>

                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            markAttendance(worker, shift, "half_day")
                          }
                          className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition ${
                            currentStatus === "half_day"
                              ? "border-amber-500 bg-amber-500 text-white shadow-xs"
                              : "border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50 dark:border-slate-700 dark:bg-[#0b1210] dark:text-slate-200"
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5" /> Half-Day
                        </button>

                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => markAttendance(worker, shift, "leave")}
                          className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition ${
                            currentStatus === "leave"
                              ? "border-sky-600 bg-sky-600 text-white shadow-xs"
                              : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50 dark:border-slate-700 dark:bg-[#0b1210] dark:text-slate-200"
                          }`}
                        >
                          <Coffee className="h-3.5 w-3.5" /> Leave
                        </button>

                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            markAttendance(worker, shift, "absent")
                          }
                          className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition ${
                            currentStatus === "absent"
                              ? "border-red-600 bg-red-600 text-white shadow-xs"
                              : "border-slate-200 bg-white text-slate-700 hover:border-red-300 hover:bg-red-50 dark:border-slate-700 dark:bg-[#0b1210] dark:text-slate-200"
                          }`}
                        >
                          <X className="h-3.5 w-3.5" /> Absent
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setNoteModal({
                              workerId: worker.id,
                              shiftId: shift.id,
                              workerName: worker.full_name,
                              shiftName: shift.shift_name,
                              status: currentStatus,
                              hours:
                                rec?.hours_worked ??
                                (worker.employment_type === "hourly" ? 4 : 8),
                              notes: rec?.notes ?? "",
                            })
                          }
                          className="col-span-2 inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 sm:col-span-1 dark:border-slate-700 dark:bg-[#14201b] dark:text-slate-300"
                        >
                          Hours &amp; Notes
                        </button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* CALENDAR TAB */}
      {tab === "calendar" && (
        <Card className="overflow-hidden">
          <CardHeader
            title={`Monthly Attendance Calendar (${selectedMonth})`}
            description="P = Present, H = Half-Day, L = Leave, A = Absent, · = Unmarked"
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/70 dark:border-emerald-950/50 dark:bg-[#0e1714]">
                <tr>
                  <th className="sticky left-0 bg-slate-50 px-4 py-3 font-semibold dark:bg-[#0e1714]">
                    Worker
                  </th>
                  {calendarDays.map((day) => (
                    <th
                      key={day.toISOString()}
                      className="px-1.5 py-3 text-center font-medium text-slate-500"
                    >
                      {format(day, "d")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/40">
                {workers
                  .filter(
                    (w) => workerFilter === "all" || w.id === workerFilter
                  )
                  .map((w) => (
                    <tr key={w.id}>
                      <td className="sticky left-0 whitespace-nowrap bg-white px-4 py-2.5 font-semibold text-slate-900 dark:bg-[#121c18] dark:text-white">
                        {w.full_name}
                      </td>
                      {calendarDays.map((day) => {
                        const dStr = format(day, "yyyy-MM-dd");
                        const dayRecs = attendance.filter(
                          (a) =>
                            a.worker_id === w.id &&
                            a.attendance_date === dStr &&
                            (shiftFilter === "all" || a.shift_id === shiftFilter)
                        );
                        const primary = dayRecs[0]?.status;
                        let cell = "·";
                        let color = "text-slate-300 dark:text-slate-700";
                        if (primary === "present") {
                          cell = dayRecs.length > 1 ? `P${dayRecs.length}` : "P";
                          color =
                            "bg-emerald-50 text-emerald-700 font-bold dark:bg-emerald-950/70 dark:text-emerald-300";
                        } else if (primary === "half_day") {
                          cell = "H";
                          color =
                            "bg-amber-50 text-amber-700 font-bold dark:bg-amber-950/60 dark:text-amber-300";
                        } else if (primary === "leave") {
                          cell = "L";
                          color =
                            "bg-sky-50 text-sky-700 font-bold dark:bg-sky-950/60 dark:text-sky-300";
                        } else if (primary === "absent") {
                          cell = "A";
                          color =
                            "bg-red-50 text-red-700 font-bold dark:bg-red-950/60 dark:text-red-300";
                        }
                        return (
                          <td
                            key={dStr}
                            className={`px-1.5 py-2.5 text-center ${color}`}
                          >
                            {cell}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* HISTORY & AUDIT LOGS TAB */}
      {tab === "history" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="overflow-hidden">
            <CardHeader
              title="Attendance History"
              description={`Recorded entries for ${selectedMonth}`}
            />
            <div className="overflow-x-auto">
              {historyRows.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  No attendance entries found for this filter.
                </p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/70 dark:border-emerald-950/50 dark:bg-[#0e1714]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Worker</th>
                      <th className="px-4 py-3 font-semibold">Shift</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/40">
                    {historyRows.map((row) => {
                      const w =
                        row.worker ??
                        workers.find((item) => item.id === row.worker_id);
                      const s =
                        row.shift ??
                        shifts.find((item) => item.id === row.shift_id);
                      return (
                        <tr key={row.id}>
                          <td className="px-4 py-3">
                            {formatDate(row.attendance_date)}
                          </td>
                          <td className="px-4 py-3 font-medium">
                            {w?.full_name ?? "Worker"}
                          </td>
                          <td className="px-4 py-3">
                            {s?.shift_name ?? "Shift"}
                          </td>
                          <td className="px-4 py-3">
                            <Badge
                              tone={
                                row.status === "present"
                                  ? "emerald"
                                  : row.status === "half_day"
                                  ? "amber"
                                  : row.status === "absent"
                                  ? "red"
                                  : row.status === "leave"
                                  ? "blue"
                                  : "slate"
                              }
                            >
                              {capitalizeLabel(row.status)}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Attendance Correction Audit Log"
              description="Every attendance marking and correction is logged"
            />
            <div className="divide-y divide-slate-100 dark:divide-emerald-950/40">
              {auditLogs.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  No attendance audit entries recorded yet.
                </p>
              ) : (
                auditLogs.slice(0, 20).map((log) => {
                  const newVals = log.new_values ?? {};
                  const oldVals = log.old_values ?? {};
                  return (
                    <div key={log.id} className="px-5 py-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                          {String(newVals.worker ?? "Worker")} ·{" "}
                          {String(newVals.shift ?? "Shift")}
                        </span>
                        <Badge
                          tone={
                            log.action === "correct_attendance"
                              ? "amber"
                              : "emerald"
                          }
                        >
                          {capitalizeLabel(log.action)}
                        </Badge>
                      </div>
                      <p className="mt-1 text-slate-500 dark:text-slate-400">
                        Date: {String(newVals.date ?? "—")} ·{" "}
                        {oldVals.status
                          ? `${capitalizeLabel(String(oldVals.status))} → `
                          : ""}
                        {capitalizeLabel(String(newVals.status ?? ""))}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Hours & Notes Modal */}
      <Modal
        open={Boolean(noteModal)}
        onClose={() => setNoteModal(null)}
        title={`Attendance Details · ${noteModal?.workerName ?? ""}`}
        description={`${noteModal?.shiftName ?? ""} on ${formatDate(
          selectedDate
        )}`}
      >
        {noteModal && (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Status
              </label>
              <select
                value={noteModal.status}
                onChange={(e) =>
                  setNoteModal({
                    ...noteModal,
                    status: e.target.value as AttendanceStatus,
                  })
                }
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              >
                <option value="present">Present</option>
                <option value="half_day">Half-Day</option>
                <option value="leave">Leave</option>
                <option value="absent">Absent</option>
                <option value="pending">Unmarked / Pending</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Approved Hours Worked (used for hourly workers)
              </label>
              <input
                type="number"
                step="0.25"
                min="0"
                max="24"
                value={noteModal.hours}
                onChange={(e) =>
                  setNoteModal({
                    ...noteModal,
                    hours: Number(e.target.value) || 0,
                  })
                }
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Notes
              </label>
              <textarea
                rows={2}
                value={noteModal.notes}
                onChange={(e) =>
                  setNoteModal({ ...noteModal, notes: e.target.value })
                }
                placeholder="Optional note (e.g. came 30 mins early, extra cleaning)"
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setNoteModal(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={async () => {
                  const w = workers.find((i) => i.id === noteModal.workerId);
                  const s = shifts.find((i) => i.id === noteModal.shiftId);
                  if (w && s) {
                    await markAttendance(
                      w,
                      s,
                      noteModal.status,
                      noteModal.hours,
                      noteModal.notes
                    );
                  }
                  setNoteModal(null);
                }}
              >
                Save Attendance
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Extra Shift Entry Modal */}
      <Modal
        open={extraShiftModal}
        onClose={() => setExtraShiftModal(false)}
        title="Add Shift Entry for Date"
        description={`Allow a worker to log an additional shift on ${formatDate(
          selectedDate
        )}.`}
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Worker
            </label>
            <select
              value={extraWorkerId}
              onChange={(e) => setExtraWorkerId(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            >
              {activeWorkers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.full_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Shift
            </label>
            <select
              value={extraShiftId}
              onChange={(e) => setExtraShiftId(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            >
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shift_name} ({formatTime(s.start_time)} –{" "}
                  {formatTime(s.end_time)})
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setExtraShiftModal(false)}
            >
              Cancel
            </Button>
            <Button type="button" onClick={handleAddExtraShift}>
              Add Entry
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
