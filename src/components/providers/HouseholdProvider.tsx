"use client";

import React, { createContext, useContext, useState } from "react";
import { useRouter } from "next/navigation";
import type { Household, Profile } from "@/types/database";

interface HouseholdContextValue {
  user: { id: string; email: string } | null;
  profile: Profile | null;
  households: Household[];
  activeHousehold: Household | null;
  switchHousehold: (householdId: string) => void;
  setHouseholdsList: (households: Household[]) => void;
  updateActiveHousehold: (updated: Household) => void;
}

const HouseholdContext = createContext<HouseholdContextValue>({
  user: null,
  profile: null,
  households: [],
  activeHousehold: null,
  switchHousehold: () => {},
  setHouseholdsList: () => {},
  updateActiveHousehold: () => {},
});

export function HouseholdProvider({
  initialUser,
  initialProfile,
  initialHouseholds,
  initialActiveHousehold,
  children,
}: {
  initialUser: { id: string; email: string } | null;
  initialProfile: Profile | null;
  initialHouseholds: Household[];
  initialActiveHousehold: Household | null;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [households, setHouseholds] = useState<Household[]>(initialHouseholds);
  const [activeHousehold, setActiveHousehold] = useState<Household | null>(
    initialActiveHousehold
  );

  const switchHousehold = (householdId: string) => {
    const found = households.find((h) => h.id === householdId);
    if (!found) return;
    document.cookie = `wagenest_household_id=${householdId}; path=/; max-age=31536000; SameSite=Lax`;
    setActiveHousehold(found);
    router.refresh();
  };

  const setHouseholdsList = (next: Household[]) => {
    setHouseholds(next);
    if (next.length > 0 && !next.some((h) => h.id === activeHousehold?.id)) {
      setActiveHousehold(next[0]);
      document.cookie = `wagenest_household_id=${next[0].id}; path=/; max-age=31536000; SameSite=Lax`;
    }
  };

  const updateActiveHousehold = (updated: Household) => {
    setActiveHousehold(updated);
    setHouseholds((prev) =>
      prev.map((h) => (h.id === updated.id ? updated : h))
    );
  };

  return (
    <HouseholdContext.Provider
      value={{
        user: initialUser,
        profile: initialProfile,
        households,
        activeHousehold,
        switchHousehold,
        setHouseholdsList,
        updateActiveHousehold,
      }}
    >
      {children}
    </HouseholdContext.Provider>
  );
}

export function useHousehold() {
  return useContext(HouseholdContext);
}
