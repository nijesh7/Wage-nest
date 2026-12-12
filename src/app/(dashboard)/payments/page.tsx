import { Suspense } from "react";
import { getServerSessionContext } from "@/lib/household";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { PaymentsClient } from "@/components/payments/PaymentsClient";
import { SetupNotice } from "@/components/ui/SetupNotice";
import type {
  AdvanceRecord,
  SalaryPayment,
  SalaryRecord,
} from "@/types/database";

export default async function PaymentsPage() {
  const session = await getServerSessionContext();
  if (!session.configured) return <SetupNotice />;

  const household = session.activeHousehold;
  const supabase = await createServerSupabaseClient();
  if (!household || !supabase) return null;

  const [salaryRes, paymentsRes, advancesRes] = await Promise.all([
    supabase
      .from("salary_records")
      .select("*, worker:workers(*)")
      .eq("household_id", household.id)
      .order("period_end", { ascending: false }),
    supabase
      .from("salary_payments")
      .select("*, worker:workers(*)")
      .eq("household_id", household.id)
      .order("payment_date", { ascending: false }),
    supabase
      .from("advances")
      .select("*, worker:workers(*)")
      .eq("household_id", household.id)
      .order("payment_date", { ascending: false }),
  ]);

  return (
    <Suspense fallback={<div className="py-10 text-sm">Loading payments...</div>}>
      <PaymentsClient
        initialSalaryRecords={(salaryRes.data ?? []) as SalaryRecord[]}
        initialPayments={(paymentsRes.data ?? []) as SalaryPayment[]}
        initialAdvances={(advancesRes.data ?? []) as AdvanceRecord[]}
      />
    </Suspense>
  );
}
