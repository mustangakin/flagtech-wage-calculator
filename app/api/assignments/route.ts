import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

async function getAdminProfile() {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  const allowed = ["super_admin", "finance_admin", "worker_admin"];
  if (!profile || !allowed.includes(profile.role)) return null;
  return { supabase, user, role: profile.role as string };
}

export async function GET(req: Request) {
  const ctx = await getAdminProfile();
  if (!ctx) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date");
  if (!date) return NextResponse.json({ error: "date is required" }, { status: 400 });

  const { data, error } = await ctx.supabase
    .from("worker_assignments")
    .select(
      "*, workers(name), clients(name)"
    )
    .eq("assigned_date", date)
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const assignments = (data ?? []).map((row: Record<string, unknown>) => ({
    ...row,
    worker_name: (row.workers as { name: string } | null)?.name ?? null,
    client_name: (row.clients as { name: string } | null)?.name ?? null,
    workers: undefined,
    clients: undefined,
  }));

  return NextResponse.json(assignments);
}

export async function POST(req: Request) {
  const ctx = await getAdminProfile();
  if (!ctx) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const { worker_id, client_id, assigned_date, hours_assigned, notes } = body as {
    worker_id?: string;
    client_id?: string;
    assigned_date?: string;
    hours_assigned?: number;
    notes?: string;
  };

  if (!worker_id || !client_id || !assigned_date || hours_assigned === undefined) {
    return NextResponse.json(
      { error: "worker_id, client_id, assigned_date, and hours_assigned are required" },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase
    .from("worker_assignments")
    .insert({
      worker_id,
      client_id,
      assigned_date,
      hours_assigned,
      assigned_by_id: ctx.user.id,
      notes: notes?.trim() || null,
    })
    .select("*, workers(name), clients(name)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const assignment = {
    ...data,
    worker_name: (data.workers as { name: string } | null)?.name ?? null,
    client_name: (data.clients as { name: string } | null)?.name ?? null,
    workers: undefined,
    clients: undefined,
  };

  return NextResponse.json(assignment, { status: 201 });
}
