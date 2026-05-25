"use client";

import { useState } from "react";
import { Calculator, Users, Briefcase, AlertTriangle, LogOut } from "lucide-react";
import { PayrollView } from "@/components/PayrollView";
import { WorkersView } from "@/components/WorkersView";
import { ClientsView } from "@/components/ClientsView";
import { isSupabaseConfigured } from "@/lib/supabase";
import { cn } from "@/lib/utils";

type Tab = "payroll" | "workers" | "clients";

const tabs: Array<{ id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "payroll", label: "Payroll", icon: Calculator },
  { id: "workers", label: "Workers", icon: Users },
  { id: "clients", label: "Clients", icon: Briefcase },
];

async function signOut() {
  await fetch("/api/logout", { method: "POST" });
  window.location.href = "/login";
}

export default function HomePage() {
  const [tab, setTab] = useState<Tab>("payroll");

  if (!isSupabaseConfigured) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center px-4 py-16">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <h1 className="text-lg font-semibold text-amber-900">
                Supabase isn't configured yet
              </h1>
              <p className="mt-2 text-sm text-amber-800">
                Copy <code className="rounded bg-amber-100 px-1.5 py-0.5">.env.local.example</code>{" "}
                to <code className="rounded bg-amber-100 px-1.5 py-0.5">.env.local</code> and fill
                in your <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, then restart the dev server.
              </p>
              <p className="mt-2 text-sm text-amber-800">
                Full setup steps in the README.
              </p>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-4 py-6 md:px-6 md:py-8">
      {/* App header */}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 text-white">
            <Calculator className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold">FlagTech Wage Calculator</h1>
            <p className="text-xs text-neutral-500">Track hours · pay workers · know your margin</p>
          </div>
        </div>
        <button
          onClick={signOut}
          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </header>

      {/* Tabs */}
      <div className="mb-6 flex gap-1 rounded-lg border border-neutral-200 bg-white p-1 shadow-sm w-fit">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                active
                  ? "bg-brand-600 text-white"
                  : "text-neutral-600 hover:bg-neutral-100"
              )}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Active tab content */}
      <div>
        {tab === "payroll" ? <PayrollView /> : null}
        {tab === "workers" ? <WorkersView /> : null}
        {tab === "clients" ? <ClientsView /> : null}
      </div>

      <footer className="mt-12 border-t border-neutral-200 pt-4 text-xs text-neutral-400">
        FlagTech Wage Calculator · MVP build · {new Date().getFullYear()}
      </footer>
    </main>
  );
}
