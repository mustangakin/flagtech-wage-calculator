"use client";

import { Calculator, LogOut } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

async function signOut() {
  await fetch("/api/logout", { method: "POST" });
  window.location.href = "/login";
}

export default function WorkerLayout({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth();
  const name = profile?.display_name ?? "Worker";

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900">
      <header className="border-b border-neutral-200 bg-white px-4 py-3 shadow-sm">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
              <Calculator className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold">FlagTech Wage Calculator</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-neutral-600">{name}</span>
            <button
              onClick={signOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
    </div>
  );
}
