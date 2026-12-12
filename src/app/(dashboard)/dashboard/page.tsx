import Link from "next/link";
import {
  format,
  startOfMonth,
  endOfMonth,
  subMonths,
  subDays,
} from "date-fns";
import {
  Users,
  UserCheck,
  UserX,
  IndianRupee,
  HandCoins,
  Clock,
  Plus,
  CalendarCheck2,
  Calculator,
  CreditCard,
  ArrowUpRight,
} from "lucide-react";
import { getServerSessionContext } from "@/lib/household";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { SetupNotice } from "@/components/ui/SetupNotice";
import {
  formatCurrency,
  formatDate,
  capitalizeLabel,
} from "@/lib/format";
import {
  MonthlySalaryExpenseChart,
  AttendanceOverviewChart,
  type MonthlyExpensePoint,
  type AttendanceTrendPoint,
} from "@/components/dashboard/OverviewCharts";
import type {
  Worker,
  AttendanceRecord,
  SalaryRecord,
  AdvanceRecord,
  SalaryPayment,
} from "@/types/database";

export default async function DashboardOverviewPage() {
  const session = await getServerSessionContext();
  if (!session.configured) {
    return <SetupNotice />;
  }

  const household = session.activeHousehold;
  const supabase = await createServerSupabaseClient();

  if (!household || !supabase) {
    return null;
  }

  const today = new Date();
  const todayStr = format(today, "yyyy-MM-dd");
  const monthStartStr = format(startOfMonth(today), "yyyy-MM-dd");
  const monthEndStr = format(endOfMonth(today), "yyyy-MM-dd");
  const sixMonthsAgoStr = format(
    startOfMonth(subMonths(today, 5)),
    "yyyy-MM-dd"
  );
  const sevenDaysAgoStr = format(subDays(today, 6), "yyyy-MM-dd");

  const [
    workersRes,
    todayAttRes,
    recentAttRes,
    weekAttRes,
    salaryRes,
    advancesRes,
    paymentsRes,
  ] = await Promise.all([
    supabase
      .from("workers")
      .select("*")
      .eq("household_id", household.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("attendance")
      .select("*, worker:workers(full_name), shift:shifts(shift_name)")
      .eq("household_id", household.id)
      .eq("attendance_date", todayStr),
    supabase
      .from("attendance")
      .select("*, worker:workers(full_name), shift:shifts(shift_name)")
      .eq("household_id", household.id)
      .neq("status", "pending")
      .order("updated_at", { ascending: false })
      .limit(6),
    supabase
      .from("attendance")
      .select("attendance_date, status")
      .eq("household_id", household.id)
      .gte("attendance_date", sevenDaysAgoStr)
      .lte("attendance_date", todayStr),
    supabase
      .from("salary_records")
      .select("*, worker:workers(full_name, category)")
      .eq("household_id", household.id)
      .gte("period_start", sixMonthsAgoStr)
      .order("period_start", { ascending: false }),
    supabase
      .from("advances")
      .select("*, worker:workers(full_name)")
      .eq("household_id", household.id)
      .order("payment_date", { ascending: false })
      .limit(20),
    supabase
      .from("salary_payments")
      .select("*, worker:workers(full_name)")
      .eq("household_id", household.id)
      .order("payment_date", { ascending: false })
      .limit(20),
  ]);

  const workers = (workersRes.data ?? []) as Worker[];
  const todayAttendance = (todayAttRes.data ?? []) as AttendanceRecord[];
  const recentAttendance = (recentAttRes.data ?? []) as AttendanceRecord[];
  const weekAttendance = (weekAttRes.data ?? []) as Array<{
    attendance_date: string;
    status: string;
  }>;
  const salaryRecords = (salaryRes.data ?? []) as SalaryRecord[];
  const advances = (advancesRes.data ?? []) as AdvanceRecord[];
  const salaryPayments = (paymentsRes.data ?? []) as SalaryPayment[];

  const activeWorkers = workers.filter((w) => w.status === "active");
  const presentWorkerIds = new Set(
    todayAttendance
      .filter((a) => a.status === "present" || a.status === "half_day")
      .map((a) => a.worker_id)
  );
  const absentWorkerIds = new Set(
    todayAttendance
      .filter((a) => a.status === "absent")
      .map((a) => a.worker_id)
  );

  const currentMonthSalaries = salaryRecords.filter(
    (s) => s.period_start >= monthStartStr && s.period_start <= monthEndStr
  );

  const totalSalaryExpenseMonth = currentMonthSalaries.reduce(
    (sum, r) => sum + Number(r.total_payable || 0),
    0
  );

  const currentMonthAdvances = advances.filter(
    (a) => a.payment_date >= monthStartStr && a.payment_date <= monthEndStr
  );
  const totalAdvancePaymentsMonth = currentMonthAdvances.reduce(
    (sum, a) => sum + Number(a.amount || 0),
    0
  );

  const pendingSalaryAmount = salaryRecords
    .filter((s) => s.payment_status !== "fully_paid")
    .reduce((sum, s) => sum + Number(s.remaining_balance || 0), 0);

  // Build 6-month salary chart data
  const monthlyChartData: MonthlyExpensePoint[] = [];
  for (let i = 5; i >= 0; i--) {
    const mDate = subMonths(today, i);
    const key = format(mDate, "yyyy-MM");
    const label = format(mDate, "MMM yy");
    const monthRows = salaryRecords.filter((s) =>
      s.period_start.startsWith(key)
    );
    monthlyChartData.push({
      month: label,
      earned: monthRows.reduce((acc, r) => acc + Number(r.total_payable || 0), 0),
      paid: monthRows.reduce((acc, r) => acc + Number(r.amount_paid || 0), 0),
    });
  }

  // Build 7-day attendance trend
  const attendanceTrend: AttendanceTrendPoint[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = subDays(today, i);
    const dStr = format(d, "yyyy-MM-dd");
    const dayRows = weekAttendance.filter((a) => a.attendance_date === dStr);
    attendanceTrend.push({
      day: format(d, "dd MMM"),
      present: dayRows.filter((a) => a.status === "present").length,
      halfDay: dayRows.filter((a) => a.status === "half_day").length,
      leave: dayRows.filter((a) => a.status === "leave").length,
      absent: dayRows.filter((a) => a.status === "absent").length,
    });
  }

  // Combine recent financial transactions
  const recentTransactions = [
    ...advances.map((a) => ({
      id: `adv-${a.id}`,
      type: "Advance" as const,
      workerName: a.worker?.full_name ?? "Worker",
      amount: Number(a.amount),
      date: a.payment_date,
      method: a.payment_method,
    })),
    ...salaryPayments.map((p) => ({
      id: `pay-${p.id}`,
      type: "Salary Payment" as const,
      workerName: p.worker?.full_name ?? "Worker",
      amount: Number(p.amount),
      date: p.payment_date,
      method: p.payment_method,
    })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  const currency = household.currency || "INR";

  const statCards = [
    {
      label: "Active Workers",
      value: String(activeWorkers.length),
      sub: `${workers.length} total registered`,
      icon: Users,
      tone: "text-emerald-700 bg-emerald-50 dark:bg-emerald-950/70 dark:text-emerald-300",
    },
    {
      label: "Present Today",
      value: String(presentWorkerIds.size),
      sub: format(today, "dd MMM yyyy"),
      icon: UserCheck,
      tone: "text-emerald-700 bg-emerald-50 dark:bg-emerald-950/70 dark:text-emerald-300",
    },
    {
      label: "Absent Today",
      value: String(absentWorkerIds.size),
      sub: "Marked absent today",
      icon: UserX,
      tone: "text-red-700 bg-red-50 dark:bg-red-950/60 dark:text-red-300",
    },
    {
      label: "Month Salary Expense",
      value: formatCurrency(totalSalaryExpenseMonth, currency),
      sub: format(today, "MMMM yyyy"),
      icon: IndianRupee,
      tone: "text-emerald-700 bg-emerald-50 dark:bg-emerald-950/70 dark:text-emerald-300",
    },
    {
      label: "Month Advances",
      value: formatCurrency(totalAdvancePaymentsMonth, currency),
      sub: `${currentMonthAdvances.length} advances this month`,
      icon: HandCoins,
      tone: "text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300",
    },
    {
      label: "Pending Salaries",
      value: formatCurrency(pendingSalaryAmount, currency),
      sub: "Unpaid balance across periods",
      icon: Clock,
      tone: "text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Quick Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Household Overview
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Live attendance, workforce activity, and payroll status for{" "}
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {household.household_name}
            </span>
            .
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/workers?action=add"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-800"
          >
            <Plus className="h-3.5 w-3.5" /> Add Worker
          </Link>
          <Link
            href="/attendance"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131d19] dark:text-slate-200"
          >
            <CalendarCheck2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
            Mark Attendance
          </Link>
          <Link
            href="/payroll"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131d19] dark:text-slate-200"
          >
            <Calculator className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
            Calculate Salary
          </Link>
          <Link
            href="/payments"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131d19] dark:text-slate-200"
          >
            <CreditCard className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
            Record Payment
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {stat.label}
                  </p>
                  <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {stat.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {stat.sub}
                  </p>
                </div>
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${stat.tone}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Monthly Salary Expense"
            description="Payable salary vs amount paid over the last 6 months"
          />
          <div className="p-5">
            <MonthlySalaryExpenseChart
              data={monthlyChartData}
              currency={currency}
            />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Attendance Overview"
            description="7-day shift attendance breakdown across your household"
          />
          <div className="p-5">
            <AttendanceOverviewChart data={attendanceTrend} />
          </div>
        </Card>
      </div>

      {/* Worker-wise Salary Summary & Recent Transactions */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Worker-wise Salary Summary"
            description="Latest generated payroll records"
            action={
              <Link
                href="/payroll"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
              >
                Manage Payroll <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="overflow-x-auto">
            {salaryRecords.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-slate-500">
                No salary records calculated yet. Head to{" "}
                <Link
                  href="/payroll"
                  className="font-semibold text-emerald-700 underline"
                >
                  Salary &amp; Payroll
                </Link>{" "}
                to run your first calculation.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-slate-500 dark:border-emerald-950/50 dark:bg-[#0e1714] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Worker</th>
                    <th className="px-4 py-3 font-semibold">Period</th>
                    <th className="px-4 py-3 font-semibold">Payable</th>
                    <th className="px-4 py-3 font-semibold">Remaining</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/40">
                  {salaryRecords.slice(0, 6).map((rec) => (
                    <tr key={rec.id}>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                        {rec.worker?.full_name ?? "Worker"}
                      </td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                        {formatDate(rec.period_start, "dd MMM")} –{" "}
                        {formatDate(rec.period_end, "dd MMM")}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {formatCurrency(rec.total_payable, currency)}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {formatCurrency(rec.remaining_balance, currency)}
                      </td>
                      <td className="px-4 py-3">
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
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Recent Transactions"
            description="Latest advances and salary settlements"
            action={
              <Link
                href="/payments"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
              >
                View All <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="divide-y divide-slate-100 dark:divide-emerald-950/40">
            {recentTransactions.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-slate-500">
                No advances or salary payments recorded yet.
              </div>
            ) : (
              recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between px-5 py-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {tx.workerName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {tx.type} · {capitalizeLabel(tx.method)} ·{" "}
                      {formatDate(tx.date)}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-semibold ${
                      tx.type === "Advance"
                        ? "text-amber-700 dark:text-amber-300"
                        : "text-emerald-700 dark:text-emerald-400"
                    }`}
                  >
                    {formatCurrency(tx.amount, currency)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Recently Added Workers & Recent Attendance Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Recently Added Workers"
            description="Quick access to your household staff"
            action={
              <Link
                href="/workers"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
              >
                View Workers <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="divide-y divide-slate-100 dark:divide-emerald-950/40">
            {workers.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-slate-500">
                No workers added yet. Add your first caretaker, cook, or driver.
              </div>
            ) : (
              workers.slice(0, 5).map((w) => (
                <Link
                  key={w.id}
                  href={`/workers/${w.id}`}
                  className="flex items-center justify-between px-5 py-3.5 transition hover:bg-slate-50 dark:hover:bg-slate-800/30"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {w.full_name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {capitalizeLabel(w.category)} · Joined{" "}
                      {formatDate(w.joining_date)}
                    </p>
                  </div>
                  <Badge tone={w.status === "active" ? "emerald" : "slate"}>
                    {capitalizeLabel(w.status)}
                  </Badge>
                </Link>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Recent Attendance Activity"
            description="Latest marked shifts"
            action={
              <Link
                href="/attendance"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
              >
                Attendance Log <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="divide-y divide-slate-100 dark:divide-emerald-950/40">
            {recentAttendance.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-slate-500">
                No attendance marked yet.
              </div>
            ) : (
              recentAttendance.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center justify-between px-5 py-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {att.worker?.full_name ?? "Worker"}{" "}
                      <span className="text-xs font-normal text-slate-500">
                        · {att.shift?.shift_name ?? "Shift"}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(att.attendance_date)}
                    </p>
                  </div>
                  <Badge
                    tone={
                      att.status === "present"
                        ? "emerald"
                        : att.status === "half_day"
                        ? "amber"
                        : att.status === "absent"
                        ? "red"
                        : "blue"
                    }
                  >
                    {capitalizeLabel(att.status)}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
