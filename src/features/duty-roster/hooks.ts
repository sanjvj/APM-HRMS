import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCurrentEmployee } from "@/features/auth/useCurrentEmployee";
import { useAuthProfile } from "@/features/auth/useAuthProfile";
import type { AppRole } from "@/types/domain";
import * as dutyRoster from "@/api/dutyRoster";

const VIEWER_ROLES: AppRole[] = ["MD", "HR", "MANAGER"];

/**
 * Who fills the monthly leave picker is driven by the employee's off
 * preference (set by HR/MD), not by their role. A blank preference means
 * HR hasn't recorded it yet — the picker stays hidden until they do.
 */
export function useRosterEligibility() {
  const profileQ = useAuthProfile();
  const roles = (profileQ.data?.roles ?? []) as AppRole[];
  const fallback = (profileQ.data?.employee?.intended_role ?? null) as AppRole | null;
  const effective = roles.length > 0 ? roles : fallback ? [fallback] : [];
  const pref = (profileQ.data?.employee?.off_preference ?? null) as
    | "WEEKLY_OFF"
    | "MONTHLY_LEAVE"
    | null;
  return {
    eligible: pref === "MONTHLY_LEAVE",
    unset: !pref,
    preference: pref,
    loading: profileQ.isLoading,
    roles: effective,
  };
}

export function useIsRosterViewer() {
  const profileQ = useAuthProfile();
  const roles = (profileQ.data?.roles ?? []) as AppRole[];
  const fallback = (profileQ.data?.employee?.intended_role ?? null) as AppRole | null;
  const effective = roles.length > 0 ? roles : fallback ? [fallback] : [];
  return { isViewer: effective.some((r) => VIEWER_ROLES.includes(r)), loading: profileQ.isLoading };
}


export function useTeamRosters(month: string) {
  const { isViewer } = useIsRosterViewer();
  return useQuery({
    queryKey: ["duty-roster", "team", month],
    queryFn: () => dutyRoster.listTeamRosters(month),
    enabled: isViewer && !!month,
    staleTime: 60_000,
  });
}

export function useMyRoster(month: string) {
  const { data: employee } = useCurrentEmployee();
  const employeeId = employee?.id;
  return useQuery({
    queryKey: ["duty-roster", "mine", employeeId, month],
    queryFn: () => dutyRoster.getMyRoster(employeeId!, month),
    enabled: !!employeeId && !!month,
    staleTime: 60_000,
  });
}

export function useSubmitRoster() {
  const qc = useQueryClient();
  const { data: employee } = useCurrentEmployee();
  return useMutation({
    mutationFn: (input: { month: string; leaveDates: string[]; existingId?: string | null }) => {
      if (!employee?.id) throw new Error("Your employee record is not linked yet.");
      return dutyRoster.submitRoster({
        employeeId: employee.id,
        month: input.month,
        leaveDates: input.leaveDates,
        existingId: input.existingId ?? null,
      });
    },
    onSuccess: (row) => {
      qc.invalidateQueries({ queryKey: ["duty-roster"] });
      qc.invalidateQueries({ queryKey: ["duty-roster", "mine", employee?.id, row.month] });
      qc.invalidateQueries({ queryKey: ["roster-pending"] });
    },
  });
}

/** Leave plans submitted by the signed-in user's direct reports. */
export function useReportRosters(month: string) {
  const { data: employee } = useCurrentEmployee();
  const employeeId = employee?.id;
  return useQuery({
    queryKey: ["duty-roster", "reports", employeeId, month],
    queryFn: () => dutyRoster.listReportRosters(employeeId!, month),
    enabled: !!employeeId && !!month,
    staleTime: 30_000,
  });
}

export function useReviewRoster() {
  const qc = useQueryClient();
  const { data: employee } = useCurrentEmployee();
  return useMutation({
    mutationFn: (input: {
      rosterId: string;
      decision: "APPROVED" | "REJECTED";
      note?: string | null;
    }) => {
      if (!employee?.id) throw new Error("Your employee record is not linked yet.");
      return dutyRoster.reviewRoster({ ...input, reviewerId: employee.id });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["duty-roster"] });
      qc.invalidateQueries({ queryKey: ["roster-pending"] });
    },
  });
}

/** Bulk approve / reject several leave plans at once. */
export function useReviewRosters() {
  const qc = useQueryClient();
  const { data: employee } = useCurrentEmployee();
  return useMutation({
    mutationFn: (input: {
      rosterIds: string[];
      decision: "APPROVED" | "REJECTED";
      note?: string | null;
    }) => {
      if (!employee?.id) throw new Error("Your employee record is not linked yet.");
      return dutyRoster.reviewRosters({ ...input, reviewerId: employee.id });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["duty-roster"] });
      qc.invalidateQueries({ queryKey: ["roster-pending"] });
    },
  });
}

export { monthKey } from "@/api/dutyRoster";
