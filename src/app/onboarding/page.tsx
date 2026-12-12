"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Home, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { Button } from "@/components/ui/Button";
import { SetupNotice } from "@/components/ui/SetupNotice";
import { useToast } from "@/components/providers/ToastProvider";

export default function OnboardingPage() {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [householdName, setHouseholdName] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      const pendingName =
        data.user?.user_metadata?.pending_household_name ?? "";
      if (pendingName) setHouseholdName(pendingName);
    });
  }, []);

  if (!isSupabaseConfigured()) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <SetupNotice />
      </div>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (householdName.trim().length < 2) {
      toastError("Household name required", "Enter at least 2 characters.");
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { data: householdId, error } = await supabase.rpc(
        "create_household_with_defaults",
        {
          p_household_name: householdName.trim(),
          p_currency: "INR",
        }
      );

      if (error) {
        toastError("Could not create household", error.message);
        return;
      }

      if (householdId) {
        document.cookie = `wagenest_household_id=${householdId}; path=/; max-age=31536000; SameSite=Lax`;
      }

      success("Household ready!", "Your workspace and default shifts are set up.");
      router.push("/dashboard");
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f8faf9] px-4 dark:bg-[#0b1210]">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-emerald-950/60 dark:bg-[#121c18]">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
          <Home className="h-5 w-5" />
        </div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Name Your Household
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Each household has isolated workers, attendance logs, and payroll
          records. You can add more households later.
        </p>

        <form onSubmit={handleCreate} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Household Name
            </label>
            <input
              type="text"
              value={householdName}
              onChange={(e) => setHouseholdName(e.target.value)}
              placeholder="e.g. Sharma Residence"
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              required
            />
          </div>

          <Button
            type="submit"
            loading={loading}
            icon={<ArrowRight className="h-4 w-4" />}
            className="w-full"
          >
            Create Household Workspace
          </Button>
        </form>
      </div>
    </div>
  );
}
