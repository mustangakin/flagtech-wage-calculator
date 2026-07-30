"use client";

import { useState } from "react";
import { DollarSign, Users, Briefcase, LogOut, Shield, ClipboardList } from "lucide-react";
import { PayrollView } from "@/components/PayrollView";
import { WorkersView } from "@/components/WorkersView";
import { ClientsView } from "@/components/ClientsView";
import { UsersView } from "@/components/UsersView";
import { AssignmentsView } from "@/components/AssignmentsView";
import { FloatingCalculator } from "@/components/FloatingCalculator";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";

type Tab = "payroll" | "workers" | "clients" | "users" | "assignments";

async function signOut() {
  await fetch("/api/logout", { method: "POST" });
  window.location.href = "/login";
}

export default function HomePage() {
  const { profile, loading } = useAuth();
  const [tab, setTab] = useState<Tab>("payroll");

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-neutral-500">Loading…</p>
      </main>
    );
  }

  const role = profile?.role;
  const ROLE_BADGE: Partial<Record<NonNullable<typeof role>, string>> = {
    super_admin:   "Super Admin",
    finance_admin: "Finance Admin",
    worker_admin:  "Worker Admin",
  };
  const roleBadge = role ? (ROLE_BADGE[role] ?? null) : null;

  const tabs: Array<{
    id: Tab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    show: boolean;
  }> = [
    { id: "payroll", label: "Payroll", icon: DollarSign, show: true },
    { id: "workers", label: "Workers", icon: Users, show: true },
    { id: "assignments", label: "Assignments", icon: ClipboardList, show: role === "worker_admin" || role === "super_admin" },
    { id: "clients", label: "Clients", icon: Briefcase, show: role !== "worker_admin" },
    { id: "users", label: "Users", icon: Shield, show: role === "super_admin" },
  ];

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-4 py-6 md:px-6 md:py-8">
      {/* App header */}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img src="/flagiq-logo.png" className="h-10 w-10 object-contain flex-shrink-0" alt="FlagIQ" />
          <div>
            <h1 className="text-xl font-bold">FlagTech</h1>
            <p className="text-xs text-neutral-500">Manage your team · track hours · pay workers</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {roleBadge ? (
            <span className="rounded-md bg-brand-50 px-2 py-1 text-xs font-medium text-brand-700 border border-brand-200">
              {roleBadge}
            </span>
          ) : null}
          <ChangePasswordForm />
          <button
            onClick={signOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </header>

      {/* Tabs */}
      <div className="mb-6 overflow-x-auto pb-1">
        <div className="flex gap-1 rounded-lg border border-neutral-200 bg-white p-1 shadow-sm w-fit min-w-full sm:min-w-0">
          {tabs
            .filter((t) => t.show)
            .map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap",
                    active ? "bg-brand-600 text-white" : "text-neutral-600 hover:bg-neutral-100"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {t.label}
                </button>
              );
            })}
        </div>
      </div>

      {/* Active tab content */}
      <div>
        {tab === "payroll" ? <PayrollView role={role} currentUserProfile={profile} /> : null}
        {tab === "workers" ? <WorkersView currentUser={profile} /> : null}
        {tab === "assignments" ? <AssignmentsView /> : null}
        {tab === "clients" ? <ClientsView /> : null}
        {tab === "users" && role === "super_admin" ? <UsersView /> : null}
      </div>

      <footer className="mt-12 border-t border-neutral-200 pt-4 text-xs text-neutral-400">
        FlagTech · {new Date().getFullYear()}
      </footer>

      <FloatingCalculator role={role} />
    </main>
  );
}
