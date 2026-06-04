"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2, X, Receipt, AlertCircle, Search, Pencil, Check } from "lucide-react";
import { addDays, format, parseISO } from "date-fns";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import type { Client, FxRate, TimeEntry, UserProfile, Worker } from "@/lib/types";
import { Button } from "./ui/Button";
import { Input, Label, Select } from "./ui/Input";
import { Card, StatCard } from "./ui/Card";
import { WeekSelector } from "./WeekSelector";
import { FxRateInput } from "./FxRateInput";
import { fmtDate, fmtHours, fmtNgn, fmtUsd, getWeekStart } from "@/lib/utils";
import { buildPayrollRows, summarizeWeek } from "@/lib/calculations";

type AdminRateRow = {
  id: string;
  display_name: string | null;
  worker_id: string | null;
  admin_rate_ngn: number | null;
};

export function PayrollView({
  role,
  currentUserProfile,
}: {
  role?: string;
  currentUserProfile?: UserProfile | null;
}) {
  const hideFinancials = role === "worker_admin";
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [week, setWeek] = useState<string>(getWeekStart());
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [fx, setFx] = useState<FxRate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingFx, setSavingFx] = useState(false);

  const [adminRates, setAdminRates] = useState<AdminRateRow[]>([]);
  const [editingAdminRateId, setEditingAdminRateId] = useState<string | null>(null);
  const [editingAdminRateValue, setEditingAdminRateValue] = useState("");
  const [savingAdminRate, setSavingAdminRate] = useState(false);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newEntry, setNewEntry] = useState({
    worker_id: "",
    client_id: "",
    hours: "",
    work_date: format(new Date(), "yyyy-MM-dd"),
    worker_rate_override: "",
    client_rate_override: "",
    notes: "",
  });

  // Debounced hours edits per entry id — so typing doesn't fire a request on every keystroke
  const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  async function loadAll() {
    setLoading(true);
    const [w, c, e, f] = await Promise.all([
      supabase.from("workers").select("*").order("name", { ascending: true }),
      supabase.from("clients").select("*").order("name", { ascending: true }),
      supabase.from("time_entries").select("*").eq("week_starting", week),
      supabase.from("fx_rates").select("*").eq("week_starting", week).maybeSingle(),
    ]);
    if (w.error || c.error || e.error || f.error) {
      setError(w.error?.message || c.error?.message || e.error?.message || f.error?.message || "Failed to load");
    } else {
      setError(null);
      setWorkers((w.data as Worker[]) ?? []);
      setClients((c.data as Client[]) ?? []);
      setEntries((e.data as TimeEntry[]) ?? []);
      setFx((f.data as FxRate | null) ?? null);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, [week]);

  useEffect(() => {
    if (!hideFinancials) {
      fetch("/api/admin-rates")
        .then((r) => r.json())
        .then((data) => setAdminRates(Array.isArray(data) ? data : []))
        .catch(() => {});
    }
  }, [hideFinancials]);

  const fxRate = fx?.ngn_per_usd ?? 0;
  const weekEnd = format(addDays(parseISO(week), 6), "yyyy-MM-dd");

  const adminRateMap = useMemo<Map<string, number> | undefined>(() => {
    if (!hideFinancials) {
      const map = new Map<string, number>();
      for (const r of adminRates) {
        if (r.worker_id && r.admin_rate_ngn != null) {
          map.set(r.worker_id, r.admin_rate_ngn);
        }
      }
      return map.size > 0 ? map : undefined;
    }
    const ownWorkerId = currentUserProfile?.worker_id;
    const ownAdminRate = currentUserProfile?.admin_rate_ngn;
    if (ownWorkerId && ownAdminRate != null) {
      return new Map([[ownWorkerId, ownAdminRate]]);
    }
    return undefined;
  }, [hideFinancials, adminRates, currentUserProfile]);

  const rows = useMemo(
    () => buildPayrollRows(entries, workers, clients, fxRate, adminRateMap),
    [entries, workers, clients, fxRate, adminRateMap]
  );

  const summary = useMemo(() => summarizeWeek(rows), [rows]);

  const totalDisbursementNgn = useMemo(() => {
    if (hideFinancials) return 0;
    return adminRates.reduce((sum, r) => {
      return sum + (r.admin_rate_ngn != null ? r.admin_rate_ngn * summary.totalHours : 0);
    }, 0);
  }, [adminRates, summary.totalHours, hideFinancials]);

  const [workerFilter, setWorkerFilter] = useState<string[]>([]); // empty = show all
  const [clientFilter, setClientFilter] = useState<string[]>([]); // empty = show all

  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const filteredRows = useMemo(() => {
    return rows.filter(r => {
      if (workerFilter.length > 0 && !workerFilter.includes(r.worker.id)) return false;
      if (clientFilter.length > 0 && !clientFilter.includes(r.client.id)) return false;
      return true;
    });
  }, [rows, workerFilter, clientFilter]);

  const sortedRows = useMemo(() => {
    return [...filteredRows].sort((a, b) => {
      const cmp = a.entry.work_date.localeCompare(b.entry.work_date);
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [filteredRows, sortDir]);

  async function saveFxRate(newRate: number) {
    setSavingFx(true);
    if (fx) {
      const { error } = await supabase
        .from("fx_rates")
        .update({ ngn_per_usd: newRate })
        .eq("id", fx.id);
      if (error) setError(error.message);
      else setFx({ ...fx, ngn_per_usd: newRate });
    } else {
      const { data, error } = await supabase
        .from("fx_rates")
        .insert({ week_starting: week, ngn_per_usd: newRate })
        .select("*")
        .single();
      if (error) setError(error.message);
      else setFx(data as FxRate);
    }
    setSavingFx(false);
  }

  async function addEntry() {
    if (!newEntry.worker_id || !newEntry.client_id) {
      setError("Pick a worker and a client");
      return;
    }
    const hours = parseFloat(newEntry.hours) || 0;
    const selectedWorker = workers.find((w) => w.id === newEntry.worker_id);
    const selectedClient = clients.find((c) => c.id === newEntry.client_id);
    const payload = {
      worker_id: newEntry.worker_id,
      client_id: newEntry.client_id,
      week_starting: week,
      work_date: newEntry.work_date || week,
      hours,
      worker_rate_override: newEntry.worker_rate_override
        ? parseFloat(newEntry.worker_rate_override)
        : selectedWorker?.default_rate_ngn ?? null,
      client_rate_override: newEntry.client_rate_override
        ? parseFloat(newEntry.client_rate_override)
        : selectedClient?.default_client_rate_usd ?? null,
      notes: newEntry.notes.trim() || null,
    };
    const { data, error } = await supabase
      .from("time_entries")
      .insert(payload)
      .select("*")
      .single();

    if (error) {
      // Likely a unique-constraint violation: same worker+client+week already exists.
      if (error.code === "23505") {
        setError(
          "That worker already has an entry for that client on that date. Edit the existing row's hours instead."
        );
      } else {
        setError(error.message);
      }
      return;
    }
    setEntries([...entries, data as TimeEntry]);
    setShowAddForm(false);
    setNewEntry({
      worker_id: "",
      client_id: "",
      hours: "",
      work_date: format(new Date(), "yyyy-MM-dd"),
      worker_rate_override: "",
      client_rate_override: "",
      notes: "",
    });
    setError(null);
  }

  function updateEntryLocal(id: string, patch: Partial<TimeEntry>) {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  function scheduleEntrySave(id: string, patch: Partial<TimeEntry>) {
    if (debounceTimers.current[id]) clearTimeout(debounceTimers.current[id]);
    debounceTimers.current[id] = setTimeout(async () => {
      const { error } = await supabase.from("time_entries").update(patch).eq("id", id);
      if (error) setError(error.message);
    }, 400);
  }

  async function deleteEntry(id: string) {
    if (!confirm("Delete this entry?")) return;
    const { error } = await supabase.from("time_entries").delete().eq("id", id);
    if (error) {
      setError(error.message);
      return;
    }
    setEntries(entries.filter((e) => e.id !== id));
  }

  async function saveAdminRate(id: string) {
    const rate = parseFloat(editingAdminRateValue);
    if (isNaN(rate) || rate < 0) {
      setEditingAdminRateId(null);
      return;
    }
    setSavingAdminRate(true);
    const res = await fetch("/api/admin-rates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, admin_rate_ngn: rate }),
    });
    setSavingAdminRate(false);
    if (res.ok) {
      setAdminRates((prev) =>
        prev.map((r) => (r.id === id ? { ...r, admin_rate_ngn: rate } : r))
      );
      setEditingAdminRateId(null);
    } else {
      const err = await res.json().catch(() => ({}));
      setError(err.error ?? "Failed to save rate");
    }
  }

  const activeWorkers = workers.filter((w) => w.active);
  const activeClients = clients.filter((c) => c.active);

  return (
    <div className="space-y-6">
      {/* Header: week selector + FX rate */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Payroll</h2>
          <p className="text-sm text-neutral-500">
            Enter weekly hours per worker × client. Wages and revenue update live.
          </p>
        </div>
        <WeekSelector weekStarting={week} onChange={setWeek} />
      </div>

      <Card className="p-4">
        <FxRateInput rate={fxRate} onChange={saveFxRate} saving={savingFx} />
      </Card>

      {/* Summary cards */}
      {(() => {
        const ownAdminRate = currentUserProfile?.admin_rate_ngn;
        const showOwnRate = hideFinancials && ownAdminRate != null;
        const colClass = hideFinancials
          ? showOwnRate ? "md:grid-cols-3" : "md:grid-cols-2"
          : "md:grid-cols-5";
        return (
          <div className={`grid grid-cols-2 gap-3 ${colClass}`}>
            <StatCard label="Total hours" value={fmtHours(summary.totalHours)} />
            <StatCard label="Wages (NGN)" value={fmtNgn(summary.totalWagesNgn)} accent="brand" />
            {!hideFinancials && <StatCard label="Revenue (USD)" value={fmtUsd(summary.totalRevenueUsd)} accent="green" />}
            {!hideFinancials && <StatCard label="Margin (₦)" value={fxRate > 0 ? fmtNgn(summary.totalMarginNgn) : "—"} accent={summary.totalMarginNgn >= 0 ? "green" : "red"} />}
            {!hideFinancials && totalDisbursementNgn > 0 && <StatCard label="Admin Disburse (₦)" value={fmtNgn(totalDisbursementNgn)} accent="brand" />}
            {showOwnRate && (
              <StatCard label="Your Rate" value={`${fmtNgn(ownAdminRate!)}/hr`} accent="brand" />
            )}
          </div>
        );
      })()}

      {/* Worker Admin Rates panel — visible to finance_admin and super_admin */}
      {!hideFinancials && adminRates.length > 0 && (
        <Card className="overflow-x-auto">
          <div className="border-b border-neutral-100 bg-neutral-50 px-4 py-2 text-sm font-semibold">
            Worker Admin Disbursement
          </div>
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-2 py-2 text-left font-medium sm:px-4">Name</th>
                <th className="px-2 py-2 text-right font-medium sm:px-4">Rate (₦/hr)</th>
                <th className="px-2 py-2 text-right font-medium sm:px-4">Total Hours</th>
                <th className="px-2 py-2 text-right font-medium sm:px-4">Disbursement</th>
                <th className="px-2 py-2 text-right font-medium sm:px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {adminRates.map((r) => {
                const disbursementNgn = r.admin_rate_ngn != null ? r.admin_rate_ngn * summary.totalHours : null;
                return (
                  <tr key={r.id}>
                    <td className="px-2 py-2 font-medium sm:px-4">{r.display_name ?? "Worker Admin"}</td>
                    <td className="px-2 py-2 text-right tabular-nums sm:px-4">
                      {editingAdminRateId === r.id ? (
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={editingAdminRateValue}
                          onChange={(e) => setEditingAdminRateValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveAdminRate(r.id);
                            if (e.key === "Escape") setEditingAdminRateId(null);
                          }}
                          className="w-20 text-right sm:w-28"
                          autoFocus
                        />
                      ) : (
                        <span className="font-medium text-brand-700">
                          {r.admin_rate_ngn != null ? fmtNgn(r.admin_rate_ngn) : "—"}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums sm:px-4">
                      {fmtHours(summary.totalHours)}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums font-semibold sm:px-4">
                      {disbursementNgn != null
                        ? fmtNgn(disbursementNgn)
                        : "—"}
                    </td>
                    <td className="px-2 py-2 text-right sm:px-4">
                      {editingAdminRateId === r.id ? (
                        <Button
                          size="sm"
                          onClick={() => saveAdminRate(r.id)}
                          disabled={savingAdminRate}
                        >
                          <Check className="h-3.5 w-3.5" />
                          {savingAdminRate ? "Saving…" : "Save"}
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingAdminRateId(r.id);
                            setEditingAdminRateValue(r.admin_rate_ngn?.toString() ?? "");
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Set rate
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {adminRates.some(r => r.admin_rate_ngn != null) && (
              <tfoot className="bg-neutral-50 text-xs font-semibold uppercase tracking-wide text-neutral-700">
                <tr>
                  <td className="px-2 py-2 sm:px-4" colSpan={3}>Total to disburse this week</td>
                  <td className="px-2 py-2 text-right tabular-nums sm:px-4 text-brand-700">
                    {fmtNgn(totalDisbursementNgn)}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            )}
          </table>
        </Card>
      )}

      {error ? (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1">{error}</div>
          <button onClick={() => setError(null)} className="text-red-600 hover:text-red-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Empty-state guidance */}
      {!loading && activeWorkers.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-sm text-neutral-600">
            You haven't added any workers yet. Go to the <strong>Workers</strong> tab to add some,
            then come back here.
          </p>
        </Card>
      ) : null}
      {!loading && activeClients.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-sm text-neutral-600">
            You haven't added any clients yet. Go to the <strong>Clients</strong> tab to add some,
            then come back here.
          </p>
        </Card>
      ) : null}

      {/* Add entry */}
      {activeWorkers.length > 0 && activeClients.length > 0 ? (
        <>
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Entries this week</h3>
            {!showAddForm ? (
              <Button onClick={() => setShowAddForm(true)}>
                <Plus className="h-4 w-4" />
                Add entry
              </Button>
            ) : null}
          </div>

          {showAddForm ? (
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h4 className="font-semibold">New entry</h4>
                <Button variant="ghost" size="sm" onClick={() => setShowAddForm(false)}>
                  <X className="h-4 w-4" />
                  Cancel
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <Label htmlFor="ne-worker">Worker *</Label>
                  <Select
                    id="ne-worker"
                    value={newEntry.worker_id}
                    onChange={(e) => setNewEntry({ ...newEntry, worker_id: e.target.value })}
                  >
                    <option value="">Pick a worker…</option>
                    {activeWorkers.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({fmtNgn(w.default_rate_ngn)}/hr)
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="ne-client">Client *</Label>
                  <Select
                    id="ne-client"
                    value={newEntry.client_id}
                    onChange={(e) => setNewEntry({ ...newEntry, client_id: e.target.value })}
                  >
                    <option value="">Pick a client…</option>
                    {activeClients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({fmtUsd(c.default_client_rate_usd)}/hr)
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="ne-hours">Hours *</Label>
                  <Input
                    id="ne-hours"
                    type="number"
                    step="0.25"
                    min="0"
                    value={newEntry.hours}
                    onChange={(e) => setNewEntry({ ...newEntry, hours: e.target.value })}
                    placeholder="e.g. 12.5"
                  />
                </div>
                <div>
                  <Label htmlFor="ne-date">Work date *</Label>
                  <Input
                    id="ne-date"
                    type="date"
                    min={week}
                    max={weekEnd}
                    value={newEntry.work_date}
                    onChange={(e) => setNewEntry({ ...newEntry, work_date: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="ne-wr">Worker rate override (₦/hr, optional)</Label>
                  <Input
                    id="ne-wr"
                    type="number"
                    step="0.01"
                    min="0"
                    value={newEntry.worker_rate_override}
                    onChange={(e) =>
                      setNewEntry({ ...newEntry, worker_rate_override: e.target.value })
                    }
                    placeholder="Leave blank to use default"
                  />
                </div>
                {!hideFinancials && (
                  <div>
                    <Label htmlFor="ne-cr">Client rate override (optional)</Label>
                    <Input
                      id="ne-cr"
                      type="number"
                      step="0.01"
                      min="0"
                      value={newEntry.client_rate_override}
                      onChange={(e) =>
                        setNewEntry({ ...newEntry, client_rate_override: e.target.value })
                      }
                      placeholder="Leave blank to use default"
                    />
                  </div>
                )}
                <div>
                  <Label htmlFor="ne-notes">Notes</Label>
                  <Input
                    id="ne-notes"
                    value={newEntry.notes}
                    onChange={(e) => setNewEntry({ ...newEntry, notes: e.target.value })}
                    placeholder="Anything to remember"
                  />
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setShowAddForm(false)}>
                  Cancel
                </Button>
                <Button onClick={addEntry}>
                  <Plus className="h-4 w-4" />
                  Add entry
                </Button>
              </div>
            </Card>
          ) : null}

          {rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {/* Worker filter */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-neutral-500 font-medium">Worker:</span>
                <div className="flex flex-wrap gap-1">
                  {workers.map(w => (
                    <button
                      key={w.id}
                      onClick={() => setWorkerFilter(prev =>
                        prev.includes(w.id) ? prev.filter(id => id !== w.id) : [...prev, w.id]
                      )}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors border ${
                        workerFilter.includes(w.id)
                          ? "bg-brand-600 text-white border-brand-600"
                          : "bg-white text-neutral-600 border-neutral-200 hover:border-brand-400"
                      }`}
                    >
                      {w.name}
                    </button>
                  ))}
                </div>
              </div>
              {/* Client filter */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-neutral-500 font-medium">Client:</span>
                <div className="flex flex-wrap gap-1">
                  {clients.map(c => (
                    <button
                      key={c.id}
                      onClick={() => setClientFilter(prev =>
                        prev.includes(c.id) ? prev.filter(id => id !== c.id) : [...prev, c.id]
                      )}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors border ${
                        clientFilter.includes(c.id)
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-white text-neutral-600 border-neutral-200 hover:border-emerald-400"
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
              {/* Clear + count */}
              {(workerFilter.length > 0 || clientFilter.length > 0) && (
                <button
                  onClick={() => { setWorkerFilter([]); setClientFilter([]); }}
                  className="ml-auto text-xs text-brand-600 hover:text-brand-800"
                >
                  Clear filters
                </button>
              )}
              <span className={`text-xs text-neutral-400 ${workerFilter.length === 0 && clientFilter.length === 0 ? "ml-auto" : ""}`}>
                {filteredRows.length} of {rows.length} entries
              </span>
            </div>
          )}

          {/* Entries table */}
          {loading ? (
            <div className="text-sm text-neutral-500">Loading…</div>
          ) : rows.length === 0 ? (
            <Card className="p-8 text-center">
              <Receipt className="mx-auto h-8 w-8 text-neutral-400" />
              <p className="mt-2 text-sm text-neutral-500">
                No entries for this week yet. Click "Add entry" to log hours.
              </p>
            </Card>
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Worker</th>
                    <th className="px-3 py-2 text-left font-medium">Client</th>
                    <th
                      className="px-3 py-2 text-left font-medium cursor-pointer select-none hover:text-neutral-700"
                      onClick={() => setSortDir(d => d === "asc" ? "desc" : "asc")}
                      title="Click to toggle sort order"
                    >
                      Date {sortDir === "asc" ? "↑" : "↓"}
                    </th>
                    <th className="px-3 py-2 text-right font-medium">Hours</th>
                    <th className="px-3 py-2 text-right font-medium">Worker rate (₦/hr)</th>
                    {!hideFinancials && <th className="px-3 py-2 text-right font-medium">Client rate</th>}
                    <th className="px-3 py-2 text-right font-medium">Wage (NGN)</th>

                    {!hideFinancials && <th className="px-3 py-2 text-right font-medium">Revenue</th>}
                    {!hideFinancials && <th className="px-3 py-2 text-right font-medium">Margin</th>}
                    <th className="px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {sortedRows.map((r) => (
                    <tr key={r.entry.id}>
                      <td className="px-3 py-2 font-medium">{r.worker.name}</td>
                      <td className="px-3 py-2 text-neutral-700">{r.client.name}</td>
                      <td className="px-3 py-2 text-neutral-500 whitespace-nowrap">
                        {fmtDate(r.entry.work_date)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          step="0.25"
                          min="0"
                          className="w-20 rounded border border-neutral-200 px-2 py-1 text-right text-sm tabular-nums focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                          value={r.entry.hours}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value) || 0;
                            updateEntryLocal(r.entry.id, { hours: v });
                            scheduleEntrySave(r.entry.id, { hours: v });
                          }}
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="w-20 rounded border border-neutral-200 px-2 py-1 text-right text-sm tabular-nums focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                          value={r.entry.worker_rate_override ?? r.worker.default_rate_ngn}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value) || 0;
                            updateEntryLocal(r.entry.id, { worker_rate_override: v });
                            scheduleEntrySave(r.entry.id, { worker_rate_override: v });
                          }}
                        />
                      </td>
                      {!hideFinancials && (
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            className="w-20 rounded border border-neutral-200 px-2 py-1 text-right text-sm tabular-nums focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                            value={r.entry.client_rate_override ?? r.client.default_client_rate_usd}
                            onChange={(e) => {
                              const v = parseFloat(e.target.value) || 0;
                              updateEntryLocal(r.entry.id, { client_rate_override: v });
                              scheduleEntrySave(r.entry.id, { client_rate_override: v });
                            }}
                          />
                        </td>
                      )}
                      <td className="px-3 py-2 text-right tabular-nums font-medium text-brand-700">
                        {fmtNgn(r.worker_wage_ngn)}
                      </td>
                      {!hideFinancials && (
                        <td className="px-3 py-2 text-right tabular-nums text-emerald-700">
                          {fmtUsd(r.client_revenue_usd)}
                        </td>
                      )}
                      {!hideFinancials && (
                        <td
                          className={`px-3 py-2 text-right tabular-nums font-medium ${
                            r.margin_ngn >= 0 ? "text-emerald-700" : "text-red-600"
                          }`}
                        >
                          {fxRate > 0 ? fmtNgn(r.margin_ngn) : "—"}
                        </td>
                      )}
                      <td className="px-3 py-2 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteEntry(r.entry.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-600" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-neutral-50 text-xs font-semibold uppercase tracking-wide text-neutral-700">
                  {(() => {
                    const filteredHours = filteredRows.reduce((s, r) => s + r.entry.hours, 0);
                    const filteredWagesNgn = filteredRows.reduce((s, r) => s + r.worker_wage_ngn, 0);
                    const filteredRevenueUsd = filteredRows.reduce((s, r) => s + r.client_revenue_usd, 0);
                    const filteredMarginNgn = filteredRows.reduce((s, r) => s + r.margin_ngn, 0);
                    return (
                      <tr>
                        <td className="px-3 py-2" colSpan={3}>
                          Totals
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {fmtHours(filteredHours)}
                        </td>
                        <td className="px-3 py-2" colSpan={hideFinancials ? 1 : 2}></td>
                        <td className="px-3 py-2 text-right tabular-nums text-brand-700">
                          {fmtNgn(filteredWagesNgn)}
                        </td>

                        {!hideFinancials && (
                          <td className="px-3 py-2 text-right tabular-nums text-emerald-700">
                            {fmtUsd(filteredRevenueUsd)}
                          </td>
                        )}
                        {!hideFinancials && (
                          <td
                            className={`px-3 py-2 text-right tabular-nums ${
                              filteredMarginNgn >= 0 ? "text-emerald-700" : "text-red-600"
                            }`}
                          >
                            {fxRate > 0 ? fmtNgn(filteredMarginNgn) : "—"}
                          </td>
                        )}
                        <td></td>
                      </tr>
                    );
                  })()}
                </tfoot>
              </table>
            </Card>
          )}

          {/* Per-worker / per-client breakdowns */}
          {rows.length > 0 ? (
            <div className={`grid gap-4 ${hideFinancials ? "" : "md:grid-cols-2"}`}>
              <Card className="overflow-hidden">
                <div className="border-b border-neutral-100 bg-neutral-50 px-4 py-2 text-sm font-semibold">
                  By worker
                </div>
                <table className="w-full text-sm">
                  <thead className="text-xs uppercase tracking-wide text-neutral-500">
                    <tr>
                      <th className="px-4 py-2 text-left font-medium">Worker</th>
                      <th className="px-4 py-2 text-right font-medium">Hours</th>
                      <th className="px-4 py-2 text-right font-medium">Wage (NGN)</th>

                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {summary.perWorker.map((p) => (
                      <tr key={p.worker.id}>
                        <td className="px-4 py-2 font-medium">{p.worker.name}</td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {fmtHours(p.hours)}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums font-medium text-brand-700">
                          {fmtNgn(p.wagesNgn)}
                        </td>

                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>

              {!hideFinancials && (
                <Card className="overflow-hidden">
                  <div className="border-b border-neutral-100 bg-neutral-50 px-4 py-2 text-sm font-semibold">
                    By client
                  </div>
                  <table className="w-full text-sm">
                    <thead className="text-xs uppercase tracking-wide text-neutral-500">
                      <tr>
                        <th className="px-4 py-2 text-left font-medium">Client</th>
                        <th className="px-4 py-2 text-right font-medium">Hours</th>
                        <th className="px-4 py-2 text-right font-medium">Revenue</th>
                        <th className="px-4 py-2 text-right font-medium">Margin (NGN)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {summary.perClient.map((p) => (
                        <tr key={p.client.id}>
                          <td className="px-4 py-2 font-medium">{p.client.name}</td>
                          <td className="px-4 py-2 text-right tabular-nums">
                            {fmtHours(p.hours)}
                          </td>
                          <td className="px-4 py-2 text-right tabular-nums text-emerald-700">
                            {fmtUsd(p.revenueUsd)}
                          </td>
                          <td
                            className={`px-4 py-2 text-right tabular-nums font-medium ${
                              p.marginNgn >= 0 ? "text-emerald-700" : "text-red-600"
                            }`}
                          >
                            {fxRate > 0 ? fmtNgn(p.marginNgn) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              )}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
