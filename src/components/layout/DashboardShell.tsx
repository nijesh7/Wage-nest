"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  CalendarCheck2,
  Clock,
  Calculator,
  HandCoins,
  CreditCard,
  BarChart3,
  Settings,
  IndianRupee,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  ChevronDown,
  Building2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { useHousehold } from "@/components/providers/HouseholdProvider";
import { useTheme } from "@/components/providers/ThemeProvider";
import { useToast } from "@/components/providers/ToastProvider";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/workers", label: "Workers", icon: Users },
  { href: "/attendance", label: "Attendance", icon: CalendarCheck2 },
  { href: "/shifts", label: "Shifts", icon: Clock },
  { href: "/payroll", label: "Salary & Payroll", icon: Calculator },
  { href: "/advances", label: "Advances", icon: HandCoins },
  { href: "/payments", label: "Payments", icon: CreditCard },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, profile, households, activeHousehold, switchHousehold } =
    useHousehold();
  const { theme, toggleTheme } = useTheme();
  const { success } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const handleLogout = async () => {
    if (!isSupabaseConfigured()) {
      router.push("/login");
      return;
    }
    const supabase = createClient();
    await supabase.auth.signOut();
    success("Signed out", "You have been safely logged out.");
    router.push("/login");
    router.refresh();
  };

  const displayName =
    profile?.full_name || user?.email?.split("@")[0] || "Administrator";
  const initials = displayName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const renderSidebarLinks = (onNavigate?: () => void) => (
    <nav className="flex-1 space-y-1 px-3 py-4">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active =
          pathname === item.href ||
          (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              active
                ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-100"
            }`}
          >
            <Icon
              className={`h-4 w-4 shrink-0 ${
                active
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-slate-400 dark:text-slate-500"
              }`}
            />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-[#f8faf9] text-slate-900 dark:bg-[#0b1210] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200/80 bg-white lg:flex dark:border-emerald-950/60 dark:bg-[#101915] print:hidden">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-100 px-5 dark:border-emerald-950/50">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-xs">
            <IndianRupee className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              WageNest
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Household Payroll
            </p>
          </div>
        </div>

        {/* Household Switcher */}
        {households.length > 0 && (
          <div className="border-b border-slate-100 px-3 py-3 dark:border-emerald-950/50">
            <label className="mb-1 flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <Building2 className="h-3 w-3" />
              Active Household
            </label>
            <select
              aria-label="Active Household"
              value={activeHousehold?.id ?? ""}
              onChange={(e) => switchHousehold(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-600 dark:border-emerald-950/60 dark:bg-[#14201b] dark:text-slate-100"
            >
              {households.map((hh) => (
                <option key={hh.id} value={hh.id}>
                  {hh.household_name}
                </option>
              ))}
            </select>
          </div>
        )}

        {renderSidebarLinks()}

        <div className="border-t border-slate-100 p-3 dark:border-emerald-950/50">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-red-50 hover:text-red-700 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-300"
          >
            <LogOut className="h-4 w-4" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl dark:bg-[#101915]">
            <div className="flex h-16 items-center justify-between border-b border-slate-100 px-4 dark:border-emerald-950/50">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-700 text-white">
                  <IndianRupee className="h-4 w-4" />
                </div>
                <span className="text-base font-bold">WageNest</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {households.length > 0 && (
              <div className="border-b border-slate-100 px-3 py-3 dark:border-emerald-950/50">
                <select
                  aria-label="Active Household"
                  value={activeHousehold?.id ?? ""}
                  onChange={(e) => {
                    switchHousehold(e.target.value);
                    setMobileOpen(false);
                  }}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 dark:border-emerald-950/60 dark:bg-[#14201b] dark:text-slate-100"
                >
                  {households.map((hh) => (
                    <option key={hh.id} value={hh.id}>
                      {hh.household_name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {renderSidebarLinks(() => setMobileOpen(false))}

            <div className="border-t border-slate-100 p-3 dark:border-emerald-950/50">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <LogOut className="h-4 w-4" />
                <span>Log out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6 dark:border-emerald-950/60 dark:bg-[#101915]/85 print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {activeHousehold?.household_name ?? "WageNest Workspace"}
              </p>
              <p className="hidden text-[11px] text-slate-500 sm:block dark:text-slate-400">
                Every Worker. Every Shift. Every Payment. One Place.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-emerald-950/60 dark:bg-[#14201b] dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
              title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
            >
              {theme === "light" ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-left transition hover:bg-slate-50 dark:border-emerald-950/60 dark:bg-[#14201b] dark:hover:bg-slate-800"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-700 text-xs font-bold text-white">
                  {initials}
                </span>
                <div className="hidden sm:block">
                  <p className="max-w-[140px] truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {displayName}
                  </p>
                  <p className="max-w-[140px] truncate text-[10px] text-slate-500 dark:text-slate-400">
                    {user?.email ?? "Setup Mode"}
                  </p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setProfileOpen(false)}
                  />
                  <div className="absolute right-0 z-20 mt-2 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-emerald-950/70 dark:bg-[#121c18]">
                    <div className="border-b border-slate-100 px-3 py-2 dark:border-emerald-950/60">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {displayName}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {user?.email}
                      </p>
                    </div>
                    <Link
                      href="/settings"
                      onClick={() => setProfileOpen(false)}
                      className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Household &amp; Account Settings
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        handleLogout();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Log out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-24 sm:p-6 lg:pb-8">
          {children}
        </main>

        {/* Mobile Bottom Quick Bar */}
        <nav className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white/95 py-2 backdrop-blur-md lg:hidden dark:border-emerald-950/60 dark:bg-[#101915]/95 print:hidden">
          {[
            { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
            { href: "/attendance", label: "Attendance", icon: CalendarCheck2 },
            { href: "/workers", label: "Workers", icon: Users },
            { href: "/payroll", label: "Payroll", icon: Calculator },
            { href: "/payments", label: "Pay", icon: CreditCard },
          ].map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                  active
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
