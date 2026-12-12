import type { SupabaseClient } from "@supabase/supabase-js";

export interface AuditLogInput {
  householdId: string;
  userId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
}

export async function recordAuditLog(
  supabase: SupabaseClient,
  input: AuditLogInput
): Promise<void> {
  const { error } = await supabase.from("audit_logs").insert({
    household_id: input.householdId,
    user_id: input.userId,
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId,
    old_values: input.oldValues ?? null,
    new_values: input.newValues ?? null,
  });

  if (error) {
    console.error("Failed to record audit log:", error.message);
  }
}
