import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Phone,
  MapPin,
  Calendar,
  Clock,
  IndianRupee,
} from "lucide-react";
import { getServerSessionContext } from "@/lib/household";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { SetupNotice } from "@/components/ui/SetupNotice";
import {
  formatCurrency,
  formatDate,
  formatTime,
  capitalizeLabel,
} from "@/lib/format";
import type {
  AdvanceRecord,
  AttendanceRecord,
  SalaryRecord,
  Worker,
  WorkerShift,
} from "@/types/database";

export default async function WorkerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getServerSessionContext();
  if (!session.configured) return <SetupNotice />;

  const household = session.activeHousehold;
  const supabase = await createServerSupabaseClient();
  if (!household || !supabase) return null;

  const [workerRes, shiftsRes, attendanceRes, salariesRes, advancesRes] =
    await Promise.all([
      supabase
        .from("workers")
        .select("*")
        .eq("id", id)
        .eq("household_id", household.id)
        .maybeSingle(),
      supabase
        .from("worker_shifts")
        .select("*, shift:shifts(*)")
        .eq("worker_id", id)
        .eq("household_id", household.id),
      supabase
        .from("attendance")
        .select("*, shift:shifts(shift_name)")
        .eq("worker_id", id)
        .eq("household_id", household.id)
        .order("attendance_date", { ascending: false })
        .limit(15),
      supabase
        .from("salary_records")
        .select("*")
        .eq("worker_id", id)
        .eq("household_id", household.id)
        .order("period_end", { ascending: false })
        .limit(12),
      supabase
        .from("advances")
        .select("*")
        .eq("worker_id", id)
        .eq("household_id", household.id)
        .order("payment_date", { ascending: false })
        .limit(12),
    ]);

  const worker = workerRes.data as Worker | null;
  if (!worker) notFound();

  const workerShifts = (shiftsRes.data ?? []) as WorkerShift[];
  const attendance = (attendanceRes.data ?? []) as AttendanceRecord[];
  const salaries = (salariesRes.data ?? []) as SalaryRecord[];
  const advances = (advancesRes.data ?? []) as AdvanceRecord[];

  const currency = household.currency || "INR";

  const rateText =
    worker.employment_type === "daily"
      ? `${formatCurrency(worker.daily_wage, currency)} / day`
      : worker.employment_type === "hourly"
      ? `${formatCurrency(worker.hourly_wage, currency)} / hour`
      : `${formatCurrency(worker.monthly_wage, currency)} / month`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/workers"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#121c18] dark:text-slate-300"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {worker.full_name}
              </h1>
              <Badge tone={worker.status === "active" ? "emerald" : "slate"}>
                {capitalizeLabel(worker.status)}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {capitalizeLabel(worker.category)} ·{" "}
              {capitalizeLabel(worker.employment_type)} Payroll
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <Link
            href="/attendance"
            className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#121c18] dark:text-slate-200"
          >
            Mark Attendance
          </Link>
          <Link
            href="/payroll"
            className="inline-flex h-9 items-center rounded-xl bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            Calculate Salary
          </Link>
        </div>
      </div>

      {/* Profile Overview Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Contact &amp; Joining
          </p>
          <div className="mt-3 space-y-2.5 text-sm">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <Phone className="h-4 w-4 text-slate-400" />
              <span>{worker.phone || "No phone provided"}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <MapPin className="h-4 w-4 text-slate-400" />
              <span>{worker.address || "No address provided"}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <Calendar className="h-4 w-4 text-slate-400" />
              <span>Joined {formatDate(worker.joining_date)}</span>
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Wage Configuration
          </p>
          <div className="mt-3 flex items-center gap-2">
            <IndianRupee className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
            <span className="text-xl font-bold text-slate-900 dark:text-white">
              {rateText}
            </span>
          </div>
          {worker.notes && (
            <p className="mt-3 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-600 dark:bg-[#0e1714] dark:text-slate-300">
              {worker.notes}
            </p>
          )}
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Assigned Shifts
          </p>
          <div className="mt-3 space-y-2">
            {workerShifts.length === 0 ? (
              <p className="text-xs text-slate-500">
                No shifts assigned yet. Assign shifts in Shifts or Edit Worker.
              </p>
            ) : (
              workerShifts.map((ws) => (
                <div
                  key={ws.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-xs dark:border-emerald-950/60"
                >
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {ws.shift?.shift_name ?? "Shift"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Clock className="h-3 w-3" />
                    {formatTime(ws.shift?.start_time)} –{" "}
                    {formatTime(ws.shift?.end_time)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Attendance & Salary History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Recent Attendance"
            description="Last 15 shift records"
          />
          <div className="divide-y divide-slate-100 dark:divide-emerald-950/40">
            {attendance.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No attendance logs recorded yet.
              </p>
            ) : (
              attendance.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center justify-between px-5 py-3 text-xs"
                >
                  <div>
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {formatDate(att.attendance_date)} ·{" "}
                      {att.shift?.shift_name ?? "Shift"}
                    </p>
                    {att.notes && (
                      <p className="text-slate-500">{att.notes}</p>
                    )}
                  </div>
                  <Badge
                    tone={
                      att.status === "present"
                        ? "emerald"
                        : att.status === "half_day"
                        ? "amber"
                        : att.status === "absent"
                        ? "red"
                        : att.status === "leave"
                        ? "blue"
                        : "neutral"
                    }
                  >
                    {capitalizeLabel(att.status)}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Salary &amp; Advance History"
            description="Payroll runs and unallocated advances"
          />
          <div className="divide-y divide-slate-100 dark:divide-emerald-950/40">
            {salaries.length === 0 && advances.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No salary records or advances recorded yet.
              </p>
            ) : (
              <>
                {salaries.map((sal) => (
                  <div
                    key={sal.id}
                    className="flex items-center justify-between px-5 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        Payroll: {formatDate(sal.period_start, "dd MMM")} –{" "}
                        {formatDate(sal.period_end, "dd MMM yyyy")}
                      </p>
                      <p className="text-slate-500">
                        Earned {formatCurrency(sal.earned_salary, currency)} ·
                        Advances {formatCurrency(sal.total_advances, currency)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {formatCurrency(sal.total_payable, currency)}
                      </p>
                      <Badge
                        tone={
                          sal.payment_status === "fully_paid"
                            ? "emerald"
                            : sal.payment_status === "partially_paid"
                            ? "amber"
                            : "slate"
                        }
                      >
                        {capitalizeLabel(sal.payment_status)}
                      </Badge>
                    </div>
                  </div>
                ))}
                {advances.map((adv) => (
                  <div
                    key={adv.id}
                    className="flex items-center justify-between bg-amber-50/30 px-5 py-3 text-xs dark:bg-amber-950/10"
                  >
                    <div>
                      <p className="font-medium text-amber-900 dark:text-amber-200">
                        Advance ({capitalizeLabel(adv.payment_method)})
                      </p>
                      <p className="text-slate-500">
                        {formatDate(adv.payment_date)}
                        {adv.salary_record_id
                          ? " · Deducted in payroll"
                          : " · Pending deduction"}
                      </p>
                    </div>
                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                      {formatCurrency(adv.amount, currency)}
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
