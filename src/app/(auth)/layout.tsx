import Link from "next/link";
import { IndianRupee } from "lucide-react";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#f8faf9] px-4 py-10 dark:bg-[#0b1210]">
      <div className="mx-auto w-full max-w-md">
        <Link
          href="/"
          className="mb-6 flex items-center justify-center gap-2.5"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-xs">
            <IndianRupee className="h-5 w-5" />
          </div>
          <div className="text-left">
            <p className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              WageNest
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Household Workforce &amp; Payroll
            </p>
          </div>
        </Link>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8 dark:border-emerald-950/60 dark:bg-[#121c18]">
          {children}
        </div>
      </div>
    </div>
  );
}
