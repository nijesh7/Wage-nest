"use client";

import React, { useMemo, useState } from "react";
import { format, startOfMonth, endOfMonth } from "date-fns";
import {
  Download,
  Printer,
  Search,
  BarChart3,
} from "lucide-react";
import {
  buildCsvContent,
  capitalizeLabel,
  formatCurrency,
  formatDate,
} from "@/lib/format";
import { useHousehold } from "@/components/providers/HouseholdProvider";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import type {
  AdvanceRecord,
  AttendanceRecord,
  SalaryPayment,
  SalaryRecord,
  Worker,
} from "@/types/database";

type ReportType =
  | "salary"
  | "pending"
  | "attendance"
  | "advances"
  | "payments";

export function ReportsClient({
  workers,
  attendance,
  salaryRecords,
  advances,
  payments,
}: {
  workers: Worker[];
  attendance: AttendanceRecord[];
  salaryRecords: SalaryRecord[];
  advances: AdvanceRecord[];
  payments: SalaryPayment[];
}) {
  const { activeHousehold } = useHousehold();
  const today = new Date();

  const [reportType, setReportType] = useState<ReportType>("salary");
  const [monthFilter, setMonthFilter] = useState(format(today, "yyyy-MM"));
  const [dateFrom, setDateFrom] = useState(
    format(startOfMonth(today), "yyyy-MM-dd")
  );
  const [dateTo, setDateTo] = useState(
    format(endOfMonth(today), "yyyy-MM-dd")
  );
  const [workerFilter, setWorkerFilter] = useState("all");
  const [search, setSearch] = useState("");

  const currency = activeHousehold?.currency || "INR";

  const handleMonthChange = (val: string) => {
    setMonthFilter(val);
    if (val) {
      const base = new Date(`${val}-01T00:00:00`);
      setDateFrom(format(startOfMonth(base), "yyyy-MM-dd"));
      setDateTo(format(endOfMonth(base), "yyyy-MM-dd"));
    }
  };

  const workerNameOf = (workerId: string, embedded?: Worker) =>
    embedded?.full_name ??
    workers.find((w) => w.id === workerId)?.full_name ??
    "Worker";

  // Filtered datasets
  const filteredSalaries = useMemo(() => {
    return salaryRecords.filter((r) => {
      if (workerFilter !== "all" && r.worker_id !== workerFilter) return false;
      if (r.period_end < dateFrom || r.period_start > dateTo) return false;
      if (reportType === "pending" && r.payment_status === "fully_paid")
        return false;
      const name = workerNameOf(r.worker_id, r.worker);
      return !search.trim() || name.toLowerCase().includes(search.toLowerCase());
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [salaryRecords, workerFilter, dateFrom, dateTo, reportType, search]);

  const workerAttendanceSummary = useMemo(() => {
    const filteredAtt = attendance.filter((a) => {
      if (workerFilter !== "all" && a.worker_id !== workerFilter) return false;
      if (a.attendance_date < dateFrom || a.attendance_date > dateTo)
        return false;
      return true;
    });

    const targetWorkers = workers.filter((w) => {
      if (workerFilter !== "all" && w.id !== workerFilter) return false;
      return (
        !search.trim() ||
        w.full_name.toLowerCase().includes(search.toLowerCase())
      );
    });

    return targetWorkers.map((w) => {
      const rows = filteredAtt.filter((a) => a.worker_id === w.id);
      return {
        worker: w,
        present: rows.filter((r) => r.status === "present").length,
        halfDay: rows.filter((r) => r.status === "half_day").length,
        leave: rows.filter((r) => r.status === "leave").length,
        absent: rows.filter((r) => r.status === "absent").length,
        hours: rows.reduce(
          (sum, r) =>
            r.status === "present" || r.status === "half_day"
              ? sum + Number(r.hours_worked || 0)
              : sum,
          0
        ),
      };
    });
  }, [attendance, workers, workerFilter, dateFrom, dateTo, search]);

  const filteredAdvances = useMemo(() => {
    return advances.filter((a) => {
      if (workerFilter !== "all" && a.worker_id !== workerFilter) return false;
      if (a.payment_date < dateFrom || a.payment_date > dateTo) return false;
      const name = workerNameOf(a.worker_id, a.worker);
      return !search.trim() || name.toLowerCase().includes(search.toLowerCase());
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [advances, workerFilter, dateFrom, dateTo, search]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (workerFilter !== "all" && p.worker_id !== workerFilter) return false;
      if (p.payment_date < dateFrom || p.payment_date > dateTo) return false;
      const name = workerNameOf(p.worker_id, p.worker);
      return !search.trim() || name.toLowerCase().includes(search.toLowerCase());
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payments, workerFilter, dateFrom, dateTo, search]);

  // Household Workforce Expense Totals for the selected range
  const totalSalaryExpense = filteredSalaries.reduce(
    (sum, s) => sum + Number(s.total_payable || 0),
    0
  );
  const totalAdvancesExpense = filteredAdvances.reduce(
    (sum, a) => sum + Number(a.amount || 0),
    0
  );
  const totalSettledPayments = filteredPayments.reduce(
    (sum, p) => sum + Number(p.amount || 0),
    0
  );
  const totalPendingBalance = salaryRecords
    .filter((s) => s.payment_status !== "fully_paid")
    .reduce((sum, s) => sum + Number(s.remaining_balance || 0), 0);

  const exportCsv = () => {
    let csv = "";
    const filename = `wagenest-${reportType}-${dateFrom}-to-${dateTo}.csv`;

    if (reportType === "salary" || reportType === "pending") {
      csv = buildCsvContent(
        [
          "Worker",
          "Period Start",
          "Period End",
          "Present Days",
          "Half Days",
          "Earned Salary",
          "Advances Deducted",
          "Other Deductions",
          "Additional Payments",
          "Total Payable",
          "Amount Paid",
          "Remaining Balance",
          "Status",
        ],
        filteredSalaries.map((r) => [
          workerNameOf(r.worker_id, r.worker),
          r.period_start,
          r.period_end,
          r.total_present_days,
          r.total_half_days,
          r.earned_salary,
          r.total_advances,
          r.deductions,
          r.additional_payments,
          r.total_payable,
          r.amount_paid,
          r.remaining_balance,
          capitalizeLabel(r.payment_status),
        ])
      );
    } else if (reportType === "attendance") {
      csv = buildCsvContent(
        ["Worker", "Category", "Present", "Half Day", "Leave", "Absent", "Hours Worked"],
        workerAttendanceSummary.map((row) => [
          row.worker.full_name,
          capitalizeLabel(row.worker.category),
          row.present,
          row.halfDay,
          row.leave,
          row.absent,
          row.hours,
        ])
      );
    } else if (reportType === "advances") {
      csv = buildCsvContent(
        ["Date", "Worker", "Amount", "Method", "Status", "Notes"],
        filteredAdvances.map((a) => [
          a.payment_date,
          workerNameOf(a.worker_id, a.worker),
          a.amount,
          capitalizeLabel(a.payment_method),
          a.salary_record_id ? "Deducted" : "Pending Deduction",
          a.notes ?? "",
        ])
      );
    } else {
      csv = buildCsvContent(
        ["Date", "Worker", "Amount Paid", "Method", "Reference", "Notes"],
        filteredPayments.map((p) => [
          p.payment_date,
          workerNameOf(p.worker_id, p.worker),
          p.amount,
          capitalizeLabel(p.payment_method),
          p.reference ?? "",
          p.notes ?? "",
        ])
      );
    }

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Monthly Reports
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Generate attendance, salary, advance, and expense reports with CSV
            export and print support.
          </p>
        </div>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            icon={<Printer className="h-4 w-4" />}
            onClick={() => window.print()}
          >
            Print Report
          </Button>
          <Button
            type="button"
            icon={<Download className="h-4 w-4" />}
            onClick={exportCsv}
          >
            Export CSV
          </Button>
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden border-b border-slate-300 pb-3 print:block">
        <h2 className="text-xl font-bold">
          WageNest Report — {activeHousehold?.household_name}
        </h2>
        <p className="text-xs text-slate-600">
          Period: {formatDate(dateFrom)} to {formatDate(dateTo)}
        </p>
      </div>

      {/* Expense Summary */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-slate-500">Period Net Salaries</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
            {formatCurrency(totalSalaryExpense, currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Period Advances</p>
          <p className="mt-1 text-xl font-bold text-amber-700 dark:text-amber-300">
            {formatCurrency(totalAdvancesExpense, currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Period Salary Paid</p>
          <p className="mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(totalSettledPayments, currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Total Pending Balance</p>
          <p className="mt-1 text-xl font-bold text-red-700 dark:text-red-400">
            {formatCurrency(totalPendingBalance, currency)}
          </p>
        </Card>
      </div>

      {/* Report Type Tabs + Filters */}
      <Card className="space-y-4 p-4 print:hidden">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "salary", label: "Monthly Salary Report" },
              { id: "pending", label: "Pending Salaries" },
              { id: "attendance", label: "Worker-wise Attendance" },
              { id: "advances", label: "Advance Report" },
              { id: "payments", label: "Salary Payment History" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setReportType(t.id)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
                reportType === t.id
                  ? "bg-emerald-700 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0b1210] dark:text-slate-200"
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              Month Quick Select
            </label>
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => handleMonthChange(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              From Date
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              To Date
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              Worker
            </label>
            <select
              value={workerFilter}
              onChange={(e) => setWorkerFilter(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            >
              <option value="all">All Workers</option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.full_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Worker name..."
                className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs outline-none dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Report Data Table */}
      <Card className="overflow-hidden">
        <CardHeader
          title={
            reportType === "salary"
              ? "Monthly Salary Report"
              : reportType === "pending"
              ? "Pending Salary Report"
              : reportType === "attendance"
              ? "Worker-wise Attendance Report"
              : reportType === "advances"
              ? "Advance Payment Report"
              : "Salary Payment History"
          }
          description={`${formatDate(dateFrom)} – ${formatDate(dateTo)}`}
        />
        <div className="overflow-x-auto">
          {(reportType === "salary" || reportType === "pending") && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/70 dark:border-emerald-950/50 dark:bg-[#0e1714]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Worker</th>
                  <th className="px-4 py-3 font-semibold">Period</th>
                  <th className="px-4 py-3 font-semibold">Earned</th>
                  <th className="px-4 py-3 font-semibold">Advances</th>
                  <th className="px-4 py-3 font-semibold">Payable</th>
                  <th className="px-4 py-3 font-semibold">Paid</th>
                  <th className="px-4 py-3 font-semibold">Remaining</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/40">
                {filteredSalaries.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      No salary records in this filter.
                    </td>
                  </tr>
                ) : (
                  filteredSalaries.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-semibold">
                        {workerNameOf(r.worker_id, r.worker)}
                      </td>
                      <td className="px-4 py-3">
                        {formatDate(r.period_start, "dd MMM")} –{" "}
                        {formatDate(r.period_end, "dd MMM yyyy")}
                      </td>
                      <td className="px-4 py-3">
                        {formatCurrency(r.earned_salary, currency)}
                      </td>
                      <td className="px-4 py-3 text-amber-700 dark:text-amber-300">
                        {formatCurrency(r.total_advances, currency)}
                      </td>
                      <td className="px-4 py-3 font-bold">
                        {formatCurrency(r.total_payable, currency)}
                      </td>
                      <td className="px-4 py-3 text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(r.amount_paid, currency)}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {formatCurrency(r.remaining_balance, currency)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            r.payment_status === "fully_paid"
                              ? "emerald"
                              : r.payment_status === "partially_paid"
                              ? "amber"
                              : "slate"
                          }
                        >
                          {capitalizeLabel(r.payment_status)}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {reportType === "attendance" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/70 dark:border-emerald-950/50 dark:bg-[#0e1714]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Worker</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Present</th>
                  <th className="px-4 py-3 font-semibold">Half Day</th>
                  <th className="px-4 py-3 font-semibold">Leave</th>
                  <th className="px-4 py-3 font-semibold">Absent</th>
                  <th className="px-4 py-3 font-semibold">Hours Worked</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/40">
                {workerAttendanceSummary.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      No worker attendance records found.
                    </td>
                  </tr>
                ) : (
                  workerAttendanceSummary.map((row) => (
                    <tr key={row.worker.id}>
                      <td className="px-4 py-3 font-semibold">
                        {row.worker.full_name}
                      </td>
                      <td className="px-4 py-3">
                        {capitalizeLabel(row.worker.category)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-emerald-700 dark:text-emerald-400">
                        {row.present}
                      </td>
                      <td className="px-4 py-3 font-semibold text-amber-700 dark:text-amber-300">
                        {row.halfDay}
                      </td>
                      <td className="px-4 py-3">{row.leave}</td>
                      <td className="px-4 py-3 text-red-600">{row.absent}</td>
                      <td className="px-4 py-3">{row.hours} hrs</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {reportType === "advances" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/70 dark:border-emerald-950/50 dark:bg-[#0e1714]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Worker</th>
                  <th className="px-4 py-3 font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Method</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/40">
                {filteredAdvances.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      No advances recorded in this period.
                    </td>
                  </tr>
                ) : (
                  filteredAdvances.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3">
                        {formatDate(a.payment_date)}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {workerNameOf(a.worker_id, a.worker)}
                      </td>
                      <td className="px-4 py-3 font-bold text-amber-700 dark:text-amber-300">
                        {formatCurrency(a.amount, currency)}
                      </td>
                      <td className="px-4 py-3">
                        {capitalizeLabel(a.payment_method)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={a.salary_record_id ? "emerald" : "amber"}>
                          {a.salary_record_id ? "Deducted" : "Pending"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {a.notes || "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {reportType === "payments" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/70 dark:border-emerald-950/50 dark:bg-[#0e1714]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Worker</th>
                  <th className="px-4 py-3 font-semibold">Amount Paid</th>
                  <th className="px-4 py-3 font-semibold">Method</th>
                  <th className="px-4 py-3 font-semibold">Reference</th>
                  <th className="px-4 py-3 font-semibold">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/40">
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      No salary payments recorded in this period.
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3">
                        {formatDate(p.payment_date)}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {workerNameOf(p.worker_id, p.worker)}
                      </td>
                      <td className="px-4 py-3 font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(p.amount, currency)}
                      </td>
                      <td className="px-4 py-3">
                        {capitalizeLabel(p.payment_method)}
                      </td>
                      <td className="px-4 py-3">{p.reference || "—"}</td>
                      <td className="px-4 py-3 text-slate-500">
                        {p.notes || "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
}
