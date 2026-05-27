"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, X, ChevronLeft, ChevronRight, AlertCircle, ClipboardList, Check, Trash2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import type { Client, Worker, WorkerAssignment } from "@/lib/types";
import { Button } from "./ui/Button";
import { Input, Label, Select } from "./ui/Input";
import { Card } from "./ui/Card";
import { format, parseISO } from "date-fns";

function todayStr() {
  return format(new Date(), "yyyy-MM-dd");
}

function shiftDate(dateStr: string, days: number) {
  const d = parseISO(dateStr);
  d.setDate(d.getDate() + days);
  return format(d, "yyyy-MM-dd");
}

const STATUS_BADGE: Record<WorkerAssignment["status"], string> = {
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  cancelled: "bg-neutral-100 text-neutral-500 border-neutral-200",
};

const STATUS_LABEL: Record<WorkerAssignment["status"], string> = {
  pending: "Pending",
  completed: "Completed",
  cancelled: "Cancelled",
};

export function AssignmentsView() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [date, setDate] = useState(todayStr());
  const [assignments, setAssignments] = useState<WorkerAssignment[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState({
    worker_id: "",
    client_id: "",
    assigned_date: todayStr(),
    hours_assigned: "",
    notes: "",
  });

  // Load workers + clients once
  useEffect(() => {
    Promise.all([
      supabase.from("workers").select("*").eq("active", true).order("name"),
      supabase.from("clients").select("*").eq("active", true).order("name"),
    ]).then(([w, c]) => {
      setWorkers((w.data as Worker[]) ?? []);
      setClients((c.data as Client[]) ?? []);
    });
  }, [supabase]);

  async function loadAssignments(d: string) {
    setLoading(true);
    const res = await fetch(`/api/assignments?date=${d}`);
    if (res.ok) {
      setAssignments(await res.json());
    } else {
      setError("Failed to load assignments");
    }
    setLoading(false);
  }

  useEffect(() => {
    loadAssignments(date);
  }, [date]);

  async function createAssignment() {
    if (!draft.worker_id || !draft.client_id || !draft.hours_assigned) {
      setError("Worker, client, and hours are required");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await fetch("/api/assignments", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        worker_id: draft.worker_id,
        client_id: draft.client_id,
        assigned_date: draft.assigned_date,
        hours_assigned: parseFloat(draft.hours_assigned),
        notes: draft.notes.trim() || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(data.error || "Failed to create assignment");
      return;
    }
    // If the new assignment is for the currently viewed date, add it to the list
    if (draft.assigned_date === date) {
      setAssignments((prev) => [...prev, data as WorkerAssignment]);
    }
    setShowForm(false);
    setDraft({
      worker_id: "",
      client_id: "",
      assigned_date: date,
      hours_assigned: "",
      notes: "",
    });
  }

  async function cancelAssignment(id: string) {
    if (!confirm("Cancel this assignment?")) return;
    const res = await fetch(`/api/assignments/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "cancelled" }),
    });
    if (res.ok) {
      setAssignments((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status: "cancelled" } : a))
      );
    } else {
      setError("Failed to cancel assignment");
    }
  }

  async function deleteAssignment(id: string) {
    if (!confirm("Delete this assignment permanently?")) return;
    const res = await fetch(`/api/assignments/${id}`, { method: "DELETE" });
    if (res.ok) {
      setAssignments((prev) => prev.filter((a) => a.id !== id));
    } else {
      setError("Failed to delete assignment");
    }
  }

  const pending = assignments.filter((a) => a.status === "pending").length;
  const completed = assignments.filter((a) => a.status === "completed").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Assignments</h2>
          <p className="text-sm text-neutral-500">
            Assign workers to clients for a specific day. Workers see these on their dashboard.
          </p>
        </div>
        <Button onClick={() => { setShowForm(true); setDraft((d) => ({ ...d, assigned_date: date })); }}>
          <Plus className="h-4 w-4" />
          Assign worker
        </Button>
      </div>

      {/* Date navigator */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setDate(shiftDate(date, -1))}
          className="rounded-lg border border-neutral-200 bg-white p-2 hover:bg-neutral-50"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <button
          onClick={() => setDate(shiftDate(date, 1))}
          className="rounded-lg border border-neutral-200 bg-white p-2 hover:bg-neutral-50"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <span className="ml-1 text-sm font-medium text-neutral-700">
          {format(parseISO(date), "EEEE, MMMM d, yyyy")}
          {date === todayStr() && (
            <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-xs font-medium text-brand-700">
              Today
            </span>
          )}
        </span>
        {!loading && assignments.length > 0 && (
          <span className="ml-auto text-xs text-neutral-500">
            {pending} pending · {completed} completed
          </span>
        )}
      </div>

      {error ? (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1">{error}</div>
          <button onClick={() => setError(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Assign form */}
      {showForm ? (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold">New assignment</h3>
            <Button variant="ghost" size="sm" onClick={() => setShowForm(false)}>
              <X className="h-4 w-4" />
              Cancel
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            <div>
              <Label htmlFor="as-worker">Worker *</Label>
              <Select
                id="as-worker"
                value={draft.worker_id}
                onChange={(e) => setDraft({ ...draft, worker_id: e.target.value })}
              >
                <option value="">Pick a worker…</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="as-client">Client *</Label>
              <Select
                id="as-client"
                value={draft.client_id}
                onChange={(e) => setDraft({ ...draft, client_id: e.target.value })}
              >
                <option value="">Pick a client…</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="as-date">Date *</Label>
              <Input
                id="as-date"
                type="date"
                value={draft.assigned_date}
                onChange={(e) => setDraft({ ...draft, assigned_date: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="as-hours">Hours *</Label>
              <Input
                id="as-hours"
                type="number"
                step="0.25"
                min="0.25"
                value={draft.hours_assigned}
                onChange={(e) => setDraft({ ...draft, hours_assigned: e.target.value })}
                placeholder="e.g. 4"
              />
            </div>
            <div>
              <Label htmlFor="as-notes">Notes (optional)</Label>
              <Input
                id="as-notes"
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                placeholder="Any instructions for the worker"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowForm(false)}>
              Cancel
            </Button>
            <Button onClick={createAssignment} disabled={saving}>
              <Plus className="h-4 w-4" />
              {saving ? "Saving…" : "Create assignment"}
            </Button>
          </div>
        </Card>
      ) : null}

      {/* Assignments list */}
      {loading ? (
        <div className="text-sm text-neutral-500">Loading…</div>
      ) : assignments.length === 0 ? (
        <Card className="p-8 text-center">
          <ClipboardList className="mx-auto h-8 w-8 text-neutral-400" />
          <p className="mt-2 text-sm text-neutral-500">
            No assignments for this day. Click "Assign worker" to create one.
          </p>
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Worker</th>
                <th className="px-4 py-2 text-left font-medium">Client</th>
                <th className="px-4 py-2 text-right font-medium">Hours</th>
                <th className="px-4 py-2 text-left font-medium">Notes</th>
                <th className="px-4 py-2 text-left font-medium">Status</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {assignments.map((a) => (
                <tr key={a.id} className={a.status === "cancelled" ? "opacity-50" : ""}>
                  <td className="px-4 py-3 font-medium">{a.worker_name ?? "—"}</td>
                  <td className="px-4 py-3 text-neutral-700">{a.client_name ?? "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium">
                    {a.hours_assigned}h
                  </td>
                  <td className="px-4 py-3 text-xs text-neutral-500">{a.notes ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[a.status]}`}
                    >
                      {a.status === "completed" && <Check className="h-3 w-3" />}
                      {STATUS_LABEL[a.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {a.status === "pending" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => cancelAssignment(a.id)}
                          title="Cancel assignment"
                        >
                          <X className="h-3.5 w-3.5 text-amber-600" />
                        </Button>
                      )}
                      {a.status !== "completed" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteAssignment(a.id)}
                          title="Delete assignment"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-500" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
