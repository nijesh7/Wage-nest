"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { UserPlus, MailCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { registerSchema } from "@/lib/validations";
import { Button } from "@/components/ui/Button";
import { SetupNotice } from "@/components/ui/SetupNotice";
import { useToast } from "@/components/providers/ToastProvider";
import { setActiveHouseholdCookie } from "@/lib/cookies";

type RegisterValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
  });

  if (!isSupabaseConfigured()) {
    return <SetupNotice compact />;
  }

  const onSubmit = async (values: RegisterValues) => {
    setServerError(null);
    try {
      const supabase = createClient();
      const redirectUrl = `${window.location.origin}/auth/callback?next=/onboarding`;

      const { data, error } = await supabase.auth.signUp({
        email: values.email,
        password: values.password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            full_name: values.fullName,
            pending_household_name: values.householdName,
          },
        },
      });

      if (error) {
        setServerError(error.message);
        toastError("Registration failed", error.message);
        return;
      }

      if (data.session) {
        const { data: householdId, error: hhError } = await supabase.rpc(
          "create_household_with_defaults",
          {
            p_household_name: values.householdName,
            p_currency: "INR",
          }
        );

        if (hhError) {
          setServerError(hhError.message);
          return;
        }

        if (householdId) {
          setActiveHouseholdCookie(String(householdId));
        }

        success(
          "Household created!",
          "Default shifts have been configured for you."
        );
        router.push("/dashboard");
        router.refresh();
        return;
      }

      setNeedsEmailConfirm(true);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to create account";
      setServerError(msg);
    }
  };

  if (needsEmailConfirm) {
    return (
      <div className="py-4 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
          <MailCheck className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Check your email
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          We sent a verification link to your email address. Click the link to
          confirm your account and finish creating your household.
        </p>
        <Link
          href="/login"
          className="mt-5 inline-block text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
        >
          Return to Sign In
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Create Household Account
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Set up your family workspace in less than a minute.
        </p>
      </div>

      {serverError && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Your Full Name
          </label>
          <input
            type="text"
            placeholder="Ananya Sharma"
            {...register("fullName")}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
          />
          {errors.fullName && (
            <p className="mt-1 text-xs text-red-600">
              {errors.fullName.message}
            </p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Household Name
          </label>
          <input
            type="text"
            placeholder="Sharma Residence"
            {...register("householdName")}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
          />
          {errors.householdName && (
            <p className="mt-1 text-xs text-red-600">
              {errors.householdName.message}
            </p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Email Address
          </label>
          <input
            type="email"
            autoComplete="email"
            placeholder="family@example.com"
            {...register("email")}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
          />
          {errors.email && (
            <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Password
          </label>
          <input
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            {...register("password")}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
          />
          {errors.password && (
            <p className="mt-1 text-xs text-red-600">
              {errors.password.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          loading={isSubmitting}
          icon={<UserPlus className="h-4 w-4" />}
          className="w-full"
        >
          Create Account &amp; Household
        </Button>
      </form>

      <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
