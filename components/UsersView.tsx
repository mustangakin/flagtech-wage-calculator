"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Check, X, Shield } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import type { Worker } from "@/lib/types";
import { Button } from "./ui/Button";
import { Input, Label, Select } from "./ui/Input";
import { Card } from "./ui/Card";

type UserRow = {
  id: string;
  email: string | null;
  role: "super_admin" | "finance_admin" | "worker_admin" | "worker";
  worker_id: string | null;
  worker_name: string | null;
  display_name: string | null;
  admin_rate_usd: number | null;
  created_at: string;
};

type Draft = {
  email: string;
  password: string;
  role: string;
  worker_id: string;
  display_name: string;
  admin_rate_usd: string;
};

const blankDraft: Draft = {
  email: "",
  password: "",
  role: "worker",
  worker_id: "",
  display_name: "",
  admin_rate_usd: "",
};

const ROLE_LABELS: Record<string, string> = {
  super_admin:   "Super Admin",
  finance_admin: "Finance Admin",
  worker_admin:  "Worker Admin",
  worker:        "Worker",
};

const ROLE_COLORS: Record<string, string> = {
  super_admin:   "bg-orange-100 text-orange-700 border-orange-200",
  finance_admin: "bg-blue-100 text-blue-700 border-blue-200",
  worker_admin:  "bg-violet-100 text-violet-700 border-violet-200",
  worker:        "bg-neutral-100 text-neutral-700 border-neutral-200",
};

export function UsersView() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function loadUsers() {
    setLoading(true);
    const res = await fetch("/api/users");
    if (res.ok) {
      setUsers(await res.json());
    } else {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Failed to load users");
    }
    setLoading(false);
  }

  async function loadWorkers() {
    const { data } = await supabase
      .from("workers")
      .select("id, name")
      .eq("active", true)
      .order("name", { ascending: true });
    setWorkers((data as Worker[]) ?? []);
  }

  useEffect(() => {
    loadUsers();
    loadWorkers();
  }, []);

  function startNew() {
    setEditingId(null);
    setDraft(blankDraft);
    setShowForm(true);
    setError(null);
  }

  function startEdit(u: UserRow) {
    setEditingId(u.id);
    setDraft({
      email: u.email ?? "",
      password: "",
      role: u.role,
      worker_id: u.worker_id ?? "",
      display_name: u.display_name ?? "",
      admin_rate_usd: u.admin_rate_usd?.toString() ?? "",
    });
    setShowForm(true);
    setError(null);
  }

  function cancelForm() {
    setShowForm(false);
    setEditingId(null);
    setDraft(blankDraft);
    setError(null);
  }

  async function save() {
    setSaving(true);
    setError(null);

    if (editingId) {
      const adminRate = draft.role === "worker_admin" && draft.admin_rate_usd !== ""
        ? parseFloat(draft.admin_rate_usd)
        : null;
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: editingId,
          role: draft.role,
          worker_id: draft.role === "worker" ? draft.worker_id || null : null,
          display_name: draft.display_name.trim() || null,
          admin_rate_usd: draft.role === "worker_admin" ? adminRate : undefined,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error || "Failed to update user");
        setSaving(false);
        return;
      }
    } else {
      if (!draft.email.trim() || !draft.password) {
        setError("Email and password are required");
        setSaving(false);
        return;
      }
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: draft.email.trim(),
          password: draft.password,
          role: draft.role,
          worker_id: draft.role === "worker" ? draft.worker_id || null : null,
          display_name: draft.display_name.trim() || null,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error || "Failed to create user");
        setSaving(false);
        return;
      }
    }

    cancelForm();
    loadUsers();
    setSaving(false);
  }

  async function remove(u: UserRow) {
    if (
      !confirm(
        `Delete ${u.email ?? u.display_name ?? "this user"}? They will lose access immediately.`
      )
    )
      return;
    const res = await fetch(`/api/users?id=${u.id}`, { method: "DELETE" });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(d.error || "Failed to delete user");
      return;
    }
    loadUsers();
  }

  // Workers that don't already have an account linked (exclude the one being edited)
  const availableWorkers = workers.filter(
    (w) =>
      !users.some(
        (u) => u.worker_id === w.id && u.id !== editingId
      )
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">User Accounts</h2>
          <p className="text-sm text-neutral-500">
            Create logins for admins and workers. Workers are linked to their worker record.
          </p>
        </div>
        {!showForm ? (
          <Button onClick={startNew}>
            <Plus className="h-4 w-4" />
            Add user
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
            <h3 className="font-semibold">{editingId ? "Edit user" : "New user"}</h3>
            <Button variant="ghost" size="sm" onClick={cancelForm}>
              <X className="h-4 w-4" />
              Cancel
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {!editingId ? (
              <>
                <div>
                  <Label htmlFor="u-email">Email *</Label>
                  <Input
                    id="u-email"
                    type="email"
                    value={draft.email}
                    onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                    placeholder="worker@example.com"
                  />
                </div>
                <div>
                  <Label htmlFor="u-password">Password *</Label>
                  <Input
                    id="u-password"
                    type="password"
                    value={draft.password}
                    onChange={(e) => setDraft({ ...draft, password: e.target.value })}
                    placeholder="Min 6 characters"
                  />
                </div>
              </>
            ) : null}
            <div>
              <Label htmlFor="u-display">Display name</Label>
              <Input
                id="u-display"
                value={draft.display_name}
                onChange={(e) => setDraft({ ...draft, display_name: e.target.value })}
                placeholder="e.g. John Doe"
              />
            </div>
            <div>
              <Label htmlFor="u-role">Role *</Label>
              <Select
                id="u-role"
                value={draft.role}
                onChange={(e) => setDraft({ ...draft, role: e.target.value, worker_id: "" })}
              >
                <option value="worker">Worker</option>
                <option value="worker_admin">Worker Admin</option>
                <option value="finance_admin">Finance Admin</option>
                <option value="super_admin">Super Admin</option>
              </Select>
            </div>
            {draft.role === "worker" ? (
              <div>
                <Label htmlFor="u-worker">Link to worker record</Label>
                <Select
                  id="u-worker"
                  value={draft.worker_id}
                  onChange={(e) => setDraft({ ...draft, worker_id: e.target.value })}
                >
                  <option value="">Not linked</option>
                  {availableWorkers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
            {draft.role === "worker_admin" ? (
              <div>
                <Label htmlFor="u-admin-rate">Admin Rate (USD/hr)</Label>
                <Input
                  id="u-admin-rate"
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.admin_rate_usd}
                  onChange={(e) => setDraft({ ...draft, admin_rate_usd: e.target.value })}
                  placeholder="e.g. 3.50"
                />
              </div>
            ) : null}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={cancelForm}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              <Check className="h-4 w-4" />
              {saving ? "Saving…" : editingId ? "Save changes" : "Create account"}
            </Button>
          </div>
        </Card>
      ) : null}

      {loading ? (
        <div className="text-sm text-neutral-500">Loading users…</div>
      ) : users.length === 0 ? (
        <Card className="p-8 text-center">
          <Shield className="mx-auto h-8 w-8 text-neutral-400" />
          <p className="mt-2 text-sm text-neutral-500">No user accounts yet.</p>
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Email</th>
                <th className="px-4 py-2 text-left font-medium">Display name</th>
                <th className="px-4 py-2 text-left font-medium">Role</th>
                <th className="px-4 py-2 text-left font-medium">Worker</th>
                <th className="px-4 py-2 text-left font-medium">Joined</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium">{u.email ?? "—"}</td>
                  <td className="px-4 py-3 text-neutral-600">{u.display_name ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${ROLE_COLORS[u.role]}`}
                    >
                      {ROLE_LABELS[u.role]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-neutral-600">{u.worker_name ?? "—"}</td>
                  <td className="px-4 py-3 text-neutral-500">
                    {new Date(u.created_at).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => startEdit(u)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => remove(u)}>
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
