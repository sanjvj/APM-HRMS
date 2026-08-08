import { Navigate, useLocation } from "@/lib/router-compat";
import { Loader2 } from "lucide-react";
import { useAuth, useAuthProfile, useModulePermissions } from "@/features/auth";
import type { AppRole } from "@/types/domain";
import type { AccessState, PermissionAction } from "@/features/auth/usePermissions";

interface Props {
  children: React.ReactNode;
  /** Optional roles allowed to view this route. If omitted, any authenticated user passes. */
  allowed?: AppRole[];
  /** Optional permission gate. MD always overrides. */
  requirePermission?: { module: string; action: PermissionAction };
}

export function ProtectedRoute({ children, allowed, requirePermission }: Props) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const needsRoleCheck = !!allowed?.length;
  const needsPermCheck = !!requirePermission;
  const profileQ = useAuthProfile();
  const profile = profileQ.data;
  const profileResolved = !user || !!profile || profileQ.isSuccess || profileQ.isError;
  const { can, isSuperAdmin, isLoading: permsLoading, roles, permissions } = useModulePermissions(
    requirePermission?.module ?? "__none__",
  );

  const rolesReady = !user || !profileResolved || !!profile || roles.length > 0;
  const stillLoading =
    loading ||
    (user && (needsRoleCheck || needsPermCheck) && !profileResolved) ||
    (user && (needsRoleCheck || needsPermCheck) && !rolesReady) ||
    (user && needsPermCheck && permsLoading);

  const roleAuthorized = !needsRoleCheck || (profile?.roles ?? []).some((r) => allowed!.includes(r)) || isSuperAdmin;
  const permissionAuthorized = !needsPermCheck || isSuperAdmin || can(requirePermission!.action);
  const accessState: AccessState = stillLoading
    ? "loading"
    : user && roleAuthorized && permissionAuthorized
      ? "authorized"
      : "unauthorized";

  if (typeof window !== "undefined") {
    console.log("[route-guard]", {
      path: location.pathname,
      user: user?.id ?? null,
      roles,
      permissions,
      loading: stillLoading,
      decision: accessState,
      requirePermission,
    });
  }

  if (stillLoading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  // First-login mandatory password reset for bulk-provisioned staff.
  if (
    profile?.employee?.must_change_password === true &&
    location.pathname !== "/change-password"
  ) {
    return <Navigate to="/change-password" replace />;
  }

  if (accessState === "unauthorized") {
    return <Navigate to="/unauthorized" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}
