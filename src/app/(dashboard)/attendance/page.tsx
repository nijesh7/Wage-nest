import { format, startOfMonth, subMonths } from "date-fns";
import { getServerSessionContext } from "@/lib/household";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { AttendanceClient } from "@/components/attendance/AttendanceClient";
import { SetupNotice } from "@/components/ui/SetupNotice";
import type {
  AttendanceRecord,
  AuditLog,
  Shift,
  Worker,
  WorkerShift,
} from "@/types/database";

export default async function AttendancePage() {
  const session = await getServerSessionContext();
  if (!session.configured) return <SetupNotice />;

  const household = session.activeHousehold;
  const supabase = await createServerSupabaseClient();
  if (!household || !supabase) return null;

  const today = new Date();
  const todayStr = format(today, "yyyy-MM-dd");
  const rangeStart = format(startOfMonth(subMonths(today, 2)), "yyyy-MM-dd");

  const [workersRes, shiftsRes, workerShiftsRes, attendanceRes, auditRes] =
    await Promise.all([
      supabase
        .from("workers")
        .select("*")
        .eq("household_id", household.id)
        .order("full_name", { ascending: true }),
      supabase
        .from("shifts")
        .select("*")
        .eq("household_id", household.id)
        .order("start_time", { ascending: true }),
      supabase
        .from("worker_shifts")
        .select("*")
        .eq("household_id", household.id),
      supabase
        .from("attendance")
        .select("*, worker:workers(*), shift:shifts(*)")
        .eq("household_id", household.id)
        .gte("attendance_date", rangeStart)
        .order("attendance_date", { ascending: false }),
      supabase
        .from("audit_logs")
        .select("*")
        .eq("household_id", household.id)
        .eq("entity_type", "attendance")
        .order("created_at", { ascending: false })
        .limit(40),
    ]);

  return (
    <AttendanceClient
      workers={(workersRes.data ?? []) as Worker[]}
      shifts={(shiftsRes.data ?? []) as Shift[]}
      workerShifts={(workerShiftsRes.data ?? []) as WorkerShift[]}
      initialAttendance={(attendanceRes.data ?? []) as AttendanceRecord[]}
      initialAuditLogs={(auditRes.data ?? []) as AuditLog[]}
      todayStr={todayStr}
    />
  );
}
