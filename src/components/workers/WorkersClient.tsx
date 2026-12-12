"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Plus,
  Search,
  Edit3,
  Power,
  Eye,
  Users,
  Phone,
  Calendar,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { recordAuditLog } from "@/lib/audit";
import { workerSchema } from "@/lib/validations";
import { formatCurrency, formatDate, capitalizeLabel } from "@/lib/format";
import { useHousehold } from "@/components/providers/HouseholdProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import type { Shift, Worker, WorkerShift } from "@/types/database";

type WorkerFormValues = z.input<typeof workerSchema>;

const CATEGORIES = [
  { value: "caretaker", label: "Caretaker" },
  { value: "cook", label: "Cook" },
  { value: "driver", label: "Driver" },
  { value: "cleaner", label: "Cleaner" },
  { value: "housekeeping", label: "Housekeeping" },
  { value: "security", label: "Security" },
  { value: "other", label: "Other" },
] as const;

export function WorkersClient({
  initialWorkers,
  shifts,
  initialWorkerShifts,
}: {
  initialWorkers: Worker[];
  shifts: Shift[];
  initialWorkerShifts: WorkerShift[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeHousehold, user } = useHousehold();
  const { success, error: toastError } = useToast();

  const [workers, setWorkers] = useState<Worker[]>(initialWorkers);
  const [workerShifts, setWorkerShifts] =
    useState<WorkerShift[]>(initialWorkerShifts);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState<Worker | null>(null);
  const [selectedShiftIds, setSelectedShiftIds] = useState<string[]>([]);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    setWorkers(initialWorkers);
  }, [initialWorkers]);

  useEffect(() => {
    setWorkerShifts(initialWorkerShifts);
  }, [initialWorkerShifts]);

  useEffect(() => {
    if (searchParams.get("action") === "add") {
      openCreateModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<WorkerFormValues>({
    resolver: zodResolver(workerSchema),
    defaultValues: {
      full_name: "",
      phone: "",
      category: "caretaker",
      address: "",
      employment_type: "daily",
      daily_wage: 500,
      hourly_wage: 0,
      monthly_wage: 0,
      joining_date: new Date().toISOString().slice(0, 10),
      status: "active",
      notes: "",
      shift_ids: [],
    },
  });

  const employmentType = watch("employment_type");

  const openCreateModal = () => {
    setEditingWorker(null);
    setSelectedShiftIds(shifts[0] ? [shifts[0].id] : []);
    reset({
      full_name: "",
      phone: "",
      category: "caretaker",
      address: "",
      employment_type: "daily",
      daily_wage: 500,
      hourly_wage: 0,
      monthly_wage: 0,
      joining_date: new Date().toISOString().slice(0, 10),
      status: "active",
      notes: "",
      shift_ids: [],
    });
    setModalOpen(true);
  };

  const openEditModal = (worker: Worker) => {
    setEditingWorker(worker);
    const assigned = workerShifts
      .filter((ws) => ws.worker_id === worker.id && !ws.effective_until)
      .map((ws) => ws.shift_id);
    setSelectedShiftIds(assigned);
    reset({
      full_name: worker.full_name,
      phone: worker.phone ?? "",
      category: worker.category,
      address: worker.address ?? "",
      employment_type: worker.employment_type,
      daily_wage: worker.daily_wage,
      hourly_wage: worker.hourly_wage,
      monthly_wage: worker.monthly_wage,
      joining_date: worker.joining_date,
      status: worker.status,
      notes: worker.notes ?? "",
      shift_ids: assigned,
    });
    setModalOpen(true);
  };

  const toggleShiftSelection = (shiftId: string) => {
    setSelectedShiftIds((prev) =>
      prev.includes(shiftId)
        ? prev.filter((id) => id !== shiftId)
        : [...prev, shiftId]
    );
  };

  const onSubmit = async (rawValues: WorkerFormValues) => {
    if (!activeHousehold) return;
    const values = workerSchema.parse({
      ...rawValues,
      shift_ids: selectedShiftIds,
    });

    const supabase = createClient();

    if (editingWorker) {
      const { data: updated, error } = await supabase
        .from("workers")
        .update({
          full_name: values.full_name,
          phone: values.phone,
          category: values.category,
          address: values.address ?? "",
          employment_type: values.employment_type,
          daily_wage: values.daily_wage,
          hourly_wage: values.hourly_wage,
          monthly_wage: values.monthly_wage,
          joining_date: values.joining_date,
          status: values.status,
          notes: values.notes ?? "",
        })
        .eq("id", editingWorker.id)
        .select("*")
        .single();

      if (error || !updated) {
        toastError("Failed to update worker", error?.message);
        return;
      }

      // Sync active shift assignments
      await supabase
        .from("worker_shifts")
        .delete()
        .eq("worker_id", editingWorker.id)
        .is("effective_until", null);

      if (selectedShiftIds.length > 0) {
        const { data: insertedShifts } = await supabase
          .from("worker_shifts")
          .insert(
            selectedShiftIds.map((shiftId) => ({
              household_id: activeHousehold.id,
              worker_id: editingWorker.id,
              shift_id: shiftId,
              effective_from: values.joining_date,
            }))
          )
          .select("*, shift:shifts(*)");

        setWorkerShifts((prev) => [
          ...prev.filter(
            (ws) => !(ws.worker_id === editingWorker.id && !ws.effective_until)
          ),
          ...((insertedShifts ?? []) as WorkerShift[]),
        ]);
      } else {
        setWorkerShifts((prev) =>
          prev.filter(
            (ws) => !(ws.worker_id === editingWorker.id && !ws.effective_until)
          )
        );
      }

      await recordAuditLog(supabase, {
        householdId: activeHousehold.id,
        userId: user?.id ?? null,
        action: "update_worker",
        entityType: "worker",
        entityId: editingWorker.id,
        oldValues: editingWorker as unknown as Record<string, unknown>,
        newValues: updated as unknown as Record<string, unknown>,
      });

      setWorkers((prev) =>
        prev.map((w) => (w.id === editingWorker.id ? (updated as Worker) : w))
      );
      success("Worker updated", `${values.full_name}'s details were saved.`);
      setModalOpen(false);
      router.refresh();
      return;
    }

    const { data: created, error } = await supabase
      .from("workers")
      .insert({
        household_id: activeHousehold.id,
        full_name: values.full_name,
        phone: values.phone,
        category: values.category,
        address: values.address ?? "",
        employment_type: values.employment_type,
        daily_wage: values.daily_wage,
        hourly_wage: values.hourly_wage,
        monthly_wage: values.monthly_wage,
        joining_date: values.joining_date,
        status: values.status,
        notes: values.notes ?? "",
      })
      .select("*")
      .single();

    if (error || !created) {
      toastError("Failed to add worker", error?.message);
      return;
    }

    if (selectedShiftIds.length > 0) {
      const { data: insertedShifts } = await supabase
        .from("worker_shifts")
        .insert(
          selectedShiftIds.map((shiftId) => ({
            household_id: activeHousehold.id,
            worker_id: created.id,
            shift_id: shiftId,
            effective_from: values.joining_date,
          }))
        )
        .select("*, shift:shifts(*)");

      if (insertedShifts) {
        setWorkerShifts((prev) => [
          ...prev,
          ...(insertedShifts as WorkerShift[]),
        ]);
      }
    }

    await recordAuditLog(supabase, {
      householdId: activeHousehold.id,
      userId: user?.id ?? null,
      action: "create_worker",
      entityType: "worker",
      entityId: created.id,
      newValues: created as unknown as Record<string, unknown>,
    });

    setWorkers((prev) => [created as Worker, ...prev]);
    success("Worker added", `${values.full_name} is now in your workforce.`);
    setModalOpen(false);
    router.refresh();
  };

  const handleToggleStatus = async (worker: Worker) => {
    if (!activeHousehold) return;
    setTogglingId(worker.id);
    const nextStatus = worker.status === "active" ? "inactive" : "active";
    try {
      const supabase = createClient();
      const { data: updated, error } = await supabase
        .from("workers")
        .update({ status: nextStatus })
        .eq("id", worker.id)
        .select("*")
        .single();

      if (error || !updated) {
        toastError("Status update failed", error?.message);
        return;
      }

      await recordAuditLog(supabase, {
        householdId: activeHousehold.id,
        userId: user?.id ?? null,
        action: nextStatus === "inactive" ? "deactivate_worker" : "reactivate_worker",
        entityType: "worker",
        entityId: worker.id,
        oldValues: { status: worker.status },
        newValues: { status: nextStatus },
      });

      setWorkers((prev) =>
        prev.map((w) => (w.id === worker.id ? (updated as Worker) : w))
      );
      success(
        nextStatus === "active" ? "Worker reactivated" : "Worker deactivated",
        `${worker.full_name} is now ${nextStatus}.`
      );
      router.refresh();
    } finally {
      setTogglingId(null);
    }
  };

  const filteredWorkers = useMemo(() => {
    return workers.filter((w) => {
      const matchesSearch =
        !search.trim() ||
        w.full_name.toLowerCase().includes(search.toLowerCase()) ||
        (w.phone ?? "").toLowerCase().includes(search.toLowerCase());
      const matchesCat =
        categoryFilter === "all" || w.category === categoryFilter;
      const matchesStatus =
        statusFilter === "all" || w.status === statusFilter;
      return matchesSearch && matchesCat && matchesStatus;
    });
  }, [workers, search, categoryFilter, statusFilter]);

  const getWorkerShiftNames = (workerId: string) => {
    const ids = workerShifts
      .filter((ws) => ws.worker_id === workerId && !ws.effective_until)
      .map((ws) => ws.shift_id);
    return shifts.filter((s) => ids.includes(s.id)).map((s) => s.shift_name);
  };

  const currency = activeHousehold?.currency || "INR";

  const formatWageLabel = (w: Worker) => {
    if (w.employment_type === "daily") {
      return `${formatCurrency(w.daily_wage, currency)} / day`;
    }
    if (w.employment_type === "hourly") {
      return `${formatCurrency(w.hourly_wage, currency)} / hr`;
    }
    return `${formatCurrency(w.monthly_wage, currency)} / mo`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Workers
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Manage domestic staff, wage rates, shift assignments, and active
            status.
          </p>
        </div>
        <Button onClick={openCreateModal} icon={<Plus className="h-4 w-4" />}>
          Add Worker
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or phone..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by role"
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
          >
            <option value="all">All Roles</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </Card>

      {/* Workers List */}
      {filteredWorkers.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={
            workers.length === 0
              ? "No workers added yet"
              : "No matching workers found"
          }
          description={
            workers.length === 0
              ? "Add your household caretakers, cooks, drivers, or cleaners to start marking attendance."
              : "Try clearing your search or changing the role/status filter."
          }
          action={
            workers.length === 0 ? (
              <Button
                onClick={openCreateModal}
                icon={<Plus className="h-4 w-4" />}
              >
                Add First Worker
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wider text-slate-500 dark:border-emerald-950/50 dark:bg-[#0e1714] dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Worker</th>
                  <th className="px-4 py-3.5 font-semibold">Role</th>
                  <th className="px-4 py-3.5 font-semibold">Shifts</th>
                  <th className="px-4 py-3.5 font-semibold">Wage Rate</th>
                  <th className="px-4 py-3.5 font-semibold">Status</th>
                  <th className="px-5 py-3.5 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/40">
                {filteredWorkers.map((worker) => {
                  const shiftNames = getWorkerShiftNames(worker.id);
                  return (
                    <tr
                      key={worker.id}
                      className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/20"
                    >
                      <td className="px-5 py-4">
                        <Link
                          href={`/workers/${worker.id}`}
                          className="font-semibold text-slate-900 hover:text-emerald-700 dark:text-white dark:hover:text-emerald-400"
                        >
                          {worker.full_name}
                        </Link>
                        <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                          {worker.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3" />
                              {worker.phone}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {formatDate(worker.joining_date)}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <Badge tone="neutral">
                          {capitalizeLabel(worker.category)}
                        </Badge>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap gap-1">
                          {shiftNames.length === 0 ? (
                            <span className="text-xs text-slate-400">
                              Unassigned
                            </span>
                          ) : (
                            shiftNames.map((name) => (
                              <Badge key={name} tone="blue">
                                {name}
                              </Badge>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {formatWageLabel(worker)}
                        </p>
                        <p className="text-xs capitalize text-slate-500">
                          {worker.employment_type} wage
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <Badge
                          tone={
                            worker.status === "active" ? "emerald" : "slate"
                          }
                        >
                          {capitalizeLabel(worker.status)}
                        </Badge>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/workers/${worker.id}`}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            title="View Profile"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Profile</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => openEditModal(worker)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            title="Edit Worker"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={togglingId === worker.id}
                            onClick={() => handleToggleStatus(worker)}
                            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition ${
                              worker.status === "active"
                                ? "border-amber-200 text-amber-700 hover:bg-amber-50 dark:border-amber-900/60 dark:text-amber-300"
                                : "border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900/60 dark:text-emerald-300"
                            }`}
                            title={
                              worker.status === "active"
                                ? "Deactivate Worker"
                                : "Reactivate Worker"
                            }
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span className="hidden md:inline">
                              {worker.status === "active"
                                ? "Deactivate"
                                : "Activate"}
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Add / Edit Worker Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingWorker ? "Edit Worker" : "Add New Worker"}
        description="Configure role, wage rules, and shift assignments."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Full Name *
              </label>
              <input
                type="text"
                placeholder="Ravi Sharma"
                {...register("full_name")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
              {errors.full_name && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.full_name.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Phone Number
              </label>
              <input
                type="text"
                placeholder="+91 98765 43210"
                {...register("phone")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Worker Category *
              </label>
              <select
                {...register("category")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Joining Date *
              </label>
              <input
                type="date"
                {...register("joining_date")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Employment Type *
              </label>
              <select
                {...register("employment_type")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              >
                <option value="daily">Daily Wage</option>
                <option value="hourly">Hourly Wage</option>
                <option value="monthly">Monthly Salary</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Status
              </label>
              <select
                {...register("status")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          {/* Wage Inputs */}
          <div className="grid gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-3 dark:border-emerald-950/60 dark:bg-[#0e1714]">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Daily Wage ({currency}){employmentType === "daily" ? " *" : ""}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                {...register("daily_wage")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
              {errors.daily_wage && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.daily_wage.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Hourly Wage ({currency}){employmentType === "hourly" ? " *" : ""}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                {...register("hourly_wage")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
              {errors.hourly_wage && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.hourly_wage.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Monthly Wage ({currency})
                {employmentType === "monthly" ? " *" : ""}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                {...register("monthly_wage")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
              {errors.monthly_wage && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.monthly_wage.message}
                </p>
              )}
            </div>
          </div>

          {/* Assigned Shifts */}
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Assigned Shifts (supports multiple shifts)
            </label>
            <div className="flex flex-wrap gap-2">
              {shifts.map((shift) => {
                const checked = selectedShiftIds.includes(shift.id);
                return (
                  <button
                    key={shift.id}
                    type="button"
                    onClick={() => toggleShiftSelection(shift.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                      checked
                        ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/70 dark:text-emerald-200"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0b1210] dark:text-slate-300"
                    }`}
                  >
                    {shift.shift_name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Address (optional)
            </label>
            <input
              type="text"
              placeholder="Residential address"
              {...register("address")}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Additional Notes
            </label>
            <textarea
              rows={2}
              placeholder="Shift instructions, duties, or emergency contact..."
              {...register("notes")}
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {editingWorker ? "Save Changes" : "Add Worker"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
