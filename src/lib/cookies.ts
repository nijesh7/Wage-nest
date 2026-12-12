export function setActiveHouseholdCookie(householdId: string) {
  if (typeof document === "undefined") return;
  document.cookie = `wagenest_household_id=${householdId}; path=/; max-age=31536000; SameSite=Lax`;
}
