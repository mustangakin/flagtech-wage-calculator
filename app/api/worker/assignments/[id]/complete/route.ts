import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getWeekStart } from "@/lib/utils";

function hoursFromTimes(startTime: string, endTime: string): number | null {
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return null;
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;
  if (endMins <= startMins) return null;
  return Math.round(((endMins - startMins) / 60) * 4) / 4; // round to nearest 0.25
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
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

  const { id } = await params;

  // Load the assignment and verify ownership
  const { data: assignment, error: aErr } = await supabase
    .from("worker_assignments")
    .select("*")
    .eq("id", id)
    .eq("worker_id", profile.worker_id)
    .eq("status", "pending")
    .single();

  if (aErr || !assignment) {
    return NextResponse.json(
      { error: "Assignment not found or already completed" },
      { status: 404 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const { start_time, end_time } = body as {
    start_time?: string;
    end_time?: string;
  };

  // Determine hours: use calculated from times if provided, else use assigned hours
  let hours: number = assignment.hours_assigned;
  let resolvedStartTime: string | null = null;
  let resolvedEndTime: string | null = null;

  if (start_time && end_time) {
    const computed = hoursFromTimes(start_time, end_time);
    if (computed === null) {
      return NextResponse.json(
        { error: "end_time must be after start_time" },
        { status: 400 }
      );
    }
    hours = computed;
    resolvedStartTime = start_time;
    resolvedEndTime = end_time;
  }

  const work_date: string = assignment.assigned_date;
  const week_starting = getWeekStart(new Date(work_date + "T00:00:00"));

  // Get the worker's current rate (NGN) for the entry snapshot
  const { data: workerData } = await supabase
    .from("workers")
    .select("default_rate_ngn")
    .eq("id", profile.worker_id)
    .single();

  // Try to insert; if a conflict exists on the same worker+client+work_date, update instead
  const insertPayload = {
    worker_id: profile.worker_id,
    client_id: assignment.client_id,
    work_date,
    week_starting,
    hours,
    start_time: resolvedStartTime,
    end_time: resolvedEndTime,
    worker_rate_override: workerData?.default_rate_ngn ?? null,
  };

  let { data: entryData, error: entryErr } = await supabase
    .from("time_entries")
    .insert(insertPayload)
    .select("*")
    .single();

  if (entryErr) {
    if (entryErr.code === "23505") {
      // Conflict — update the existing row
      const { data: updated, error: updateErr } = await supabase
        .from("time_entries")
        .update({ hours, start_time: resolvedStartTime, end_time: resolvedEndTime, updated_at: new Date().toISOString() })
        .eq("worker_id", profile.worker_id)
        .eq("client_id", assignment.client_id)
        .eq("work_date", work_date)
        .select("*")
        .single();
      if (updateErr) return NextResponse.json({ error: updateErr.message }, { status: 500 });
      entryData = updated;
    } else {
      return NextResponse.json({ error: entryErr.message }, { status: 500 });
    }
  }

  // Mark assignment as completed
  await supabase
    .from("worker_assignments")
    .update({ status: "completed", updated_at: new Date().toISOString() })
    .eq("id", id);

  return NextResponse.json({ ok: true, entry: entryData });
}
