import Link from "next/link";
import { Database, Terminal, ArrowRight } from "lucide-react";

export function SetupNotice({
  compact = false,
}: {
  compact?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border border-amber-200 bg-amber-50/80 p-5 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100 ${
        compact ? "" : "mx-auto max-w-2xl"
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300">
          <Database className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">
            Supabase Environment Variables Not Configured
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-amber-900/80 dark:text-amber-200/80">
            WageNest requires a live Supabase project for authentication,
            household isolation (RLS), and payroll persistence. No mock database
            data is substituted.
          </p>
          <div className="mt-3 rounded-xl bg-white/80 p-3 font-mono text-xs text-slate-800 dark:bg-black/30 dark:text-slate-200">
            <div className="mb-1 flex items-center gap-1.5 font-sans text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <Terminal className="h-3.5 w-3.5" />
              Add to .env.local
            </div>
            <div>NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co</div>
            <div>NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key</div>
          </div>
          <p className="mt-2.5 text-xs text-amber-900/80 dark:text-amber-200/80">
            Then run{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] dark:bg-amber-900/50">
              supabase/migrations/0001_initial_schema.sql
            </code>{" "}
            and{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] dark:bg-amber-900/50">
              0002_rls_policies.sql
            </code>{" "}
            in your Supabase SQL Editor.
          </p>
          {!compact && (
            <div className="mt-4">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
              >
                Back to WageNest Home <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
