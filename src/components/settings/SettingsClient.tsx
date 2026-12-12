"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Save,
  Building2,
  UserCheck,
  Clock,
  Plus,
  Lock,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { householdSettingsSchema } from "@/lib/validations";
import { useHousehold } from "@/components/providers/HouseholdProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import type { Household } from "@/types/database";

type SettingsValues = z.input<typeof householdSettingsSchema>;

export function SettingsClient() {
  const router = useRouter();
  const {
    user,
    profile,
    households,
    activeHousehold,
    setHouseholdsList,
    updateActiveHousehold,
    switchHousehold,
  } = useHousehold();
  const { success, error: toastError } = useToast();

  const [newHouseholdName, setNewHouseholdName] = useState("");
  const [creatingHousehold, setCreatingHousehold] = useState(false);

  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [savingProfile, setSavingProfile] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SettingsValues>({
    resolver: zodResolver(householdSettingsSchema),
    defaultValues: {
      household_name: activeHousehold?.household_name ?? "",
      currency: activeHousehold?.currency ?? "INR",
      half_day_multiplier: activeHousehold?.half_day_multiplier ?? 0.5,
      monthly_working_days: activeHousehold?.monthly_working_days ?? 30,
      monthly_proration_mode:
        activeHousehold?.monthly_proration_mode ?? "deduct_absent",
      payroll_cycle_start_day: activeHousehold?.payroll_cycle_start_day ?? 1,
    },
  });

  const onSaveHousehold = async (rawValues: SettingsValues) => {
    if (!activeHousehold) return;
    const values = householdSettingsSchema.parse(rawValues);
    const supabase = createClient();

    const { data: updated, error } = await supabase
      .from("households")
      .update({
        household_name: values.household_name,
        currency: values.currency.toUpperCase(),
        half_day_multiplier: values.half_day_multiplier,
        monthly_working_days: values.monthly_working_days,
        monthly_proration_mode: values.monthly_proration_mode,
        payroll_cycle_start_day: values.payroll_cycle_start_day,
      })
      .eq("id", activeHousehold.id)
      .select("*")
      .single();

    if (error || !updated) {
      toastError("Failed to save settings", error?.message);
      return;
    }

    updateActiveHousehold(updated as Household);
    success("Settings saved", "Household payroll and attendance rules updated.");
    router.refresh();
  };

  const handleCreateHousehold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newHouseholdName.trim().length < 2) {
      toastError("Enter a household name", "At least 2 characters required.");
      return;
    }
    setCreatingHousehold(true);
    try {
      const supabase = createClient();
      const { data: newId, error } = await supabase.rpc(
        "create_household_with_defaults",
        {
          p_household_name: newHouseholdName.trim(),
          p_currency: activeHousehold?.currency ?? "INR",
        }
      );

      if (error || !newId) {
        toastError("Could not create household", error?.message);
        return;
      }

      const { data: createdHh } = await supabase
        .from("households")
        .select("*")
        .eq("id", newId)
        .single();

      if (createdHh) {
        setHouseholdsList([...households, createdHh as Household]);
        switchHousehold(createdHh.id);
      }
      setNewHouseholdName("");
      success("New household added", "Switched to your new household workspace.");
    } finally {
      setCreatingHousehold(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({ full_name: fullName.trim() })
        .eq("id", user.id);

      if (error) {
        toastError("Could not update profile", error.message);
        return;
      }
      success("Profile updated");
      router.refresh();
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toastError("Password too short", "Use at least 8 characters.");
      return;
    }
    setSavingPassword(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        toastError("Password update failed", error.message);
        return;
      }
      setNewPassword("");
      success("Password updated");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Settings
        </h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Configure household payroll rules, currency, attendance multipliers,
          multiple households, and your account.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Household Payroll & Attendance Preferences */}
        <Card>
          <CardHeader
            title="Household Profile &amp; Payroll Rules"
            description="Applies to all salary calculations in the active household"
          />
          <form
            onSubmit={handleSubmit(onSaveHousehold)}
            className="space-y-4 p-5"
          >
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Household Name
              </label>
              <input
                type="text"
                {...register("household_name")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
              {errors.household_name && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.household_name.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Currency
                </label>
                <select
                  {...register("currency")}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Half-Day Multiplier
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="1"
                  {...register("half_day_multiplier")}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Monthly Working Days Basis
                </label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  {...register("monthly_working_days")}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Default Payroll Cycle Start Day
                </label>
                <input
                  type="number"
                  min="1"
                  max="28"
                  {...register("payroll_cycle_start_day")}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Monthly Salary Rule
              </label>
              <select
                {...register("monthly_proration_mode")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              >
                <option value="deduct_absent">
                  Deduct Absent &amp; Half-Days from Monthly Salary
                </option>
                <option value="fixed">
                  Fixed Monthly Salary (no absence deduction)
                </option>
                <option value="prorate_present">
                  Prorate Strictly by Present + Leave Days
                </option>
              </select>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Link
                href="/shifts"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
              >
                <Clock className="h-3.5 w-3.5" />
                Configure Shifts
              </Link>
              <Button
                type="submit"
                loading={isSubmitting}
                icon={<Save className="h-4 w-4" />}
              >
                Save Household Settings
              </Button>
            </div>
          </form>
        </Card>

        <div className="space-y-6">
          {/* Multiple Households */}
          <Card>
            <CardHeader
              title="Multi-Household Management"
              description="Manage separate family homes with isolated workers and payroll"
            />
            <div className="space-y-4 p-5">
              <div className="space-y-2">
                {households.map((hh) => (
                  <div
                    key={hh.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 px-3.5 py-2.5 text-sm dark:border-emerald-950/50"
                  >
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                      <span className="font-medium">{hh.household_name}</span>
                    </div>
                    {hh.id === activeHousehold?.id ? (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                        Active
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => switchHousehold(hh.id)}
                      >
                        Switch
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              <form onSubmit={handleCreateHousehold} className="flex gap-2">
                <input
                  type="text"
                  value={newHouseholdName}
                  onChange={(e) => setNewHouseholdName(e.target.value)}
                  placeholder="Add another household (e.g. Parents Home)"
                  className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
                />
                <Button
                  type="submit"
                  loading={creatingHousehold}
                  icon={<Plus className="h-4 w-4" />}
                >
                  Add
                </Button>
              </form>
            </div>
          </Card>

          {/* Account Settings */}
          <Card>
            <CardHeader
              title="Account Settings"
              description="Update your administrator name and password"
            />
            <div className="space-y-5 p-5">
              <form onSubmit={handleSaveProfile} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Administrator Name
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
                    />
                    <Button
                      type="submit"
                      variant="secondary"
                      loading={savingProfile}
                      icon={<UserCheck className="h-4 w-4" />}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              </form>

              <form
                onSubmit={handleUpdatePassword}
                className="border-t border-slate-100 pt-4 dark:border-emerald-950/50"
              >
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Change Password
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (min 8 chars)"
                    className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
                  />
                  <Button
                    type="submit"
                    variant="outline"
                    loading={savingPassword}
                    icon={<Lock className="h-4 w-4" />}
                  >
                    Update
                  </Button>
                </div>
              </form>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
