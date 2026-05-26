"use client";

import { WorkerDashboard } from "@/components/WorkerDashboard";
import { Calculator, LogOut } from "lucide-react";

async function signOut() {
  await fetch("/api/logout", { method: "POST" });
  window.location.href = "/login";
}

export default function WorkerPage() {
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-6">
      <header className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 text-white">
            <Calculator className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold">FlagTech Wage Calculator</h1>
            <p className="text-xs text-neutral-500">Track your hours</p>
          </div>
        </div>
        <button
          onClick={signOut}
          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 min-h-[40px]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </header>
      <WorkerDashboard />
    </main>
  );
}
