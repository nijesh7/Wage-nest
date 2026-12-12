import { getServerSessionContext } from "@/lib/household";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ReportsClient } from "@/components/reports/ReportsClient";
import { SetupNotice } from "@/components/ui/SetupNotice";
import type {
  AdvanceRecord,
  AttendanceRecord,
  SalaryPayment,
  SalaryRecord,
  Worker,
} from "@/types/database";

export default async function ReportsPage() {
  const session = await getServerSessionContext();
  if (!session.configured) return <SetupNotice />;

  const household = session.activeHousehold;
  const supabase = await createServerSupabaseClient();
  if (!household || !supabase) return null;

  const [workersRes, attendanceRes, salaryRes, advancesRes, paymentsRes] =
    await Promise.all([
      supabase
        .from("workers")
        .select("*")
        .eq("household_id", household.id)
        .order("full_name", { ascending: true }),
      supabase
        .from("attendance")
        .select("*")
        .eq("household_id", household.id),
      supabase
        .from("salary_records")
        .select("*, worker:workers(*)")
        .eq("household_id", household.id)
        .order("period_end", { ascending: false }),
      supabase
        .from("advances")
        .select("*, worker:workers(*)")
        .eq("household_id", household.id)
        .order("payment_date", { ascending: false }),
      supabase
        .from("salary_payments")
        .select("*, worker:workers(*)")
        .eq("household_id", household.id)
        .order("payment_date", { ascending: false }),
    ]);

  return (
    <ReportsClient
      workers={(workersRes.data ?? []) as Worker[]}
      attendance={(attendanceRes.data ?? []) as AttendanceRecord[]}
      salaryRecords={(salaryRes.data ?? []) as SalaryRecord[]}
      advances={(advancesRes.data ?? []) as AdvanceRecord[]}
      payments={(paymentsRes.data ?? []) as SalaryPayment[]}
    />
  );
}
