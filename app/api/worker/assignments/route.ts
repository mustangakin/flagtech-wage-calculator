import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { format } from "date-fns";

export async function GET() {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("role, worker_id")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role !== "worker" || !profile.worker_id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Return pending assignments for today + next 2 days
  const today = format(new Date(), "yyyy-MM-dd");
  const twoDaysLater = format(
    new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
    "yyyy-MM-dd"
  );

  const { data, error } = await supabase
    .from("worker_assignments")
    .select("*, clients(name)")
    .eq("worker_id", profile.worker_id)
    .eq("status", "pending")
    .gte("assigned_date", today)
    .lte("assigned_date", twoDaysLater)
    .order("assigned_date", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const assignments = (data ?? []).map((row: Record<string, unknown>) => ({
    ...row,
    client_name: (row.clients as { name: string } | null)?.name ?? null,
    clients: undefined,
  }));

  return NextResponse.json(assignments);
}
