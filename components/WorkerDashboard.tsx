"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, X, AlertCircle, Clock } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import type { Client, FxRate, TimeEntry, Worker } from "@/lib/types";
import { Card, StatCard } from "./ui/Card";
import { Button } from "./ui/Button";
import { Input, Label, Select } from "./ui/Input";
import { WeekSelector } from "./WeekSelector";
import { fmtHours, fmtNgn, fmtUsd, getMonday, shiftWeek, weekLabel } from "@/lib/utils";
import { format, parseISO } from "date-fns";

function todayStr() {
  return format(new Date(), "yyyy-MM-dd");
}

function getNextPayThursday(): { days: number; isToday: boolean; isTomorrow: boolean } {
  const day = new Date().getDay(); // 0=Sun, 4=Thu
  const daysUntil = day === 4 ? 0 : (4 - day + 7) % 7;
  return { days: daysUntil, isToday: daysUntil === 0, isTomorrow: daysUntil === 1 };
}

function sevenDaysAgoStr() {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  return format(d, "yyyy-MM-dd");
}

export function WorkerDashboard() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [week, setWeek] = useState<string>(getMonday());
  const [worker, setWorker] = useState<Worker | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [fx, setFx] = useState<FxRate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [workerError, setWorkerError] = useState<string | null>(null);

  const [filterClientId, setFilterClientId] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [newLog, setNewLog] = useState({
    work_date: todayStr(),
    client_id: "",
    hours: "",
    notes: "",
  });
  const [saving, setSaving] = useState(false);

  const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  // Load worker record once
  useEffect(() => {
    fetch("/api/worker/my-worker")
      .then((r) => r.json())
      .then((data) => {
        if (data.error) {
          setWorkerError(data.error);
        } else {
          setWorker(data as Worker);
        }
      })
      .catch(() => setWorkerError("Failed to load your worker record"));
  }, []);

  // Load clients once
  useEffect(() => {
    supabase
      .from("clients")
      .select("*")
      .eq("active", true)
      .order("name", { ascending: true })
      .then(({ data }) => setClients((data as Client[]) ?? []));
  }, [supabase]);

  // Load entries + FX rate when week changes
  useEffect(() => {
    async function load() {
      setLoading(true);
      const [entriesRes, fxRes] = await Promise.all([
        fetch(`/api/worker/entries?week_starting=${week}`),
        supabase.from("fx_rates").select("*").eq("week_starting", week).maybeSingle(),
      ]);
      if (entriesRes.ok) {
        setEntries(await entriesRes.json());
      } else {
        setError("Failed to load entries");
      }
      setFx((fxRes.data as FxRate | null) ?? null);
      setLoading(false);
    }
    load();
  }, [week, supabase]);

  const fxRate = fx?.ngn_per_usd ?? 0;
  const totalHours = entries.reduce((sum, e) => sum + Number(e.hours), 0);
  const rate = worker?.default_rate_usd ?? 0;
  const estWageUsd = totalHours * rate;
  const estWageNgn = fxRate > 0 ? estWageUsd * fxRate : null;

  async function logHours() {
    if (!newLog.client_id || !newLog.work_date || !newLog.hours) {
      setError("Client, date, and hours are required");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await fetch("/api/worker/entries", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_id: newLog.client_id,
        work_date: newLog.work_date,
        hours: parseFloat(newLog.hours),
        notes: newLog.notes.trim() || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Failed to log hours");
      setSaving(false);
      return;
    }
    setEntries((prev) => [...prev, data as TimeEntry].sort((a, b) =>
      a.work_date.localeCompare(b.work_date)
    ));
    setNewLog({ work_date: todayStr(), client_id: "", hours: "", notes: "" });
    setShowForm(false);
    setSaving(false);
  }

  function updateHoursLocal(id: string, hours: number) {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, hours } : e)));
  }

  function scheduleHoursSave(id: string, hours: number) {
    if (debounceTimers.current[id]) clearTimeout(debounceTimers.current[id]);
    debounceTimers.current[id] = setTimeout(async () => {
      const res = await fetch("/api/worker/entries", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, hours }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to save hours");
      }
    }, 400);
  }

  if (workerError) {
    return (
      <Card className="p-6 text-center">
        <AlertCircle className="mx-auto h-8 w-8 text-red-400" />
        <p className="mt-2 text-sm font-medium text-red-700">{workerError}</p>
        <p className="mt-1 text-xs text-neutral-500">
          Ask your admin to link your account to a worker record.
        </p>
      </Card>
    );
  }

  // Unique clients that actually appear in this week's entries (for the filter dropdown)
  const entryClientIds = [...new Set(entries.map((e) => e.client_id))];
  const entryClients = clients.filter((c) => entryClientIds.includes(c.id));

  // Group entries by date, honouring the active client filter
  const byDate: Record<string, { entry: TimeEntry; client: Client | undefined }[]> = {};
  for (const entry of entries) {
    if (filterClientId && entry.client_id !== filterClientId) continue;
    if (!byDate[entry.work_date]) byDate[entry.work_date] = [];
    const client = clients.find((c) => c.id === entry.client_id);
    byDate[entry.work_date].push({ entry, client });
  }
  const sortedDates = Object.keys(byDate).sort();

  // Filtered total (matches what's visible in the table)
  const filteredHours = sortedDates.reduce(
    (sum, d) => sum + byDate[d].reduce((s, { entry }) => s + Number(entry.hours), 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-lg font-bold">
          {worker ? `${worker.name}'s Hours` : "My Hours"}
        </h1>
        <p className="text-sm text-neutral-500">Log your daily work and track your estimated pay.</p>
      </div>

      {/* Week selector */}
      <WeekSelector weekStarting={week} onChange={setWeek} />

      {/* Thursday pay countdown */}
      {(() => {
        const pay = getNextPayThursday();
        if (pay.isToday) {
          return (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
              Pay day today! Your wages will be processed shortly.
            </div>
          );
        }
        if (pay.isTomorrow) {
          return (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
              Pay day tomorrow · Make sure your hours are logged.
            </div>
          );
        }
        return (
          <div className="rounded-lg border border-neutral-200 bg-white px-4 py-3 text-sm text-neutral-600">
            Pay day in <span className="font-semibold text-neutral-900">{pay.days} days</span> · Every Thursday
          </div>
        );
      })()}

      {/* Summary stats */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <StatCard label="Hours this week" value={fmtHours(totalHours)} />
        <StatCard
          label={`Est. wages (NGN)${rate > 0 && fxRate > 0 ? ` · ${fmtUsd(rate)}/hr` : ""}`}
          value={estWageNgn !== null ? fmtNgn(estWageNgn) : "—"}
          accent="brand"
        />
      </div>

      {fxRate === 0 ? (
        <p className="text-xs text-neutral-400">NGN estimate unavailable — FX rate not set for this week.</p>
      ) : null}

      {error ? (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1">{error}</div>
          <button onClick={() => setError(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Log button */}
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">
          {weekLabel(week)}
        </h2>
        {!showForm ? (
          <Button onClick={() => setShowForm(true)}>
            <Plus className="h-4 w-4" />
            Log hours
          </Button>
        ) : null}
      </div>

      {/* Log form */}
      {showForm ? (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold">Log hours</h3>
            <Button variant="ghost" size="sm" onClick={() => setShowForm(false)}>
              <X className="h-4 w-4" />
              Cancel
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="log-date">Date *</Label>
              <Input
                id="log-date"
                type="date"
                value={newLog.work_date}
                min={sevenDaysAgoStr()}
                max={todayStr()}
                onChange={(e) => setNewLog({ ...newLog, work_date: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="log-client">Client *</Label>
              <Select
                id="log-client"
                value={newLog.client_id}
                onChange={(e) => setNewLog({ ...newLog, client_id: e.target.value })}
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
              <Label htmlFor="log-hours">Hours *</Label>
              <Input
                id="log-hours"
                type="number"
                step="0.25"
                min="0.25"
                value={newLog.hours}
                onChange={(e) => setNewLog({ ...newLog, hours: e.target.value })}
                placeholder="e.g. 3.5"
              />
            </div>
            <div>
              <Label htmlFor="log-notes">Notes (optional)</Label>
              <Input
                id="log-notes"
                value={newLog.notes}
                onChange={(e) => setNewLog({ ...newLog, notes: e.target.value })}
                placeholder="Anything to note"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowForm(false)}>
              Cancel
            </Button>
            <Button onClick={logHours} disabled={saving}>
              <Plus className="h-4 w-4" />
              {saving ? "Saving…" : "Log hours"}
            </Button>
          </div>
        </Card>
      ) : null}

      {/* Client filter bar */}
      {!loading && clients.length > 0 && entries.length > 0 ? (
        <div className="flex items-center gap-3">
          <span className="text-sm text-neutral-500 shrink-0">Filter:</span>
          <Select
            value={filterClientId}
            onChange={(e) => setFilterClientId(e.target.value)}
            className="w-48"
          >
            <option value="">All clients</option>
            {entryClients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <span className="text-xs text-neutral-400 ml-auto">
            Showing {filteredHours === 0 && filterClientId ? 0 : sortedDates.reduce((n, d) => n + byDate[d].length, 0)} of {entries.length}{" "}
            {entries.length === 1 ? "entry" : "entries"}
          </span>
        </div>
      ) : null}

      {/* Entries table */}
      {loading ? (
        <div className="text-sm text-neutral-500">Loading…</div>
      ) : entries.length === 0 ? (
        <Card className="p-8 text-center">
          <Clock className="mx-auto h-8 w-8 text-neutral-400" />
          <p className="mt-2 text-sm text-neutral-500">
            No hours logged for this week. Click "Log hours" to add your first entry.
          </p>
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Date</th>
                <th className="px-4 py-2 text-left font-medium">Client</th>
                <th className="px-4 py-2 text-right font-medium">Hours</th>
                <th className="px-4 py-2 text-left font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {sortedDates.map((date) =>
                byDate[date].map(({ entry, client }) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-3 text-neutral-600">
                      {format(parseISO(date), "EEE, MMM d")}
                    </td>
                    <td className="px-4 py-3 font-medium">{client?.name ?? "—"}</td>
                    <td className="px-4 py-3 text-right">
                      <input
                        type="number"
                        step="0.25"
                        min="0"
                        className="w-20 rounded border border-neutral-200 px-2 py-1 text-right text-sm tabular-nums focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                        value={entry.hours}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value) || 0;
                          updateHoursLocal(entry.id, v);
                          scheduleHoursSave(entry.id, v);
                        }}
                      />
                    </td>
                    <td className="px-4 py-3 text-neutral-500 text-xs">{entry.notes ?? "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot className="bg-neutral-50 text-xs font-semibold uppercase tracking-wide text-neutral-700">
              <tr>
                <td className="px-4 py-2" colSpan={2}>
                  Total
                </td>
                <td className="px-4 py-2 text-right tabular-nums">{fmtHours(filteredHours)}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </Card>
      )}

      <p className="text-xs text-neutral-400">
        Estimated pay is based on your default rate of {fmtUsd(rate)}/hr. Final pay may differ if your admin adjusts rates.
      </p>
    </div>
  );
}
