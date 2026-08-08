import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/api/client";
import { useAuth } from "./useAuth";
import { useAuthProfile } from "./useAuthProfile";
import type { AppRole } from "@/types/domain";

export type PermissionAction = "view" | "create" | "edit" | "delete" | "approve";
export type ModulePermissions = Record<PermissionAction, boolean>;
export type AccessState = "loading" | "authorized" | "unauthorized";

const EMPTY: ModulePermissions = {
  view: false,
  create: false,
  edit: false,
  delete: false,
  approve: false,
};

export function canAccess(
  permissions: ModulePermissions | undefined,
  action: PermissionAction,
  isSuperAdmin = false,
) {
  return isSuperAdmin || permissions?.[action] === true;
}

/**
 * Loads role_permissions rows for the current user's roles, keyed by module name.
 * MD always returns full permissions regardless of table contents.
 */
export function useModulePermissions(moduleName: string) {
  const { user, loading: authLoading } = useAuth();
  const profileQ = useAuthProfile();
  const roles = profileQ.data?.roles;
  const rolesForQuery = roles ?? [];
  const profileLoaded = !user || profileQ.isSuccess || !!profileQ.data || profileQ.isError;
  const shouldLoadPermissions = moduleName !== "__none__";
  const isSuperAdmin = rolesForQuery.includes("MD" as AppRole);

  const query = useQuery({
    queryKey: ["role_permissions", moduleName, rolesForQuery.slice().sort().join(",")],
    enabled: shouldLoadPermissions && !!user && profileLoaded && rolesForQuery.length > 0 && !isSuperAdmin,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<ModulePermissions> => {
      const { data, error } = await supabase
        .from("role_permissions")
        .select("role, permissions")
        .eq("module_name", moduleName)
        .in("role", rolesForQuery);
      if (error) throw error;

      const merged: ModulePermissions = { ...EMPTY };
      for (const row of data ?? []) {
        const p = (row.permissions ?? {}) as Partial<ModulePermissions>;
        (Object.keys(merged) as PermissionAction[]).forEach((k) => {
          if (p[k]) merged[k] = true;
        });
      }
      return merged;
    },
  });

  const permissions: ModulePermissions | undefined = !profileLoaded
    ? undefined
    : isSuperAdmin
    ? { view: true, create: true, edit: true, delete: true, approve: true }
    : shouldLoadPermissions
      ? query.data ?? EMPTY
      : undefined;

  const permissionsLoaded =
    !user ||
    !profileLoaded ||
    !shouldLoadPermissions ||
    isSuperAdmin ||
    (!!profileQ.data && rolesForQuery.length === 0) ||
    query.isSuccess ||
    query.isError;
  const isLoading = authLoading || (!!user && (!profileLoaded || !permissionsLoaded));
  const can = (action: PermissionAction) => canAccess(permissions, action, isSuperAdmin);

  if (typeof window !== "undefined") {
    console.log("[permissions]", {
      moduleName,
      user: user?.id ?? null,
      roles: rolesForQuery,
      permissions,
      loading: isLoading,
      profileLoaded,
      permissionsLoaded,
    });
  }

  return {
    permissions,
    can,
    isSuperAdmin,
    roles: rolesForQuery,
    isLoading,
    isError: profileQ.isError || query.isError,
  };
}

/** Convenience for route guards: returns true once we know the answer. */
export function useCanAccess(moduleName: string, action: PermissionAction) {
  const { can, isLoading } = useModulePermissions(moduleName);
  return { allowed: can(action), isLoading };
}
