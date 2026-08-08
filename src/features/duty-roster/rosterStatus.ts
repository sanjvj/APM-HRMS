import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useCurrentEmployee } from "@/features/auth/useCurrentEmployee";
import * as rosterApi from "@/api/roster";
import { monthKey } from "@/api/dutyRoster";

/** How urgent a roster reminder is right now. */
export type RosterUrgency = "none" | "info" | "warning" | "blocking";

export interface RosterTask {
  /** Does this user have outstanding work of this kind? */
  pending: boolean;
  count: number;
  deadline: Date | null;
  hoursLeft: number | null;
  urgency: RosterUrgency;
}

export interface RosterStatus {
  loading: boolean;
  /** True while the pending check is being re-fetched (e.g. right after a submit). */
  refreshing: boolean;
  pending: rosterApi.RosterPending | null;
  /** The signed-in user's own monthly leave task. */
  leaveTask: RosterTask;
  /** Shift timings this user still has to allot to their reports. */
  shiftTask: RosterTask;
  /** Reports' leave plans waiting for this user's approve/reject decision. */
  approvalTask: RosterTask;
  /** Status of the user's own leave submission for the month. */
  leaveStatus: rosterApi.RosterPending["leave_status"];
  month: string;
}

const MODAL_HOURS = 12;
const EMPTY_TASK: RosterTask = { pending: false, count: 0, deadline: null, hoursLeft: null, urgency: "none" };

function buildTask(pending: boolean, count: number, deadlineISO: string | null): RosterTask {
  if (!pending) return EMPTY_TASK;
  const deadline = deadlineISO ? new Date(deadlineISO) : null;
  const hoursLeft = deadline ? (deadline.getTime() - Date.now()) / 3600_000 : null;
  let urgency: RosterUrgency = "info";
  if (hoursLeft !== null) {
    if (hoursLeft <= MODAL_HOURS) urgency = "blocking";
    else if (hoursLeft <= 24) urgency = "warning";
  }
  return { pending: true, count, deadline, hoursLeft, urgency };
}

export function useRosterPending(month: string = monthKey()) {
  const { data: employee } = useCurrentEmployee();
  const employeeId = employee?.id;
  return useQuery({
    queryKey: ["roster-pending", employeeId, month],
    queryFn: () => rosterApi.getRosterPending(employeeId!, month),
    enabled: !!employeeId && !!month,
    // Must reflect roster work the moment it is done (invalidated by the
    // leave-submit, review and shift-assign mutations), so no stale window here.
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
  });
}

export function useRosterStatus(month: string = monthKey()): RosterStatus {
  const q = useRosterPending(month);
  const pending = q.data ?? null;
  const refreshing = q.isFetching;

  return useMemo(() => {
    const base = {
      loading: q.isLoading,
      refreshing,
      pending,
      month,
      leaveStatus: pending?.leave_status ?? null,
    };
    if (!pending) {
      return { ...base, leaveTask: EMPTY_TASK, shiftTask: EMPTY_TASK, approvalTask: EMPTY_TASK };
    }

    // Own leaves: outstanding while nothing is submitted, or the plan was rejected.
    const ownLeavePending = pending.needs_leaves && !pending.leaves_submitted;
    const leaveTask = buildTask(ownLeavePending, 1, pending.individual_deadline);

    // Shift timings for direct reports — a completely separate obligation.
    const shiftTask = buildTask(pending.missing_reports > 0, pending.missing_reports, pending.assign_deadline);

    // Approvals never block; they are a nudge only.
    const approvals = pending.pending_leave_approvals ?? 0;
    const approvalTask: RosterTask = approvals > 0
      ? { pending: true, count: approvals, deadline: null, hoursLeft: null, urgency: "info" }
      : EMPTY_TASK;

    return { ...base, leaveTask, shiftTask, approvalTask };
  }, [pending, q.isLoading, refreshing, month]);
}

export function useMyRosterPoints() {
  const { data: employee } = useCurrentEmployee();
  const employeeId = employee?.id;
  const q = useQuery({
    queryKey: ["points-ledger", employeeId],
    queryFn: () => rosterApi.listMyPoints(employeeId!),
    enabled: !!employeeId,
    staleTime: 60_000,
  });
  const total = (q.data ?? []).reduce((sum, r) => sum + r.delta, 0);
  return { ...q, total };
}

export function usePointsTotals(year?: number, month?: number) {
  return useQuery({
    queryKey: ["points-ledger", "totals", year ?? "all", month ?? "all"],
    queryFn: () => rosterApi.listPointsTotals(year, month),
    staleTime: 60_000,
  });
}
