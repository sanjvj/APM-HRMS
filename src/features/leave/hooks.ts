import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { leaveApi, systemConfigApi } from "@/api";
import type { EnumOption } from "@/api/systemConfig";
import type {
  LeaveApplyPayload,
  LeaveListFilters,
} from "@/api/leave";

const KEYS = {
  list: (f: LeaveListFilters) => ["leaves", "list", f] as const,
  config: ["leaves", "config"] as const,
  eligibility: (id: string) => ["leaves", "eligibility", id] as const,
  balance: (id: string, y: number) => ["leaves", "balance", id, y] as const,
  leaveTypes: ["enum_options", "leave_type"] as const,
  policy: ["leaves", "policy_for_me"] as const,
  festivals: (r: string) => ["leaves", "festivals", r] as const,
  holidays: ["leaves", "holidays"] as const,
  permissions: (id: string) => ["leaves", "permissions", id] as const,
};

export function useLeaveConfig() {
  return useQuery({
    queryKey: KEYS.config,
    queryFn: leaveApi.getLeaveConfig,
    staleTime: 5 * 60_000,
  });
}

export function useLeaveEligibility(employeeId: string | undefined) {
  return useQuery({
    queryKey: KEYS.eligibility(employeeId ?? "none"),
    queryFn: () => leaveApi.getEligibility(employeeId!),
    enabled: !!employeeId,
    staleTime: 60_000,
  });
}

export function useLeaveBalances(employeeId: string | undefined, year?: number) {
  const y = year ?? new Date().getFullYear();
  return useQuery({
    queryKey: KEYS.balance(employeeId ?? "none", y),
    queryFn: () => leaveApi.listLeaveBalances(employeeId!, y),
    enabled: !!employeeId,
  });
}

export function useLeaveRequests(filters: LeaveListFilters = {}) {
  return useQuery({
    queryKey: KEYS.list(filters),
    queryFn: () => leaveApi.listLeaveRequests(filters),
  });
}

export function useLeaveRequestsFull(filters: LeaveListFilters = {}) {
  return useQuery({
    queryKey: ["leaves", "list_full", filters] as const,
    queryFn: () => leaveApi.listLeaveRequestsFull(filters),
  });
}

export function useLeaveTypes() {
  return useQuery<EnumOption[]>({
    queryKey: KEYS.leaveTypes,
    queryFn: () => systemConfigApi.getEnumOptions("leave_type"),
    staleTime: 5 * 60_000,
  });
}

export function useApplyLeave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: LeaveApplyPayload) => leaveApi.applyLeave(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["leaves"] });
    },
  });
}

export function useDecideLeave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision, comment, override }: { id: string; decision: "APPROVED" | "REJECTED"; comment?: string; override?: boolean }) =>
      leaveApi.decideLeave(id, decision, comment, override),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["leaves"] });
      qc.invalidateQueries({ queryKey: ["attendance"] });
    },
  });
}

export function useAppealLeave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => leaveApi.appealLeave(id, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["leaves"] });
    },
  });
}


export function useCancelLeave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => leaveApi.cancelLeave(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["leaves"] }),
  });
}

const NR_KEYS = {
  cycles: (id: string) => ["nr_cycles", id || "scope"] as const,
  bonuses: (id: string) => ["nr_bonuses", id || "scope"] as const,
};

export function useNrCycles(employeeId?: string) {
  return useQuery({
    queryKey: NR_KEYS.cycles(employeeId ?? ""),
    queryFn: () => leaveApi.listNrCycles(employeeId),
  });
}

export function useNrBonuses(employeeId?: string) {
  return useQuery({
    queryKey: NR_KEYS.bonuses(employeeId ?? ""),
    queryFn: () => leaveApi.listNrBonuses(employeeId),
  });
}

export function useRecomputeNrEligibility() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (employeeId: string) => leaveApi.recomputeNrEligibility(employeeId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["nr_cycles"] }),
  });
}

export function useNrCycleAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input:
      | { kind: "start"; cycleId: string; startDate: string }
      | { kind: "return"; cycleId: string; returnDate: string }
      | { kind: "abscond"; cycleId: string }
      | { kind: "pay_bonus"; id: string }
    ) => {
      if (input.kind === "start") return leaveApi.nrStartLeave(input.cycleId, input.startDate);
      if (input.kind === "return") return leaveApi.nrRecordReturn(input.cycleId, input.returnDate);
      if (input.kind === "abscond") return leaveApi.nrMarkAbscond(input.cycleId);
      return leaveApi.nrPayBonus(input.id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["nr_cycles"] });
      qc.invalidateQueries({ queryKey: ["nr_bonuses"] });
      qc.invalidateQueries({ queryKey: ["leaves"] });
      qc.invalidateQueries({ queryKey: ["attendance"] });
    },
  });
}

// ---------------- Policy v2 hooks ----------------
export function usePolicyForMe() {
  return useQuery({
    queryKey: KEYS.policy,
    queryFn: leaveApi.getPolicyForMe,
    staleTime: 60_000,
  });
}

export function useFestivals(religion?: string | null) {
  return useQuery({
    queryKey: KEYS.festivals(religion ?? ""),
    queryFn: () => leaveApi.listFestivals(religion ?? undefined),
    enabled: !!religion,
  });
}

export function useHolidays() {
  return useQuery({
    queryKey: KEYS.holidays,
    queryFn: leaveApi.listHolidays,
    staleTime: 5 * 60_000,
  });
}

export function useUpsertHoliday() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: leaveApi.upsertHoliday,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["leaves", "holidays"] }),
  });
}
export function useDeleteHoliday() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: leaveApi.deleteHoliday,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["leaves", "holidays"] }),
  });
}
export function useUpsertFestival() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: leaveApi.upsertFestival,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["leaves", "festivals"] }),
  });
}
export function useDeleteFestival() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: leaveApi.deleteFestival,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["leaves", "festivals"] }),
  });
}

export function useApplyPermission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: leaveApi.applyPermission,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["leaves", "permissions"] });
      qc.invalidateQueries({ queryKey: ["leaves", "list"] });
    },
  });
}

export function usePermissions(employeeId?: string) {
  return useQuery({
    queryKey: KEYS.permissions(employeeId ?? ""),
    queryFn: () => leaveApi.listPermissions(employeeId),
  });
}

export function useApplyLeaveExt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: LeaveApplyPayload & { festival_name?: string }) => leaveApi.applyLeaveExt(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["leaves"] });
      qc.invalidateQueries({ queryKey: ["attendance"] });
    },
  });
}
