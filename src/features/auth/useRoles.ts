import { useQuery } from "@tanstack/react-query";
import { rolesApi } from "@/api";
import type { AppRole } from "@/types/domain";
import { useAuthProfileStore } from "@/store/authStore";
import { useAuth } from "./useAuth";
import { useAuthProfile } from "./useAuthProfile";

interface UseRolesOptions {
  enabled?: boolean;
}

export function useRoles(options: UseRolesOptions = {}) {
  const { user } = useAuth();
  const enabled = options.enabled ?? true;
  const cachedUserId = useAuthProfileStore((state) => state.userId);
  const cachedRoles = useAuthProfileStore((state) => state.roles);
  const rolesLoaded = useAuthProfileStore((state) => state.rolesLoaded);
  const setRoles = useAuthProfileStore((state) => state.setRoles);
  return useQuery({
    queryKey: ["roles", user?.id],
    queryFn: async () => {
      const roles = await rolesApi.getMyRoles(user?.id);
      if (user?.id) setRoles(user.id, roles);
      return roles;
    },
    initialData:
      user?.id && cachedUserId === user.id && rolesLoaded && cachedRoles.length > 0
        ? cachedRoles
        : undefined,
    // Treat cached roles as immediately stale so role changes propagate.
    initialDataUpdatedAt: 0,
    enabled: !!user && enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchOnMount: true,
  });
}

export function useHasRole(role: AppRole | AppRole[]): boolean {
  const { data } = useAuthProfile();
  const roles = data?.roles ?? [];
  const wanted = Array.isArray(role) ? role : [role];
  return roles.some((r) => wanted.includes(r));
}
