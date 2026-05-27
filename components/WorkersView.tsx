"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Pencil, Check, X, User, Clock, Search } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import type { Worker, UserProfile } from "@/lib/types";
import { Button } from "./ui/Button";
import { Input, Label, Textarea } from "./ui/Input";
import { Card } from "./ui/Card";
import { fmtNgn, fmtUsd } from "@/lib/utils";

type Draft = {
  name: string;
  email: string;
  phone: string;
  payment_method: string;
  bank_details: string;
  default_rate_usd: string;
  notes: string;
};

type RateChangeLog = {
  id: string;
  worker_id: string;
  old_rate: number;
  new_rate: number;
  changed_by_name: string | null;
  changed_at: string;
};

const blankDraft: Draft = {
  name: "",
  email: "",
  phone: "",
  payment_method: "",
  bank_details: "",
  default_rate_usd: "",
  notes: "",
};

export function WorkersView({ currentUser }: { currentUser?: UserProfile | null }) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [error, setError] = useState<string | null>(null);
  const [rateHistory, setRateHistory] = useState<RateChangeLog[]>([]);
  const [historyWorkerId, setHistoryWorkerId] = useState<string | null>(null);
  const [fxRate, setFxRate] = useState(0);
  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [paymentFilter, setPaymentFilter] = useState("all");

  async function load() {
    setLoading(true);
    const { data, error } = await supabase
      .from("workers")
      .select("*")
      .order("name", { ascending: true });
    if (error) {
      setError(error.message);
    } else {
      setWorkers((data as Worker[]) ?? []);
      setError(null);
    }
    setLoading(false);
  }

  async function loadHistory() {
    const { data } = await supabase
      .from("rate_change_log")
      .select("*")
      .order("changed_at", { ascending: false });
    setRateHistory((data as RateChangeLog[]) ?? []);
  }

  useEffect(() => {
    load();
    loadHistory();
    supabase
      .from("fx_rates")
      .select("ngn_per_usd")
      .order("week_starting", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => { if (data) setFxRate(data.ngn_per_usd); });
  }, []);

  function startNew() {
    setEditingId(null);
    setDraft(blankDraft);
    setShowForm(true);
  }

  function startEdit(w: Worker) {
    setEditingId(w.id);
    setDraft({
      name: w.name,
      email: w.email ?? "",
      phone: w.phone ?? "",
      payment_method: w.payment_method ?? "",
      bank_details: w.bank_details ?? "",
      default_rate_usd: String(w.default_rate_usd ?? ""),
      notes: w.notes ?? "",
    });
    setShowForm(true);
  }

  function cancelForm() {
    setShowForm(false);
    setEditingId(null);
    setDraft(blankDraft);
  }

  async function save() {
    if (!draft.name.trim()) {
      setError("Name is required");
      return;
    }
    const newRate = parseFloat(draft.default_rate_usd) || 0;
    const payload = {
      name: draft.name.trim(),
      email: draft.email.trim() || null,
      phone: draft.phone.trim() || null,
      payment_method: draft.payment_method.trim() || null,
      bank_details: draft.bank_details.trim() || null,
      default_rate_usd: newRate,
      notes: draft.notes.trim() || null,
    };

    if (editingId) {
      const existing = workers.find(w => w.id === editingId);
      const { error } = await supabase.from("workers").update(payload).eq("id", editingId);
      if (error) {
        setError(error.message);
        return;
      }
      if (existing && newRate !== existing.default_rate_usd) {
        await supabase.from("rate_change_log").insert({
          worker_id: editingId,
          old_rate: existing.default_rate_usd,
          new_rate: newRate,
          changed_by_id: currentUser?.id ?? null,
          changed_by_name: currentUser?.display_name ?? "Unknown",
        });
        await loadHistory();
      }
    } else {
      const { error } = await supabase.from("workers").insert(payload);
      if (error) {
        setError(error.message);
        return;
      }
    }
    cancelForm();
    load();
  }

  async function toggleActive(w: Worker) {
    const { error } = await supabase
      .from("workers")
      .update({ active: !w.active })
      .eq("id", w.id);
    if (error) setError(error.message);
    else load();
  }

  async function remove(w: Worker) {
    if (!confirm(`Delete ${w.name}? This will also delete all their hours entries.`)) return;
    const { error } = await supabase.from("workers").delete().eq("id", w.id);
    if (error) setError(error.message);
    else load();
  }

  // Latest edit per worker (for inline badge)
  const lastEditByWorker = useMemo(() => {
    const map: Record<string, RateChangeLog> = {};
    for (const log of rateHistory) {
      if (!map[log.worker_id]) map[log.worker_id] = log;
    }
    return map;
  }, [rateHistory]);

  // Unique payment methods for filter dropdown
  const paymentMethods = useMemo(() => {
    const set = new Set(workers.map(w => w.payment_method).filter(Boolean));
    return Array.from(set) as string[];
  }, [workers]);

  // Filtered workers
  const filteredWorkers = useMemo(() => {
    return workers.filter(w => {
      if (search && !w.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (statusFilter === "active" && !w.active) return false;
      if (statusFilter === "inactive" && w.active) return false;
      if (paymentFilter !== "all" && w.payment_method !== paymentFilter) return false;
      return true;
    });
  }, [workers, search, statusFilter, paymentFilter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Workers</h2>
          <p className="text-sm text-neutral-500">
            People you pay. Set their hourly rate in USD — wages are shown in ₦ using the weekly FX rate.
          </p>
        </div>
        {!showForm ? (
          <Button onClick={startNew}>
            <Plus className="h-4 w-4" />
            Add worker
          </Button>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {showForm ? (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold">{editingId ? "Edit worker" : "New worker"}</h3>
            <Button variant="ghost" size="sm" onClick={cancelForm}>
              <X className="h-4 w-4" />
              Cancel
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <Label htmlFor="w-name">Name *</Label>
              <Input
                id="w-name"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="Full name"
              />
            </div>
            <div>
              <Label htmlFor="w-rate">Hourly rate (USD/hr) *</Label>
              <Input
                id="w-rate"
                type="number"
                step="0.01"
                min="0"
                value={draft.default_rate_usd}
                onChange={(e) => setDraft({ ...draft, default_rate_usd: e.target.value })}
                placeholder="e.g. 8.00"
              />
            </div>
            <div>
              <Label htmlFor="w-email">Email</Label>
              <Input
                id="w-email"
                type="email"
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="w-phone">Phone</Label>
              <Input
                id="w-phone"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                placeholder="e.g. +234 803..."
              />
            </div>
            <div>
              <Label htmlFor="w-pm">Payment method</Label>
              <Input
                id="w-pm"
                value={draft.payment_method}
                onChange={(e) => setDraft({ ...draft, payment_method: e.target.value })}
                placeholder="GTBank, OPay, USDT, etc."
              />
            </div>
            <div>
              <Label htmlFor="w-bank">Bank / account details</Label>
              <Input
                id="w-bank"
                value={draft.bank_details}
                onChange={(e) => setDraft({ ...draft, bank_details: e.target.value })}
                placeholder="Account name • number"
              />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="w-notes">Notes</Label>
              <Textarea
                id="w-notes"
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                placeholder="Anything else worth tracking"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={cancelForm}>
              Cancel
            </Button>
            <Button onClick={save}>
              <Check className="h-4 w-4" />
              {editingId ? "Save changes" : "Add worker"}
            </Button>
          </div>
        </Card>
      ) : null}

      {!loading && workers.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              placeholder="Search workers…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="rounded-lg border border-neutral-200 bg-white pl-8 pr-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>
          {/* Status pills */}
          <div className="flex rounded-lg border border-neutral-200 bg-white overflow-hidden text-sm">
            {(["all", "active", "inactive"] as const).map(s => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 capitalize transition-colors ${statusFilter === s ? "bg-brand-600 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
              >
                {s}
              </button>
            ))}
          </div>
          {/* Payment method filter */}
          {paymentMethods.length > 0 && (
            <select
              value={paymentFilter}
              onChange={e => setPaymentFilter(e.target.value)}
              className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-sm text-neutral-600 focus:border-brand-500 focus:outline-none"
            >
              <option value="all">All payment methods</option>
              {paymentMethods.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          )}
          {/* Result count */}
          <span className="ml-auto text-xs text-neutral-400">
            {filteredWorkers.length} of {workers.length} workers
          </span>
        </div>
      )}

      {loading ? (
        <div className="text-sm text-neutral-500">Loading workers…</div>
      ) : workers.length === 0 ? (
        <Card className="p-8 text-center">
          <User className="mx-auto h-8 w-8 text-neutral-400" />
          <p className="mt-2 text-sm text-neutral-500">
            No workers yet. Add your first one above.
          </p>
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Name</th>
                <th className="px-4 py-2 text-right font-medium">Rate (₦/hr)</th>
                <th className="px-4 py-2 text-left font-medium">Contact</th>
                <th className="px-4 py-2 text-left font-medium">Payment</th>
                <th className="px-4 py-2 text-center font-medium">Active</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filteredWorkers.map((w) => (
                <>
                  <tr key={w.id} className={w.active ? "" : "opacity-50"}>
                    <td className="px-4 py-3 font-medium">{w.name}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-col items-end gap-0.5">
                        <span className="tabular-nums">{fxRate > 0 ? fmtNgn(w.default_rate_usd * fxRate) : fmtUsd(w.default_rate_usd)}</span>
                        {lastEditByWorker[w.id] && (
                          <span className="text-xs text-neutral-400">
                            ↻ {lastEditByWorker[w.id].changed_by_name ?? "Unknown"} · {new Date(lastEditByWorker[w.id].changed_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-neutral-600">
                      {w.email || w.phone || "—"}
                    </td>
                    <td className="px-4 py-3 text-neutral-600">{w.payment_method || "—"}</td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => toggleActive(w)}
                        className={`inline-flex h-5 w-9 rounded-full transition-colors ${
                          w.active ? "bg-emerald-500" : "bg-neutral-300"
                        }`}
                        aria-label="Toggle active"
                      >
                        <span
                          className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${
                            w.active ? "translate-x-4" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        {rateHistory.some(r => r.worker_id === w.id) && (
                          <Button variant="ghost" size="sm" onClick={() => setHistoryWorkerId(historyWorkerId === w.id ? null : w.id)} title="Rate history">
                            <Clock className="h-3.5 w-3.5 text-neutral-400" />
                          </Button>
                        )}
                        <Button variant="ghost" size="sm" onClick={() => startEdit(w)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => remove(w)}>
                          <Trash2 className="h-3.5 w-3.5 text-red-600" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                  {historyWorkerId === w.id && (
                    <tr key={`hist-${w.id}`}>
                      <td colSpan={6} className="px-4 pb-3 pt-0">
                        <div className="rounded-lg border border-neutral-100 bg-neutral-50 p-3">
                          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Rate history</p>
                          <div className="space-y-1.5">
                            {rateHistory.filter(r => r.worker_id === w.id).map(log => (
                              <div key={log.id} className="flex items-center gap-2 text-xs text-neutral-600">
                                <span className="font-mono tabular-nums text-red-500">{fxRate > 0 ? fmtNgn(log.old_rate * fxRate) : fmtUsd(log.old_rate)}</span>
                                <span className="text-neutral-400">→</span>
                                <span className="font-mono tabular-nums text-emerald-600">{fxRate > 0 ? fmtNgn(log.new_rate * fxRate) : fmtUsd(log.new_rate)}</span>
                                <span className="text-neutral-400">by</span>
                                <span className="font-medium">{log.changed_by_name ?? "Unknown"}</span>
                                <span className="ml-auto text-neutral-400">{new Date(log.changed_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
