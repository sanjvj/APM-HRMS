import { useAuthProfile } from "./useAuthProfile";

/**
 * Chairman is a view-only persona. The role is not yet in the DB enum;
 * we detect it from either the roles array or the linked employee's
 * intended_role / designation so it can be turned on without a migration.
 */
export function useIsChairman(): boolean {
  const { data } = useAuthProfile();
  const roles = (data?.roles ?? []) as string[];
  if (roles.includes("CHAIRMAN")) return true;
  const emp = data?.employee as { intended_role?: string | null; designation?: string | null } | null;
  if (!emp) return false;
  if ((emp.intended_role ?? "").toUpperCase() === "CHAIRMAN") return true;
  if ((emp.designation ?? "").toUpperCase().includes("CHAIRMAN")) return true;
  return false;
}
