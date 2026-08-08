import { useHasRole } from "@/features/auth/useRoles";
import type { AppRole } from "@/types/domain";

export const PROJECT_MANAGE_ROLES: AppRole[] = ["MD", "HR", "LEADER", "MANAGER"];

/** MD, HR, Leader and Manager can create and inline-edit projects. */
export function useCanManageProjects(): boolean {
  return useHasRole(PROJECT_MANAGE_ROLES);
}
