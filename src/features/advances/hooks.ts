import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { advancesApi } from "@/api";
import type { AdvanceStatus, AdvanceListTab } from "@/api/advances";

export function useAdvances(filters: { tab?: AdvanceListTab; status?: AdvanceStatus; employee_id?: string } = {}) {
  return useQuery({
    queryKey: ["advances", "list", filters],
    queryFn: () => advancesApi.list(filters),
  });
}


export function useRequestAdvance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: advancesApi.request,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["advances"] }),
  });
}

export function useAttestAdvance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; approve: boolean; reason?: string }) =>
      advancesApi.attest(input.id, input.approve, input.reason),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["advances"] }),
  });
}

export function useApproveAdvance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => advancesApi.approve(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["advances"] }),
  });
}

export function useRejectAdvance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; reason?: string }) => advancesApi.reject(input.id, input.reason),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["advances"] }),
  });
}

export function useCancelAdvance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => advancesApi.cancel(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["advances"] }),
  });
}
