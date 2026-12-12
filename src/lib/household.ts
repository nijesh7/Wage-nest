import { cookies } from "next/headers";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Household, Profile } from "@/types/database";

export const ACTIVE_HOUSEHOLD_COOKIE = "wagenest_household_id";

export interface ServerSessionContext {
  configured: boolean;
  user: { id: string; email: string } | null;
  profile: Profile | null;
  households: Household[];
  activeHousehold: Household | null;
}

export async function getServerSessionContext(): Promise<ServerSessionContext> {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      user: null,
      profile: null,
      households: [],
      activeHousehold: null,
    };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      configured: false,
      user: null,
      profile: null,
      households: [],
      activeHousehold: null,
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      configured: true,
      user: null,
      profile: null,
      households: [],
      activeHousehold: null,
    };
  }

  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("household_members")
      .select("household_id, households(*)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
  ]);

  const households: Household[] = [];
  if (memberships) {
    for (const row of memberships) {
      const h = (row as unknown as { households: Household | null }).households;
      if (h) households.push(h);
    }
  }

  const cookieStore = await cookies();
  const preferredId = cookieStore.get(ACTIVE_HOUSEHOLD_COOKIE)?.value;
  const activeHousehold =
    households.find((h) => h.id === preferredId) ?? households[0] ?? null;

  return {
    configured: true,
    user: { id: user.id, email: user.email ?? "" },
    profile: (profile as Profile | null) ?? null,
    households,
    activeHousehold,
  };
}
