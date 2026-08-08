import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/api/client";
import { toAppError } from "@/lib/errors";
import { useAuthProfileStore } from "@/store/authStore";
import type { AppRole, Employee } from "@/types/domain";
import { useAuth } from "./useAuth";

interface AuthProfile {
  roles: AppRole[];
  employee: Employee | null;
}

export function useAuthProfile() {
  const { user } = useAuth();
  const cachedUserId = useAuthProfileStore((state) => state.userId);
  const cachedRoles = useAuthProfileStore((state) => state.roles);
  const cachedEmployee = useAuthProfileStore((state) => state.employee);
  const rolesLoaded = useAuthProfileStore((state) => state.rolesLoaded);
  const employeeLoaded = useAuthProfileStore((state) => state.employeeLoaded);
  const setRoles = useAuthProfileStore((state) => state.setRoles);
  const setEmployee = useAuthProfileStore((state) => state.setEmployee);

  return useQuery({
    queryKey: ["authProfile", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke<AuthProfile>("current-auth-profile", {
        method: "GET",
      });
      if (error) throw toAppError(error, "Couldn’t load your account profile. Please try again.");

      const profile = { roles: data?.roles ?? [], employee: data?.employee ?? null };
      if (user?.id) {
        setRoles(user.id, profile.roles);
        setEmployee(user.id, profile.employee);
      }
      return profile;
    },
    // Cached roles seed the first paint, but we always revalidate so a
    // promotion/demotion is reflected without needing to sign out.
    initialData:
      user?.id && cachedUserId === user.id && rolesLoaded && employeeLoaded && cachedRoles.length > 0
        ? { roles: cachedRoles, employee: cachedEmployee }
        : undefined,
    initialDataUpdatedAt: 0,
    enabled: !!user,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchOnMount: true,
  });
}
