import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { joiningBondApi, type JoiningBond } from "@/api/joiningBond";

export const BOND_KEY = (id?: string) => ["joining-bond", id ?? "self"] as const;
export const BOND_LIST_KEY = ["joining-bond", "list"] as const;
export const BOND_STATS_KEY = ["joining-bond", "stats"] as const;

export const useBond = (employeeId?: string) =>
  useQuery({ queryKey: BOND_KEY(employeeId), queryFn: () => joiningBondApi.get(employeeId) });

export const useBondList = (filters: Record<string, any> = {}) =>
  useQuery({ queryKey: [...BOND_LIST_KEY, filters], queryFn: () => joiningBondApi.list(filters) });

export const useBondStats = () =>
  useQuery({ queryKey: BOND_STATS_KEY, queryFn: () => joiningBondApi.dashboard() });

export function useBondMutations(employeeId?: string) {
  const qc = useQueryClient();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: BOND_KEY(employeeId) });
    qc.invalidateQueries({ queryKey: BOND_LIST_KEY });
    qc.invalidateQueries({ queryKey: BOND_STATS_KEY });
  };
  return {
    create: useMutation({ mutationFn: joiningBondApi.create, onSuccess: invalidate }),
    generate: useMutation({ mutationFn: joiningBondApi.generateAgreement, onSuccess: invalidate }),
    markPrinted: useMutation({ mutationFn: joiningBondApi.markPrinted, onSuccess: invalidate }),
    uploadSigned: useMutation({ mutationFn: joiningBondApi.uploadSigned, onSuccess: invalidate }),
    verify: useMutation({ mutationFn: joiningBondApi.verify, onSuccess: invalidate }),
    release: useMutation({
      mutationFn: (v: { bond_id: string; reason: string }) => joiningBondApi.release(v.bond_id, v.reason),
      onSuccess: invalidate,
    }),
    forfeit: useMutation({
      mutationFn: (v: { bond_id: string; reason: string }) => joiningBondApi.forfeit(v.bond_id, v.reason),
      onSuccess: invalidate,
    }),
    refund: useMutation({
      mutationFn: (v: { bond_id: string; amount_paise?: number }) => joiningBondApi.refundPaid(v.bond_id, v.amount_paise),
      onSuccess: invalidate,
    }),
    amend: useMutation({
      mutationFn: (v: { bond_id: string; monthly_salary_paise: number; reason: string }) =>
        joiningBondApi.amend(v.bond_id, v.monthly_salary_paise, v.reason),
      onSuccess: invalidate,
    }),
  };
}

export function bondStatusTint(b?: Pick<JoiningBond, "status"> | null) {
  switch (b?.status) {
    case "RELEASED":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "FORFEITED":
      return "bg-rose-100 text-rose-800 border-rose-200";
    case "ACTIVE":
      return "bg-amber-100 text-amber-900 border-amber-200";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}
