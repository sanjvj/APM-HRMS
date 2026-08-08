import { useQuery } from "@tanstack/react-query";
import { employeesApi } from "@/api";
import { useAuthProfileStore } from "@/store/authStore";
import { useAuth } from "./useAuth";

/**
 * Fetches the employee record linked to the current auth user.
 * Returns null if the auth user has no employee mapping yet (HR not linked).
 */
export function useCurrentEmployee() {
  const { user } = useAuth();
  const cachedUserId = useAuthProfileStore((state) => state.userId);
  const cachedEmployee = useAuthProfileStore((state) => state.employee);
  const employeeLoaded = useAuthProfileStore((state) => state.employeeLoaded);
  const setEmployee = useAuthProfileStore((state) => state.setEmployee);
  return useQuery({
    queryKey: ["currentEmployee", user?.id],
    queryFn: async () => {
      const employee = await employeesApi.getMyEmployee(user?.id);
      if (user?.id) setEmployee(user.id, employee);
      return employee;
    },
    initialData:
      user?.id && cachedUserId === user.id && employeeLoaded && cachedEmployee
        ? cachedEmployee
        : undefined,
    enabled: !!user,
    staleTime: cachedEmployee ? 5 * 60_000 : 0,
  });
}
