"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Pencil, Check, X, Briefcase, Search } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import type { Client } from "@/lib/types";
import { Button } from "./ui/Button";
import { Input, Label, Textarea } from "./ui/Input";
import { Card } from "./ui/Card";
import { fmtUsd } from "@/lib/utils";

type Draft = {
  name: string;
  description: string;
  default_client_rate_usd: string;
  notes: string;
};

const blankDraft: Draft = {
  name: "",
  description: "",
  default_client_rate_usd: "",
  notes: "",
};

export function ClientsView() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  const filteredClients = useMemo(() => {
    return clients.filter(c => {
      if (search && !c.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (statusFilter === "active" && !c.active) return false;
      if (statusFilter === "inactive" && c.active) return false;
      return true;
    });
  }, [clients, search, statusFilter]);

  async function load() {
    setLoading(true);
    const { data, error } = await supabase
      .from("clients")
      .select("*")
      .order("name", { ascending: true });
    if (error) {
      setError(error.message);
    } else {
      setClients((data as Client[]) ?? []);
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

  function startEdit(c: Client) {
    setEditingId(c.id);
    setDraft({
      name: c.name,
      description: c.description ?? "",
      default_client_rate_usd: String(c.default_client_rate_usd ?? ""),
      notes: c.notes ?? "",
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
      description: draft.description.trim() || null,
      default_client_rate_usd: parseFloat(draft.default_client_rate_usd) || 0,
      notes: draft.notes.trim() || null,
    };

    const { error } = editingId
      ? await supabase.from("clients").update(payload).eq("id", editingId)
      : await supabase.from("clients").insert(payload);

    if (error) {
      setError(error.message);
      return;
    }
    cancelForm();
    load();
  }

  async function toggleActive(c: Client) {
    const { error } = await supabase
      .from("clients")
      .update({ active: !c.active })
      .eq("id", c.id);
    if (error) setError(error.message);
    else load();
  }

  async function remove(c: Client) {
    if (!confirm(`Delete ${c.name}? This will also delete all hours entries for this client.`))
      return;
    const { error } = await supabase.from("clients").delete().eq("id", c.id);
    if (error) setError(error.message);
    else load();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Clients</h2>
          <p className="text-sm text-neutral-500">
            The accounts you bill (Outlier projects, direct clients). Default client rate is what the client pays you per hour.
          </p>
        </div>
        {!showForm ? (
          <Button onClick={startNew}>
            <Plus className="h-4 w-4" />
            Add client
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
            <h3 className="font-semibold">{editingId ? "Edit client" : "New client"}</h3>
            <Button variant="ghost" size="sm" onClick={cancelForm}>
              <X className="h-4 w-4" />
              Cancel
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <Label htmlFor="c-name">Name *</Label>
              <Input
                id="c-name"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="e.g. Outlier — Coding"
              />
            </div>
            <div>
              <Label htmlFor="c-rate">Default client rate (USD/hr) *</Label>
              <Input
                id="c-rate"
                type="number"
                step="0.01"
                min="0"
                value={draft.default_client_rate_usd}
                onChange={(e) =>
                  setDraft({ ...draft, default_client_rate_usd: e.target.value })
                }
                placeholder="e.g. 15.00"
              />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="c-desc">Description</Label>
              <Input
                id="c-desc"
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder="Short description of the project"
              />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="c-notes">Notes</Label>
              <Textarea
                id="c-notes"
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
              {editingId ? "Save changes" : "Add client"}
            </Button>
          </div>
        </Card>
      ) : null}

      {!loading && clients.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              placeholder="Search clients…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="rounded-lg border border-neutral-200 bg-white pl-8 pr-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>
          <div className="flex rounded-lg border border-neutral-200 bg-white overflow-hidden text-sm">
            {(["all","active","inactive"] as const).map(s => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 capitalize transition-colors ${statusFilter === s ? "bg-brand-600 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
              >
                {s}
              </button>
            ))}
          </div>
          <span className="ml-auto text-xs text-neutral-400">
            {filteredClients.length} of {clients.length} clients
          </span>
        </div>
      )}

      {loading ? (
        <div className="text-sm text-neutral-500">Loading clients…</div>
      ) : clients.length === 0 ? (
        <Card className="p-8 text-center">
          <Briefcase className="mx-auto h-8 w-8 text-neutral-400" />
          <p className="mt-2 text-sm text-neutral-500">
            No clients yet. Add your first one above.
          </p>
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Name</th>
                <th className="px-4 py-2 text-left font-medium">Description</th>
                <th className="px-4 py-2 text-right font-medium">Client rate / hr</th>
                <th className="px-4 py-2 text-center font-medium">Active</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filteredClients.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-sm text-neutral-400">No clients match your filters.</td></tr>
              )}
              {filteredClients.map((c) => (
                <tr key={c.id} className={c.active ? "" : "opacity-50"}>
                  <td className="px-4 py-3 font-medium">{c.name}</td>
                  <td className="px-4 py-3 text-neutral-600">{c.description || "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {fmtUsd(c.default_client_rate_usd)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() => toggleActive(c)}
                      className={`inline-flex h-5 w-9 rounded-full transition-colors ${
                        c.active ? "bg-emerald-500" : "bg-neutral-300"
                      }`}
                      aria-label="Toggle active"
                    >
                      <span
                        className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${
                          c.active ? "translate-x-4" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => startEdit(c)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => remove(c)}>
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
