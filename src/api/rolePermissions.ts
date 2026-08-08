import { supabase } from "./client";
import { toAppError } from "@/lib/errors";
import type { AppRole } from "@/types/domain";

export interface RolePermissionRow {
  id: string;
  role: AppRole;
  module_name: string;
  permissions: {
    view?: boolean;
    create?: boolean;
    edit?: boolean;
    delete?: boolean;
    approve?: boolean;
  };
  updated_at: string;
}

export const PERMISSION_ACTIONS = ["view", "create", "edit", "delete", "approve"] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export async function listRolePermissions(): Promise<RolePermissionRow[]> {
  const { data, error } = await supabase
    .from("role_permissions")
    .select("*")
    .order("role")
    .order("module_name");
  if (error) throw toAppError(error);
  return (data ?? []) as RolePermissionRow[];
}

export async function upsertRolePermission(
  role: AppRole,
  module_name: string,
  permissions: RolePermissionRow["permissions"],
): Promise<void> {
  const { error } = await supabase
    .from("role_permissions")
    .upsert(
      { role, module_name, permissions: permissions as never },
      { onConflict: "role,module_name" },
    );
  if (error) throw toAppError(error, "Couldn't update role permissions.");
}
