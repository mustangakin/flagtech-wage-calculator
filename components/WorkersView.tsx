"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, Pencil, Check, X, User } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { Worker } from "@/lib/types";
import { Button } from "./ui/Button";
import { Input, Label, Textarea } from "./ui/Input";
import { Card } from "./ui/Card";
import { fmtUsd } from "@/lib/utils";

type Draft = {
  name: string;
  email: string;
  phone: string;
  payment_method: string;
  bank_details: string;
  default_rate_usd: string;
  notes: string;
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

export function WorkersView() {
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [error, setError] = useState<string | null>(null);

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

  useEffect(() => {
    load();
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
    const payload = {
      name: draft.name.trim(),
      email: draft.email.trim() || null,
      phone: draft.phone.trim() || null,
      payment_method: draft.payment_method.trim() || null,
      bank_details: draft.bank_details.trim() || null,
      default_rate_usd: parseFloat(draft.default_rate_usd) || 0,
      notes: draft.notes.trim() || null,
    };

    const { error } = editingId
      ? await supabase.from("workers").update(payload).eq("id", editingId)
      : await supabase.from("workers").insert(payload);

    if (error) {
      setError(error.message);
      return;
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

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Workers</h2>
          <p className="text-sm text-neutral-500">
            People you pay. Set their default hourly rate in USD.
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
              <Label htmlFor="w-rate">Default hourly rate (USD) *</Label>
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
        <Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Name</th>
                <th className="px-4 py-2 text-right font-medium">Rate / hr</th>
                <th className="px-4 py-2 text-left font-medium">Contact</th>
                <th className="px-4 py-2 text-left font-medium">Payment</th>
                <th className="px-4 py-2 text-center font-medium">Active</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {workers.map((w) => (
                <tr key={w.id} className={w.active ? "" : "opacity-50"}>
                  <td className="px-4 py-3 font-medium">{w.name}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {fmtUsd(w.default_rate_usd)}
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
                      <Button variant="ghost" size="sm" onClick={() => startEdit(w)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => remove(w)}>
                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                      </Button>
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
