import { getServerSessionContext } from "@/lib/household";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ShiftsClient } from "@/components/shifts/ShiftsClient";
import { SetupNotice } from "@/components/ui/SetupNotice";
import type { Shift, Worker, WorkerShift } from "@/types/database";

export default async function ShiftsPage() {
  const session = await getServerSessionContext();
  if (!session.configured) return <SetupNotice />;

  const household = session.activeHousehold;
  const supabase = await createServerSupabaseClient();
  if (!household || !supabase) return null;

  const [shiftsRes, workersRes, workerShiftsRes] = await Promise.all([
    supabase
      .from("shifts")
      .select("*")
      .eq("household_id", household.id)
      .order("start_time", { ascending: true }),
    supabase
      .from("workers")
      .select("*")
      .eq("household_id", household.id)
      .order("full_name", { ascending: true }),
    supabase
      .from("worker_shifts")
      .select("*")
      .eq("household_id", household.id),
  ]);

  return (
    <ShiftsClient
      initialShifts={(shiftsRes.data ?? []) as Shift[]}
      workers={(workersRes.data ?? []) as Worker[]}
      initialWorkerShifts={(workerShiftsRes.data ?? []) as WorkerShift[]}
    />
  );
}
