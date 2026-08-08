import type { AppRole } from "@/types/domain";

/**
 * Reporting hierarchy for APM.
 *
 * An employee's reporting manager must be exactly one level above them:
 *   IC -> SUPERVISOR -> MANAGER -> LEADER -> MD
 *   HR -> MD
 *   MD -> (nobody)
 *
 * If nobody exists at the required level we walk further up the chain so HR
 * can still onboard people before the middle of the org is filled in.
 */
export const MANAGER_CHAIN: Record<AppRole, AppRole[]> = {
  IC: ["SUPERVISOR", "MANAGER", "LEADER", "MD"],
  SUPERVISOR: ["MANAGER", "LEADER", "MD"],
  MANAGER: ["LEADER", "MD"],
  LEADER: ["MD"],
  HR: ["MD"],
  MD: [],
};

export const ROLE_LABELS: Record<AppRole, string> = {
  MD: "MD",
  LEADER: "Leader",
  MANAGER: "Manager",
  SUPERVISOR: "Supervisor",
  IC: "IC",
  HR: "HR",
};

export function roleLabel(role?: AppRole | string | null): string {
  if (!role) return "—";
  return ROLE_LABELS[role as AppRole] ?? String(role);
}

/** The role a reporting manager should hold for the given employee role. */
export function managerRoleFor(role?: AppRole | string | null): AppRole | null {
  if (!role) return null;
  return MANAGER_CHAIN[role as AppRole]?.[0] ?? null;
}

interface ManagerCandidate {
  id: string;
  intended_role?: AppRole | string | null;
}

/**
 * Filters `candidates` down to employees eligible to be the reporting manager
 * of someone with `role`. Strictly the one-level-up role; if none exist we fall
 * back to the next level up, and so on.
 */
export function eligibleManagers<T extends ManagerCandidate>(
  role: AppRole | string | null | undefined,
  candidates: T[],
  options: { excludeId?: string } = {},
): T[] {
  if (!role) return [];
  const chain = MANAGER_CHAIN[role as AppRole];
  if (!chain || chain.length === 0) return [];
  const pool = options.excludeId
    ? candidates.filter((c) => c.id !== options.excludeId)
    : candidates;

  for (const level of chain) {
    const matches = pool.filter((c) => c.intended_role === level);
    if (matches.length > 0) return matches;
  }
  return [];
}

/** True when `managerRole` is an allowed manager role for `role`. */
export function isValidManagerRole(
  role: AppRole | string | null | undefined,
  managerRole: AppRole | string | null | undefined,
): boolean {
  if (!role || !managerRole) return false;
  return (MANAGER_CHAIN[role as AppRole] ?? []).includes(managerRole as AppRole);
}
