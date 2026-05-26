import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "./supabase-server";
import type { UserProfile, UserRole } from "./types";

export async function getSessionUser() {
  const supabase = createSupabaseServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  return user;
}

export async function getSessionProfile(): Promise<UserProfile | null> {
  const supabase = createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("user_profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  return (data as UserProfile) ?? null;
}

export async function requireRole(allowedRoles: UserRole[]): Promise<UserProfile> {
  const profile = await getSessionProfile();
  if (!profile || !allowedRoles.includes(profile.role)) {
    redirect("/login");
  }
  return profile;
}
