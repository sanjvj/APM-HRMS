/**
 * Frontend permission HINTS only. The source of truth is RLS in Postgres.
 * Never gate sensitive actions on these alone — the server will reject
 * unauthorized requests regardless.
 *
 * 6-tier hierarchy (lower tier = higher authority in the review chain):
 *   1 MD → 2 LEADER → 3 MANAGER → 4 SUPERVISOR → 5 IC
 *   HR sits outside the chain: read-all, records admin, notified on approvals.
 */
import type { AppRole } from "@/types/domain";

/** Numeric weight used ONLY for UI hints (bigger = more authority). */
export const ROLE_HIERARCHY: Record<AppRole, number> = {
  IC: 10,
  SUPERVISOR: 20,
  MANAGER: 30,
  LEADER: 40,
  MD: 50,
  HR: 35, // cross-cutting; roughly manager-level for UI sorting
};

/** Reviewer tier of a role in the strict performance chain (1 = highest). */
export const REVIEW_TIER: Record<AppRole, number> = {
  MD: 1,
  LEADER: 2,
  MANAGER: 3,
  SUPERVISOR: 4,
  IC: 5,
  HR: 99, // never a reviewer in the chain
};

export const ROLE_LABEL: Record<AppRole, string> = {
  MD: "Managing Director",
  LEADER: "Leader",
  MANAGER: "Manager",
  SUPERVISOR: "Supervisor",
  IC: "Individual Contributor",
  HR: "HR",
};

export function isMD(roles: AppRole[]): boolean {
  return roles.includes("MD");
}

export function isLeader(roles: AppRole[]): boolean {
  return roles.includes("LEADER");
}

export function isManager(roles: AppRole[]): boolean {
  return roles.includes("MANAGER");
}

export function isSupervisor(roles: AppRole[]): boolean {
  return roles.includes("SUPERVISOR");
}

export function isHR(roles: AppRole[]): boolean {
  return roles.includes("HR");
}

/** MD has override authority everywhere. */
export function isAdmin(roles: AppRole[]): boolean {
  return isMD(roles);
}

/**
 * Anyone with cross-cutting read access. MD + HR always; Leaders/Managers/
 * Supervisors can view their own downstream org via RLS.
 */
export function canViewAll(roles: AppRole[]): boolean {
  return isMD(roles) || isHR(roles);
}

/** Any role that can approve at least one tier in the review chain. */
export function isReviewer(roles: AppRole[]): boolean {
  return roles.some((r) => r === "MD" || r === "LEADER" || r === "MANAGER" || r === "SUPERVISOR");
}

/**
 * Strict adjacency check for the performance review chain.
 * A reviewer can only review the tier directly below them.
 * MD retains override authority (returns true regardless of gap).
 * HR is never a valid reviewer here.
 */
export function canReview(reviewerRoles: AppRole[], revieweeRoles: AppRole[]): boolean {
  if (isMD(reviewerRoles)) return true;
  const bestReviewer = Math.min(
    ...reviewerRoles.filter((r) => r !== "HR").map((r) => REVIEW_TIER[r] ?? 99),
  );
  const bestReviewee = Math.min(
    ...revieweeRoles.filter((r) => r !== "HR").map((r) => REVIEW_TIER[r] ?? 5),
  );
  if (!Number.isFinite(bestReviewer) || bestReviewer >= 5) return false;
  return bestReviewer + 1 === bestReviewee;
}
