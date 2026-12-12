"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CreditCard, Plus, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { salaryPaymentSchema } from "@/lib/validations";
import { formatCurrency, formatDate, capitalizeLabel } from "@/lib/format";
import { useHousehold } from "@/components/providers/HouseholdProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import type {
  AdvanceRecord,
  SalaryPayment,
  SalaryRecord,
} from "@/types/database";

type PaymentFormValues = z.input<typeof salaryPaymentSchema>;

export function PaymentsClient({
  initialSalaryRecords,
  initialPayments,
  initialAdvances,
}: {
  initialSalaryRecords: SalaryRecord[];
  initialPayments: SalaryPayment[];
  initialAdvances: AdvanceRecord[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeHousehold } = useHousehold();
  const { success, error: toastError } = useToast();

  const [salaryRecords, setSalaryRecords] =
    useState<SalaryRecord[]>(initialSalaryRecords);
  const [payments, setPayments] = useState<SalaryPayment[]>(initialPayments);
  const [modalOpen, setModalOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [ledgerTab, setLedgerTab] = useState<"salary" | "all">("salary");

  const unpaidRecords = useMemo(
    () =>
      salaryRecords.filter(
        (r) => r.payment_status !== "fully_paid" && Number(r.remaining_balance) > 0
      ),
    [salaryRecords]
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<PaymentFormValues>({
    resolver: zodResolver(salaryPaymentSchema),
    defaultValues: {
      salary_record_id: unpaidRecords[0]?.id ?? "",
      amount: unpaidRecords[0]?.remaining_balance ?? 0,
      payment_date: new Date().toISOString().slice(0, 10),
      payment_method: "upi",
      reference: "",
      notes: "",
    },
  });

  const selectedRecordId = watch("salary_record_id");
  const selectedSalaryRecord = salaryRecords.find(
    (r) => r.id === selectedRecordId
  );

  useEffect(() => {
    const queryId = searchParams.get("salaryId");
    if (queryId) {
      const found = unpaidRecords.find((r) => r.id === queryId);
      if (found) {
        reset({
          salary_record_id: found.id,
          amount: Number(found.remaining_balance),
          payment_date: new Date().toISOString().slice(0, 10),
          payment_method: "upi",
          reference: "",
          notes: "",
        });
        setModalOpen(true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openModal = (preselectId?: string) => {
    const target =
      unpaidRecords.find((r) => r.id === preselectId) ?? unpaidRecords[0];
    if (!target) return;
    reset({
      salary_record_id: target.id,
      amount: Number(target.remaining_balance),
      payment_date: new Date().toISOString().slice(0, 10),
      payment_method: "upi",
      reference: "",
      notes: "",
    });
    setModalOpen(true);
  };

  const onSubmit = async (rawValues: PaymentFormValues) => {
    const values = salaryPaymentSchema.parse(rawValues);
    const target = salaryRecords.find((r) => r.id === values.salary_record_id);
    if (!target) {
      toastError("Salary record not found");
      return;
    }

    if (values.amount > Number(target.remaining_balance)) {
      toastError(
        "Amount exceeds remaining balance",
        `Maximum payable is ${formatCurrency(
          target.remaining_balance,
          activeHousehold?.currency
        )}`
      );
      return;
    }

    const supabase = createClient();
    const { data: paymentId, error } = await supabase.rpc(
      "record_salary_payment",
      {
        p_salary_record_id: values.salary_record_id,
        p_amount: values.amount,
        p_payment_date: values.payment_date,
        p_payment_method: values.payment_method,
        p_reference: values.reference ?? "",
        p_notes: values.notes ?? "",
      }
    );

    if (error) {
      toastError("Payment failed", error.message);
      return;
    }

    const newPaid = Number(target.amount_paid) + values.amount;
    const newRemaining = Math.max(0, Number(target.total_payable) - newPaid);
    const newStatus =
      newRemaining === 0
        ? "fully_paid"
        : newPaid > 0
        ? "partially_paid"
        : "pending";

    setSalaryRecords((prev) =>
      prev.map((r) =>
        r.id === target.id
          ? {
              ...r,
              amount_paid: newPaid,
              remaining_balance: newRemaining,
              payment_status: newStatus,
              is_locked: true,
            }
          : r
      )
    );

    setPayments((prev) => [
      {
        id: String(paymentId ?? Date.now()),
        household_id: target.household_id,
        worker_id: target.worker_id,
        salary_record_id: target.id,
        amount: values.amount,
        payment_date: values.payment_date,
        payment_method: values.payment_method,
        reference: values.reference ?? "",
        notes: values.notes ?? "",
        created_at: new Date().toISOString(),
        worker: target.worker,
        salary_record: target,
      },
      ...prev,
    ]);

    success(
      "Salary payment recorded",
      `${formatCurrency(
        values.amount,
        activeHousehold?.currency
      )} settled for ${target.worker?.full_name ?? "worker"}.`
    );
    setModalOpen(false);
    router.refresh();
  };

  const currency = activeHousehold?.currency || "INR";

  const combinedTransactions = useMemo(() => {
    const items = [
      ...payments.map((p) => ({
        id: `pay-${p.id}`,
        kind: "Salary Payment" as const,
        workerName: p.worker?.full_name ?? "Worker",
        amount: Number(p.amount),
        date: p.payment_date,
        method: p.payment_method,
        reference: p.reference || "—",
        notes: p.notes || "—",
      })),
      ...initialAdvances.map((a) => ({
        id: `adv-${a.id}`,
        kind: "Advance" as const,
        workerName: a.worker?.full_name ?? "Worker",
        amount: Number(a.amount),
        date: a.payment_date,
        method: a.payment_method,
        reference: a.salary_record_id ? "Deducted" : "Unallocated",
        notes: a.notes || "—",
      })),
    ].sort((a, b) => b.date.localeCompare(a.date));

    return items.filter(
      (item) =>
        !search.trim() ||
        item.workerName.toLowerCase().includes(search.toLowerCase()) ||
        item.reference.toLowerCase().includes(search.toLowerCase())
    );
  }, [payments, initialAdvances, search]);

  const filteredSalaryPayments = useMemo(
    () =>
      payments.filter((p) => {
        const name = p.worker?.full_name ?? "";
        return (
          !search.trim() ||
          name.toLowerCase().includes(search.toLowerCase()) ||
          (p.reference ?? "").toLowerCase().includes(search.toLowerCase())
        );
      }),
    [payments, search]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Payments &amp; Settlements
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Record full or partial salary settlements and review the complete
            household transaction ledger.
          </p>
        </div>
        <Button
          onClick={() => openModal()}
          disabled={unpaidRecords.length === 0}
          icon={<Plus className="h-4 w-4" />}
        >
          Record Salary Payment
        </Button>
      </div>

      {/* Pending Balances Strip */}
      {unpaidRecords.length > 0 && (
        <Card>
          <CardHeader
            title="Pending &amp; Partially Paid Salaries"
            description="Click Pay to settle full or partial remaining balances"
          />
          <div className="divide-y divide-slate-100 dark:divide-emerald-950/40">
            {unpaidRecords.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {rec.worker?.full_name ?? "Worker"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatDate(rec.period_start, "dd MMM")} –{" "}
                    {formatDate(rec.period_end, "dd MMM yyyy")} · Net Payable{" "}
                    {formatCurrency(rec.total_payable, currency)} · Paid{" "}
                    {formatCurrency(rec.amount_paid, currency)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-xs text-slate-500">Remaining</p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {formatCurrency(rec.remaining_balance, currency)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => openModal(rec.id)}
                    icon={<CreditCard className="h-3.5 w-3.5" />}
                  >
                    Pay
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Search & Ledger Toggle */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by worker or reference..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            />
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={ledgerTab === "salary" ? "primary" : "outline"}
              onClick={() => setLedgerTab("salary")}
            >
              Salary Payments
            </Button>
            <Button
              size="sm"
              variant={ledgerTab === "all" ? "primary" : "outline"}
              onClick={() => setLedgerTab("all")}
            >
              Full Transaction Ledger
            </Button>
          </div>
        </div>
      </Card>

      {ledgerTab === "salary" ? (
        filteredSalaryPayments.length === 0 ? (
          <EmptyState
            icon={<CreditCard className="h-6 w-6" />}
            title="No salary payments recorded yet"
            description="Calculate payroll first, then settle full or partial salary payments here."
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/70 uppercase tracking-wider text-slate-500 dark:border-emerald-950/50 dark:bg-[#0e1714] dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Date</th>
                    <th className="px-4 py-3.5 font-semibold">Worker</th>
                    <th className="px-4 py-3.5 font-semibold">Amount Paid</th>
                    <th className="px-4 py-3.5 font-semibold">Method</th>
                    <th className="px-4 py-3.5 font-semibold">Reference</th>
                    <th className="px-5 py-3.5 font-semibold">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/40">
                  {filteredSalaryPayments.map((pay) => (
                    <tr key={pay.id}>
                      <td className="px-5 py-3.5">
                        {formatDate(pay.payment_date)}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-900 dark:text-white">
                        {pay.worker?.full_name ?? "Worker"}
                      </td>
                      <td className="px-4 py-3.5 font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(pay.amount, currency)}
                      </td>
                      <td className="px-4 py-3.5">
                        {capitalizeLabel(pay.payment_method)}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-slate-600 dark:text-slate-300">
                        {pay.reference || "—"}
                      </td>
                      <td className="px-5 py-3.5 text-slate-500">
                        {pay.notes || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/70 uppercase tracking-wider text-slate-500 dark:border-emerald-950/50 dark:bg-[#0e1714] dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Date</th>
                  <th className="px-4 py-3.5 font-semibold">Type</th>
                  <th className="px-4 py-3.5 font-semibold">Worker</th>
                  <th className="px-4 py-3.5 font-semibold">Amount</th>
                  <th className="px-4 py-3.5 font-semibold">Method</th>
                  <th className="px-5 py-3.5 font-semibold">Reference / Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/40">
                {combinedTransactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-5 py-3.5">{formatDate(tx.date)}</td>
                    <td className="px-4 py-3.5">
                      <Badge
                        tone={tx.kind === "Advance" ? "amber" : "emerald"}
                      >
                        {tx.kind}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-900 dark:text-white">
                      {tx.workerName}
                    </td>
                    <td className="px-4 py-3.5 font-bold">
                      {formatCurrency(tx.amount, currency)}
                    </td>
                    <td className="px-4 py-3.5">
                      {capitalizeLabel(tx.method)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500">
                      {tx.reference}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Record Payment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Salary Payment"
        description="Settle full or partial remaining salary balance."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Salary Record *
            </label>
            <select
              {...register("salary_record_id")}
              onChange={(e) => {
                setValue("salary_record_id", e.target.value);
                const found = unpaidRecords.find((r) => r.id === e.target.value);
                if (found) setValue("amount", Number(found.remaining_balance));
              }}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            >
              {unpaidRecords.map((rec) => (
                <option key={rec.id} value={rec.id}>
                  {rec.worker?.full_name ?? "Worker"} (
                  {formatDate(rec.period_start, "dd MMM")} –{" "}
                  {formatDate(rec.period_end, "dd MMM")}) · Due{" "}
                  {formatCurrency(rec.remaining_balance, currency)}
                </option>
              ))}
            </select>
          </div>

          {selectedSalaryRecord && (
            <div className="rounded-xl bg-emerald-50/70 p-3 text-xs text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
              Remaining Balance:{" "}
              <span className="font-bold">
                {formatCurrency(selectedSalaryRecord.remaining_balance, currency)}
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Payment Amount ({currency}) *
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

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Payment Method
              </label>
              <select
                {...register("payment_method")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Reference / UTR (optional)
              </label>
              <input
                type="text"
                placeholder="UPI ref or receipt #"
                {...register("reference")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Notes
            </label>
            <textarea
              rows={2}
              placeholder="Optional payment remarks..."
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
              Record Payment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
