import { supabase } from "./client";
import { toAppError } from "@/lib/errors";
import type { AppRole, UserRole } from "@/types/domain";

export async function getMyRoles(userId?: string): Promise<AppRole[]> {
  const resolvedUserId = userId ?? (await supabase.auth.getUser()).data.user?.id;
  if (!resolvedUserId) return [];
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", resolvedUserId);
  if (error) throw toAppError(error);
  return (data ?? []).map((r) => r.role as AppRole);
}

async function invokeRoles<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke<{ data?: T; error?: string }>(
    "roles-admin",
    { body: { action, ...body } },
  );
  if (error) throw toAppError(error, "Couldn't update roles. Please try again.");
  if (data?.error) throw new Error(data.error);
  return data?.data as T;
}

export interface UserRoleAssignment {
  id: string;
  role: AppRole;
  location_id: string | null;
  created_at: string;
}

export async function listUserRoles(userId: string): Promise<UserRoleAssignment[]> {
  return invokeRoles<UserRoleAssignment[]>("list-user-roles", { userId });
}

export async function assignUserRole(
  userId: string,
  role: AppRole,
  locationId: string | null,
): Promise<UserRole> {
  return invokeRoles<UserRole>("assign-role", { userId, role, locationId });
}

export async function removeUserRole(roleRowId: string): Promise<void> {
  await invokeRoles<{ ok: true }>("remove-role", { roleRowId });
}
