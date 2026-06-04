import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getWeekStart } from "@/lib/utils";

async function getWorkerProfile() {
  const supabase = createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("worker_id, role")
    .eq("id", user.id)
    .single();
  if (!profile || profile.role !== "worker" || !profile.worker_id) return null;
  return { supabase, workerId: profile.worker_id as string };
}

function isValidWorkDate(dateStr: string): boolean {
  const date = new Date(dateStr + "T00:00:00");
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  sevenDaysAgo.setHours(0, 0, 0, 0);
  return date >= sevenDaysAgo && date <= today;
}

export async function GET(req: Request) {
  const ctx = await getWorkerProfile();
  if (!ctx) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const week = searchParams.get("week_starting");
  if (!week) return NextResponse.json({ error: "week_starting is required" }, { status: 400 });

  const { data, error } = await ctx.supabase
    .from("time_entries")
    .select("*")
    .eq("worker_id", ctx.workerId)
    .eq("week_starting", week)
    .order("work_date", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(req: Request) {
  const ctx = await getWorkerProfile();
  if (!ctx) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const { client_id, work_date, hours, start_time, end_time, notes } = body as {
    client_id?: string;
    work_date?: string;
    hours?: number;
    start_time?: string;
    end_time?: string;
    notes?: string;
  };

  if (!client_id || !work_date) {
    return NextResponse.json({ error: "client_id and work_date are required" }, { status: 400 });
  }
  if (!isValidWorkDate(work_date)) {
    return NextResponse.json(
      { error: "You can only log hours for the past 7 days through today" },
      { status: 400 }
    );
  }

  // Calculate hours from start/end time if provided
  let resolvedHours = hours;
  if (start_time && end_time) {
    const [sh, sm] = start_time.split(":").map(Number);
    const [eh, em] = end_time.split(":").map(Number);
    const startMins = sh * 60 + sm;
    const endMins = eh * 60 + em;
    if (endMins <= startMins) {
      return NextResponse.json({ error: "end_time must be after start_time" }, { status: 400 });
    }
    resolvedHours = Math.round(((endMins - startMins) / 60) * 4) / 4;
  }

  if (resolvedHours === undefined) {
    return NextResponse.json({ error: "hours or start_time + end_time are required" }, { status: 400 });
  }

  const week_starting = getWeekStart(new Date(work_date + "T00:00:00"));

  const { data: workerData } = await ctx.supabase
    .from("workers")
    .select("default_rate_ngn")
    .eq("id", ctx.workerId)
    .single();

  const { data, error } = await ctx.supabase
    .from("time_entries")
    .insert({
      worker_id: ctx.workerId,
      client_id,
      work_date,
      week_starting,
      hours: resolvedHours,
      start_time: start_time || null,
      end_time: end_time || null,
      notes: notes?.trim() || null,
      worker_rate_override: workerData?.default_rate_ngn ?? null,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "You already logged hours for this client on that date. Edit the existing entry instead." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
}

export async function PATCH(req: Request) {
  const ctx = await getWorkerProfile();
  if (!ctx) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const { id, hours, notes } = body as { id?: string; hours?: number; notes?: string };

  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  // Verify this entry belongs to the worker
  const { data: entry } = await ctx.supabase
    .from("time_entries")
    .select("worker_id")
    .eq("id", id)
    .single();

  if (!entry || entry.worker_id !== ctx.workerId) {
    return NextResponse.json({ error: "Entry not found" }, { status: 404 });
  }

  const patch: Record<string, unknown> = {};
  if (hours !== undefined) patch.hours = hours;
  if (notes !== undefined) patch.notes = notes?.trim() || null;

  const { error } = await ctx.supabase.from("time_entries").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true });
}
