import { getServerSessionContext } from "@/lib/household";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { AdvancesClient } from "@/components/advances/AdvancesClient";
import { SetupNotice } from "@/components/ui/SetupNotice";
import type { AdvanceRecord, Worker } from "@/types/database";

export default async function AdvancesPage() {
  const session = await getServerSessionContext();
  if (!session.configured) return <SetupNotice />;

  const household = session.activeHousehold;
  const supabase = await createServerSupabaseClient();
  if (!household || !supabase) return null;

  const [workersRes, advancesRes] = await Promise.all([
    supabase
      .from("workers")
      .select("*")
      .eq("household_id", household.id)
      .order("full_name", { ascending: true }),
    supabase
      .from("advances")
      .select("*, worker:workers(*)")
      .eq("household_id", household.id)
      .order("payment_date", { ascending: false }),
  ]);

  return (
    <AdvancesClient
      workers={(workersRes.data ?? []) as Worker[]}
      initialAdvances={(advancesRes.data ?? []) as AdvanceRecord[]}
    />
  );
}
