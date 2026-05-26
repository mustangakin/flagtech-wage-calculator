import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function GET() {
  const supabase = createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("worker_id, role")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role !== "worker") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!profile.worker_id) {
    return NextResponse.json({ error: "No worker record linked to your account" }, { status: 404 });
  }

  const { data: worker, error } = await supabase
    .from("workers")
    .select("*")
    .eq("id", profile.worker_id)
    .single();

  if (error || !worker) {
    return NextResponse.json({ error: "Worker record not found" }, { status: 404 });
  }

  return NextResponse.json(worker);
}
