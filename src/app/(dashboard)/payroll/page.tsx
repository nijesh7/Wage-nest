import { getServerSessionContext } from "@/lib/household";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { PayrollClient } from "@/components/payroll/PayrollClient";
import { SetupNotice } from "@/components/ui/SetupNotice";
import type { SalaryRecord, Worker } from "@/types/database";

export default async function PayrollPage() {
  const session = await getServerSessionContext();
  if (!session.configured) return <SetupNotice />;

  const household = session.activeHousehold;
  const supabase = await createServerSupabaseClient();
  if (!household || !supabase) return null;

  const [workersRes, salaryRes] = await Promise.all([
    supabase
      .from("workers")
      .select("*")
      .eq("household_id", household.id)
      .order("full_name", { ascending: true }),
    supabase
      .from("salary_records")
      .select("*, worker:workers(*)")
      .eq("household_id", household.id)
      .order("period_end", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);

  return (
    <PayrollClient
      workers={(workersRes.data ?? []) as Worker[]}
      initialSalaryRecords={(salaryRes.data ?? []) as SalaryRecord[]}
    />
  );
}
