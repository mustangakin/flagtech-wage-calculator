import { NextResponse } from "next/server";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase-server";

async function assertSuperAdmin() {
  const supabase = createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (profile?.role !== "super_admin") return null;
  return user;
}

export async function GET() {
  const caller = await assertSuperAdmin();
  if (!caller) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const service = createSupabaseServiceClient();
  const supabase = createSupabaseServerClient();

  const { data: profiles, error } = await supabase
    .from("user_profiles")
    .select("*, workers(name)")
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Fetch emails from auth.users via service client
  const { data: authUsers, error: authErr } = await service.auth.admin.listUsers();
  if (authErr) return NextResponse.json({ error: authErr.message }, { status: 500 });

  const emailMap = new Map(authUsers.users.map((u) => [u.id, u.email]));

  const result = (profiles ?? []).map((p: Record<string, unknown>) => ({
    id: p.id,
    email: emailMap.get(p.id as string) ?? null,
    role: p.role,
    worker_id: p.worker_id,
    worker_name: (p.workers as { name: string } | null)?.name ?? null,
    display_name: p.display_name,
    created_at: p.created_at,
  }));

  return NextResponse.json(result);
}

export async function POST(req: Request) {
  const caller = await assertSuperAdmin();
  if (!caller) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const { email, password, role, worker_id, display_name } = body as {
    email?: string;
    password?: string;
    role?: string;
    worker_id?: string;
    display_name?: string;
  };

  if (!email || !password || !role) {
    return NextResponse.json({ error: "email, password, and role are required" }, { status: 400 });
  }
  if (!["super_admin", "finance_admin", "worker_admin", "worker"].includes(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }

  const service = createSupabaseServiceClient();

  const { data: authUser, error: createErr } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (createErr || !authUser.user) {
    return NextResponse.json({ error: createErr?.message ?? "Failed to create user" }, { status: 500 });
  }

  const supabase = createSupabaseServerClient();
  const { error: profileErr } = await supabase.from("user_profiles").insert({
    id: authUser.user.id,
    role,
    worker_id: worker_id || null,
    display_name: display_name || null,
  });

  if (profileErr) {
    // Cleanup: delete the auth user since profile creation failed
    await service.auth.admin.deleteUser(authUser.user.id);
    return NextResponse.json({ error: profileErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, id: authUser.user.id });
}

export async function PATCH(req: Request) {
  const caller = await assertSuperAdmin();
  if (!caller) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const { id, role, worker_id, display_name, admin_rate_ngn } = body as {
    id?: string;
    role?: string;
    worker_id?: string | null;
    display_name?: string | null;
    admin_rate_ngn?: number | null;
  };

  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  if (role && !["super_admin", "finance_admin", "worker_admin", "worker"].includes(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }

  // Guard: ensure at least one super_admin remains
  if (role && role !== "super_admin") {
    const supabase = createSupabaseServerClient();
    const { data: superAdmins } = await supabase
      .from("user_profiles")
      .select("id")
      .eq("role", "super_admin");
    if ((superAdmins ?? []).length === 1 && (superAdmins ?? [])[0]?.id === id) {
      return NextResponse.json(
        { error: "Cannot demote the last super_admin account" },
        { status: 400 }
      );
    }
  }

  const patch: Record<string, unknown> = {};
  if (role !== undefined) patch.role = role;
  if (worker_id !== undefined) patch.worker_id = worker_id;
  if (display_name !== undefined) patch.display_name = display_name;
  if (admin_rate_ngn !== undefined) patch.admin_rate_ngn = admin_rate_ngn;

  const supabase = createSupabaseServerClient();
  const { error } = await supabase.from("user_profiles").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const caller = await assertSuperAdmin();
  if (!caller) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  // Guard: cannot delete the last super_admin
  const supabase = createSupabaseServerClient();
  const { data: target } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", id)
    .single();
  if (target?.role === "super_admin") {
    const { data: superAdmins } = await supabase
      .from("user_profiles")
      .select("id")
      .eq("role", "super_admin");
    if ((superAdmins ?? []).length <= 1) {
      return NextResponse.json(
        { error: "Cannot delete the last super_admin account" },
        { status: 400 }
      );
    }
  }

  const service = createSupabaseServiceClient();
  const { error } = await service.auth.admin.deleteUser(id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true });
}
