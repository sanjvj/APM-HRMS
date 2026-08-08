import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCurrentEmployee } from "@/features/auth/useCurrentEmployee";
import * as api from "@/api/shiftAssignments";

export function useDirectReports() {
  const { data: employee } = useCurrentEmployee();
  return useQuery({
    queryKey: ["direct-reports", employee?.id],
    queryFn: () => api.listMyDirectReports(employee!.id),
    enabled: !!employee?.id,
    staleTime: 60_000,
  });
}

export function useTeamAssignments(input: { employeeIds: string[]; periodStart: string; periodEnd: string }) {
  return useQuery({
    queryKey: ["shift-assignments", input.periodStart, input.periodEnd, input.employeeIds.slice().sort().join(",")],
    queryFn: () => api.listAssignmentsForPeriod(input),
    enabled: input.employeeIds.length > 0,
    staleTime: 30_000,
  });
}

export function useUpsertShiftAssignment() {
  const qc = useQueryClient();
  const { data: employee } = useCurrentEmployee();
  return useMutation({
    mutationFn: (input: Omit<Parameters<typeof api.upsertShiftAssignment>[0], "assignedBy">) => {
      if (!employee?.id) throw new Error("Your employee record is not linked yet.");
      return api.upsertShiftAssignment({ ...input, assignedBy: employee.id });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["shift-assignments"] });
      // Reminders (sidebar badge, banner, blocking modal) must re-evaluate now.
      qc.invalidateQueries({ queryKey: ["roster-pending"] });
    },
  });
}

export { weekStart, weekEnd, monthStart, monthEnd } from "@/api/shiftAssignments";
