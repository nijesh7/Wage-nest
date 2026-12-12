import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck2,
  Clock,
  IndianRupee,
  ShieldCheck,
  Users,
  Wallet,
  FileSpreadsheet,
  CheckCircle2,
} from "lucide-react";
import { getServerSessionContext } from "@/lib/household";

export default async function LandingPage() {
  const session = await getServerSessionContext();
  const isLoggedIn = Boolean(session.user);

  return (
    <div className="min-h-screen bg-[#f8faf9] text-slate-900 dark:bg-[#0b1210] dark:text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-emerald-950/60 dark:bg-[#0b1210]/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-xs">
              <IndianRupee className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                WageNest
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-3">
            {isLoggedIn ? (
              <Link
                href="/dashboard"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-sm font-medium text-white shadow-xs transition hover:bg-emerald-800"
              >
                Open Dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex h-9 items-center rounded-xl px-3.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Log in
                </Link>
                <Link
                  href="/register"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-sm font-medium text-white shadow-xs transition hover:bg-emerald-800"
                >
                  Get Started <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main>
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Household Workforce &amp; Payroll SaaS
            </div>
            <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
              Every Worker. Every Shift. Every Payment.{" "}
              <span className="text-emerald-700 dark:text-emerald-400">
                One Place.
              </span>
            </h1>
            <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
              Manage household caretakers, cooks, drivers, cleaners, and
              security staff with independent shift attendance, advance
              deductions, and accurate monthly salary settlements.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href={isLoggedIn ? "/dashboard" : "/register"}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 sm:w-auto"
              >
                {isLoggedIn ? "Go to Dashboard" : "Create Household Account"}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-6 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 sm:w-auto dark:border-slate-700 dark:bg-[#121c18] dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Sign in to Workspace
              </Link>
            </div>
          </div>

          {/* Transparent Payroll Example Card */}
          <div className="mt-14 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-emerald-950/60 dark:bg-[#121c18]">
            <div className="grid gap-8 lg:grid-cols-2 lg:items-center">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Built for Real Households
                </span>
                <h2 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                  Morning &amp; Evening Shifts Tracked Independently
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Suppose your household employs two caretakers at ₹500/day —
                  Ravi for the Morning shift and Kumar for the Evening shift.
                  Mark each shift in seconds on mobile, deduct advances once,
                  and settle salaries transparently.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    Never auto-marks unmarked days as absent
                  </li>
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    Prevents double-counting advances or duplicate payroll runs
                  </li>
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    Complete household isolation with PostgreSQL Row Level Security
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                <div className="flex items-center justify-between border-b border-emerald-200/70 pb-3 dark:border-emerald-900/60">
                  <div>
                    <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                      Sample Payroll Breakdown
                    </p>
                    <p className="text-base font-bold text-slate-900 dark:text-white">
                      Ravi Sharma · Morning Caretaker
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-xs font-semibold text-white">
                    ₹500/day
                  </span>
                </div>
                <div className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-300">
                      25 Present Days × ₹500
                    </span>
                    <span className="font-medium text-slate-900 dark:text-white">
                      ₹12,500.00
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-300">
                      2 Half Days × ₹250
                    </span>
                    <span className="font-medium text-slate-900 dark:text-white">
                      ₹500.00
                    </span>
                  </div>
                  <div className="flex justify-between text-amber-700 dark:text-amber-300">
                    <span>Advance Payments Deducted</span>
                    <span>- ₹2,000.00</span>
                  </div>
                  <div className="flex justify-between text-red-700 dark:text-red-300">
                    <span>Other Deductions</span>
                    <span>- ₹500.00</span>
                  </div>
                  <div className="flex justify-between border-t border-emerald-200/70 pt-3 text-base font-bold text-emerald-800 dark:border-emerald-900/60 dark:text-emerald-300">
                    <span>Final Payable</span>
                    <span>₹10,500.00</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Core Modules Grid */}
          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Users,
                title: "Worker Profiles",
                desc: "Store daily, hourly, or monthly wage structures, contact details, joining dates, and role categories.",
              },
              {
                icon: Clock,
                title: "Flexible Shifts",
                desc: "Preconfigured Morning, Afternoon, Evening, Night, and Full Day shifts plus custom household shifts.",
              },
              {
                icon: CalendarCheck2,
                title: "Mobile Attendance",
                desc: "Mark Present, Absent, Half-Day, or Leave per worker and shift with full correction audit logs.",
              },
              {
                icon: IndianRupee,
                title: "Automated Payroll",
                desc: "Calculate earned pay, deductions, and historical wage snapshots with zero duplicate periods.",
              },
              {
                icon: Wallet,
                title: "Advances & Settlements",
                desc: "Track cash, UPI, and bank transfer advances separately from partial or full salary payments.",
              },
              {
                icon: FileSpreadsheet,
                title: "CSV & Print Reports",
                desc: "Export monthly attendance, pending balances, and household workforce expense reports anytime.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-emerald-950/60 dark:bg-[#121c18]"
                >
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
