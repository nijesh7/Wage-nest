"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { HandCoins, Plus, Search, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { advanceSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";
import { formatCurrency, formatDate, capitalizeLabel } from "@/lib/format";
import { useHousehold } from "@/components/providers/HouseholdProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import type { AdvanceRecord, Worker } from "@/types/database";

type AdvanceFormValues = z.input<typeof advanceSchema>;

export function AdvancesClient({
  workers,
  initialAdvances,
}: {
  workers: Worker[];
  initialAdvances: AdvanceRecord[];
}) {
  const router = useRouter();
  const { activeHousehold, user } = useHousehold();
  const { success, error: toastError } = useToast();

  const [advances, setAdvances] = useState<AdvanceRecord[]>(initialAdvances);
  const [modalOpen, setModalOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [workerFilter, setWorkerFilter] = useState("all");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AdvanceFormValues>({
    resolver: zodResolver(advanceSchema),
    defaultValues: {
      worker_id: workers[0]?.id ?? "",
      amount: 500,
      payment_date: new Date().toISOString().slice(0, 10),
      payment_method: "cash",
      notes: "",
    },
  });

  const openModal = () => {
    reset({
      worker_id: workers.find((w) => w.status === "active")?.id ?? workers[0]?.id ?? "",
      amount: 500,
      payment_date: new Date().toISOString().slice(0, 10),
      payment_method: "cash",
      notes: "",
    });
    setModalOpen(true);
  };

  const onSubmit = async (rawValues: AdvanceFormValues) => {
    if (!activeHousehold) return;
    const values = advanceSchema.parse(rawValues);
    const supabase = createClient();

    const { data: created, error } = await supabase
      .from("advances")
      .insert({
        household_id: activeHousehold.id,
        worker_id: values.worker_id,
        amount: values.amount,
        payment_date: values.payment_date,
        payment_method: values.payment_method,
        notes: values.notes ?? "",
      })
      .select("*, worker:workers(*)")
      .single();

    if (error || !created) {
      toastError("Could not record advance", error?.message);
      return;
    }

    await recordAuditLog(supabase, {
      householdId: activeHousehold.id,
      userId: user?.id ?? null,
      action: "create_advance",
      entityType: "advance",
      entityId: created.id,
      newValues: {
        worker_id: values.worker_id,
        amount: values.amount,
        payment_date: values.payment_date,
      },
    });

    setAdvances((prev) => [created as AdvanceRecord, ...prev]);
    success("Advance recorded", "It will be automatically deducted in the next payroll run.");
    setModalOpen(false);
    router.refresh();
  };

  const handleDelete = async (adv: AdvanceRecord) => {
    if (adv.salary_record_id) {
      toastError(
        "Advance already deducted",
        "Advances linked to a payroll record cannot be deleted."
      );
      return;
    }

    const supabase = createClient();
    const { error } = await supabase.from("advances").delete().eq("id", adv.id);
    if (error) {
      toastError("Failed to delete advance", error.message);
      return;
    }

    setAdvances((prev) => prev.filter((a) => a.id !== adv.id));
    success("Advance deleted");
    router.refresh();
  };

  const filtered = useMemo(() => {
    return advances.filter((adv) => {
      const workerName =
        adv.worker?.full_name ??
        workers.find((w) => w.id === adv.worker_id)?.full_name ??
        "";
      const matchesSearch =
        !search.trim() ||
        workerName.toLowerCase().includes(search.toLowerCase()) ||
        (adv.notes ?? "").toLowerCase().includes(search.toLowerCase());
      const matchesWorker =
        workerFilter === "all" || adv.worker_id === workerFilter;
      return matchesSearch && matchesWorker;
    });
  }, [advances, workers, search, workerFilter]);

  const currency = activeHousehold?.currency || "INR";
  const pendingAdvanceTotal = filtered
    .filter((a) => !a.salary_record_id)
    .reduce((sum, a) => sum + Number(a.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Advance Payments
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Record mid-month advances. Each advance is deducted once during
            payroll calculation.
          </p>
        </div>
        <Button
          onClick={openModal}
          disabled={workers.length === 0}
          icon={<Plus className="h-4 w-4" />}
        >
          Record Advance
        </Button>
      </div>

      {/* Summary & Filter */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-slate-500">Unallocated Advances</p>
          <p className="mt-1 text-xl font-bold text-amber-700 dark:text-amber-300">
            {formatCurrency(pendingAdvanceTotal, currency)}
          </p>
        </Card>
        <div className="sm:col-span-2">
          <Card className="grid gap-3 p-4 sm:grid-cols-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search worker or notes..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
            </div>
            <select
              value={workerFilter}
              onChange={(e) => setWorkerFilter(e.target.value)}
              aria-label="Filter by worker"
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            >
              <option value="all">All Workers</option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.full_name}
                </option>
              ))}
            </select>
          </Card>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<HandCoins className="h-6 w-6" />}
          title="No advance payments recorded"
          description="When a worker requests an advance before salary day, log it here so it is automatically deducted once."
          action={
            workers.length > 0 ? (
              <Button onClick={openModal} icon={<Plus className="h-4 w-4" />}>
                Record First Advance
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/70 uppercase tracking-wider text-slate-500 dark:border-emerald-950/50 dark:bg-[#0e1714] dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Date</th>
                  <th className="px-4 py-3.5 font-semibold">Worker</th>
                  <th className="px-4 py-3.5 font-semibold">Amount</th>
                  <th className="px-4 py-3.5 font-semibold">Method</th>
                  <th className="px-4 py-3.5 font-semibold">Payroll Status</th>
                  <th className="px-4 py-3.5 font-semibold">Notes</th>
                  <th className="px-5 py-3.5 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/40">
                {filtered.map((adv) => {
                  const workerName =
                    adv.worker?.full_name ??
                    workers.find((w) => w.id === adv.worker_id)?.full_name ??
                    "Worker";
                  return (
                    <tr key={adv.id}>
                      <td className="px-5 py-3.5">
                        {formatDate(adv.payment_date)}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-900 dark:text-white">
                        {workerName}
                      </td>
                      <td className="px-4 py-3.5 font-bold text-amber-700 dark:text-amber-300">
                        {formatCurrency(adv.amount, currency)}
                      </td>
                      <td className="px-4 py-3.5">
                        {capitalizeLabel(adv.payment_method)}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge
                          tone={adv.salary_record_id ? "emerald" : "amber"}
                        >
                          {adv.salary_record_id
                            ? "Deducted in Payroll"
                            : "Pending Deduction"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-slate-500">
                        {adv.notes || "—"}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {!adv.salary_record_id && (
                          <button
                            type="button"
                            onClick={() => handleDelete(adv)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50"
                            title="Delete unallocated advance"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Advance Payment"
        description="Advances are deducted automatically when calculating the next salary period."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Worker *
            </label>
            <select
              {...register("worker_id")}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            >
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.full_name} ({capitalizeLabel(w.category)})
                </option>
              ))}
            </select>
            {errors.worker_id && (
              <p className="mt-1 text-xs text-red-600">
                {errors.worker_id.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                {...register("amount")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
              {errors.amount && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.amount.message}
                </p>
              )}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Payment Date *
              </label>
              <input
                type="date"
                {...register("payment_date")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Payment Method
            </label>
            <select
              {...register("payment_method")}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            >
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Notes
            </label>
            <textarea
              rows={2}
              placeholder="Reason or note..."
              {...register("notes")}
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Save Advance
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
