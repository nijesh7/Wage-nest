import { Suspense } from "react";
import { getServerSessionContext } from "@/lib/household";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { WorkersClient } from "@/components/workers/WorkersClient";
import { SetupNotice } from "@/components/ui/SetupNotice";
import type { Shift, Worker, WorkerShift } from "@/types/database";

export default async function WorkersPage() {
  const session = await getServerSessionContext();
  if (!session.configured) return <SetupNotice />;

  const household = session.activeHousehold;
  const supabase = await createServerSupabaseClient();
  if (!household || !supabase) return null;

  const [workersRes, shiftsRes, workerShiftsRes] = await Promise.all([
    supabase
      .from("workers")
      .select("*")
      .eq("household_id", household.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("shifts")
      .select("*")
      .eq("household_id", household.id)
      .order("start_time", { ascending: true }),
    supabase
      .from("worker_shifts")
      .select("*, shift:shifts(*)")
      .eq("household_id", household.id),
  ]);

  return (
    <Suspense fallback={<div className="py-10 text-sm">Loading workers...</div>}>
      <WorkersClient
        initialWorkers={(workersRes.data ?? []) as Worker[]}
        shifts={(shiftsRes.data ?? []) as Shift[]}
        initialWorkerShifts={(workerShiftsRes.data ?? []) as WorkerShift[]}
      />
    </Suspense>
  );
}
