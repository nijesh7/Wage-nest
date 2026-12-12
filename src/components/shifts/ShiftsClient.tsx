"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Clock, Plus, Edit3, Trash2, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { shiftSchema } from "@/lib/validations";
import { formatTime } from "@/lib/format";
import { useHousehold } from "@/components/providers/HouseholdProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import type { Shift, Worker, WorkerShift } from "@/types/database";

type ShiftFormValues = z.infer<typeof shiftSchema>;

export function ShiftsClient({
  initialShifts,
  workers,
  initialWorkerShifts,
}: {
  initialShifts: Shift[];
  workers: Worker[];
  initialWorkerShifts: WorkerShift[];
}) {
  const router = useRouter();
  const { activeHousehold } = useHousehold();
  const { success, error: toastError } = useToast();

  const [shifts, setShifts] = useState<Shift[]>(initialShifts);
  const [workerShifts, setWorkerShifts] =
    useState<WorkerShift[]>(initialWorkerShifts);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [assignModalShift, setAssignModalShift] = useState<Shift | null>(null);
  const [assignWorkerId, setAssignWorkerId] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ShiftFormValues>({
    resolver: zodResolver(shiftSchema),
    defaultValues: {
      shift_name: "",
      start_time: "08:00",
      end_time: "12:00",
    },
  });

  const openCreateModal = () => {
    setEditingShift(null);
    reset({ shift_name: "", start_time: "08:00", end_time: "12:00" });
    setModalOpen(true);
  };

  const openEditModal = (shift: Shift) => {
    setEditingShift(shift);
    reset({
      shift_name: shift.shift_name,
      start_time: shift.start_time.slice(0, 5),
      end_time: shift.end_time.slice(0, 5),
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: ShiftFormValues) => {
    if (!activeHousehold) return;
    const supabase = createClient();

    if (editingShift) {
      const { data: updated, error } = await supabase
        .from("shifts")
        .update({
          shift_name: values.shift_name,
          start_time: values.start_time,
          end_time: values.end_time,
        })
        .eq("id", editingShift.id)
        .select("*")
        .single();

      if (error || !updated) {
        toastError("Failed to update shift", error?.message);
        return;
      }

      setShifts((prev) =>
        prev.map((s) => (s.id === editingShift.id ? (updated as Shift) : s))
      );
      success("Shift updated", `${values.shift_name} timing saved.`);
      setModalOpen(false);
      router.refresh();
      return;
    }

    const { data: created, error } = await supabase
      .from("shifts")
      .insert({
        household_id: activeHousehold.id,
        shift_name: values.shift_name,
        start_time: values.start_time,
        end_time: values.end_time,
        is_default: false,
      })
      .select("*")
      .single();

    if (error || !created) {
      toastError("Could not create shift", error?.message);
      return;
    }

    setShifts((prev) => [...prev, created as Shift]);
    success("Shift created", `${values.shift_name} added to your household.`);
    setModalOpen(false);
    router.refresh();
  };

  const handleDeleteShift = async (shift: Shift) => {
    const supabase = createClient();
    const { error } = await supabase.from("shifts").delete().eq("id", shift.id);
    if (error) {
      toastError("Cannot delete shift", error.message);
      return;
    }
    setShifts((prev) => prev.filter((s) => s.id !== shift.id));
    setWorkerShifts((prev) => prev.filter((ws) => ws.shift_id !== shift.id));
    success("Shift deleted", `${shift.shift_name} removed.`);
    router.refresh();
  };

  const handleAssignWorker = async () => {
    if (!activeHousehold || !assignModalShift || !assignWorkerId) return;
    const alreadyAssigned = workerShifts.some(
      (ws) =>
        ws.shift_id === assignModalShift.id &&
        ws.worker_id === assignWorkerId &&
        !ws.effective_until
    );
    if (alreadyAssigned) {
      toastError("Already assigned", "This worker is already on this shift.");
      return;
    }

    const supabase = createClient();
    const { data, error } = await supabase
      .from("worker_shifts")
      .insert({
        household_id: activeHousehold.id,
        worker_id: assignWorkerId,
        shift_id: assignModalShift.id,
        effective_from: new Date().toISOString().slice(0, 10),
      })
      .select("*, worker:workers(*)")
      .single();

    if (error || !data) {
      toastError("Assignment failed", error?.message);
      return;
    }

    setWorkerShifts((prev) => [...prev, data as WorkerShift]);
    setAssignWorkerId("");
    success("Worker assigned", `Added to ${assignModalShift.shift_name}.`);
    router.refresh();
  };

  const handleUnassign = async (wsId: string) => {
    const supabase = createClient();
    const { error } = await supabase
      .from("worker_shifts")
      .delete()
      .eq("id", wsId);
    if (error) {
      toastError("Failed to remove worker", error.message);
      return;
    }
    setWorkerShifts((prev) => prev.filter((ws) => ws.id !== wsId));
    success("Assignment removed");
    router.refresh();
  };

  const activeWorkers = workers.filter((w) => w.status === "active");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Shifts
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Configure Morning, Afternoon, Evening, Night, Full Day, or custom
            shifts and assign workers independently.
          </p>
        </div>
        <Button onClick={openCreateModal} icon={<Plus className="h-4 w-4" />}>
          Create Custom Shift
        </Button>
      </div>

      {shifts.length === 0 ? (
        <EmptyState
          icon={<Clock className="h-6 w-6" />}
          title="No shifts configured"
          description="Create shifts such as Morning, Evening, or Full Day to organize worker attendance."
          action={
            <Button
              onClick={openCreateModal}
              icon={<Plus className="h-4 w-4" />}
            >
              Add Shift
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shifts.map((shift) => {
            const assigned = workerShifts.filter(
              (ws) => ws.shift_id === shift.id && !ws.effective_until
            );
            return (
              <Card key={shift.id} className="flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                          {shift.shift_name}
                        </h2>
                        {shift.is_default && (
                          <Badge tone="emerald">Default</Badge>
                        )}
                      </div>
                      <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <Clock className="h-3.5 w-3.5" />
                        {formatTime(shift.start_time)} –{" "}
                        {formatTime(shift.end_time)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(shift)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                        title="Edit shift timing"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      {!shift.is_default && (
                        <button
                          type="button"
                          onClick={() => handleDeleteShift(shift)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50"
                          title="Delete custom shift"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 border-t border-slate-100 pt-3 dark:border-emerald-950/50">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Assigned Workers ({assigned.length})
                    </p>
                    {assigned.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        No workers assigned to this shift.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {assigned.map((ws) => {
                          const w = workers.find(
                            (item) => item.id === ws.worker_id
                          );
                          return (
                            <span
                              key={ws.id}
                              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              {w?.full_name ?? "Worker"}
                              <button
                                type="button"
                                onClick={() => handleUnassign(ws.id)}
                                className="ml-0.5 text-slate-400 hover:text-red-600"
                                title="Remove from shift"
                              >
                                ×
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    icon={<UserPlus className="h-3.5 w-3.5" />}
                    onClick={() => {
                      setAssignModalShift(shift);
                      setAssignWorkerId(activeWorkers[0]?.id ?? "");
                    }}
                    className="w-full"
                  >
                    Assign Worker
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Shift Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingShift ? "Edit Shift" : "Create Custom Shift"}
        description="Define shift name and standard start/end hours."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Shift Name *
            </label>
            <input
              type="text"
              placeholder="e.g. Early Morning Cook"
              {...register("shift_name")}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
            />
            {errors.shift_name && (
              <p className="mt-1 text-xs text-red-600">
                {errors.shift_name.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Start Time *
              </label>
              <input
                type="time"
                {...register("start_time")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                End Time *
              </label>
              <input
                type="time"
                {...register("end_time")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              />
            </div>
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
              {editingShift ? "Save Shift" : "Create Shift"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign Worker to Shift Modal */}
      <Modal
        open={Boolean(assignModalShift)}
        onClose={() => setAssignModalShift(null)}
        title={`Assign Worker to ${assignModalShift?.shift_name ?? ""}`}
        description="Workers can hold multiple shifts on the same date."
      >
        <div className="space-y-4">
          {activeWorkers.length === 0 ? (
            <p className="text-xs text-slate-500">
              No active workers available. Add an active worker first.
            </p>
          ) : (
            <>
              <select
                value={assignWorkerId}
                onChange={(e) => setAssignWorkerId(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-[#0b1210] dark:text-white"
              >
                {activeWorkers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.full_name} ({w.category})
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAssignModalShift(null)}
                >
                  Close
                </Button>
                <Button type="button" onClick={handleAssignWorker}>
                  Assign to Shift
                </Button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
