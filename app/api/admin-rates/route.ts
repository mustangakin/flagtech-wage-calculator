import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

async function assertFinanceOrSuperAdmin() {
  const supabase = createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (!profile || !["finance_admin", "super_admin"].includes(profile.role)) return null;
  return user;
}

export async function GET() {
  const caller = await assertFinanceOrSuperAdmin();
  if (!caller) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const supabase = createSupabaseServerClient();
  const { data, error } = await supabase
    .from("user_profiles")
    .select("id, display_name, worker_id, admin_rate_usd")
    .eq("role", "worker_admin")
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json(data ?? []);
}

export async function PATCH(req: Request) {
  const caller = await assertFinanceOrSuperAdmin();
  if (!caller) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const { id, admin_rate_usd } = body as { id?: string; admin_rate_usd?: number | null };

  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const supabase = createSupabaseServerClient();

  // Verify target user is a worker_admin
  const { data: target } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", id)
    .single();

  if (target?.role !== "worker_admin") {
    return NextResponse.json({ error: "Target user must be a worker_admin" }, { status: 400 });
  }

  const { error } = await supabase
    .from("user_profiles")
    .update({ admin_rate_usd: admin_rate_usd ?? null })
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true });
}
