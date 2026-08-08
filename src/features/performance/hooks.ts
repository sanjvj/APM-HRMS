import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { performanceApi } from "@/api/performance";

export function useKras() {
  return useQuery({ queryKey: ["perf", "kras"], queryFn: () => performanceApi.listKras() });
}
export function useSkills() {
  return useQuery({ queryKey: ["perf", "skills"], queryFn: () => performanceApi.listSkills() });
}
export function useCycles() {
  return useQuery({ queryKey: ["perf", "cycles"], queryFn: () => performanceApi.listCycles() });
}
export function useReviews(cycle_id: string | undefined, scope: "mine" | "team" | "all" = "mine") {
  return useQuery({
    queryKey: ["perf", "reviews", cycle_id, scope],
    queryFn: () => performanceApi.listReviews({ cycle_id, scope }),
    enabled: !!cycle_id,
  });
}
export function useReviewDetail(id: string | undefined) {
  return useQuery({
    queryKey: ["perf", "review", id],
    queryFn: () => performanceApi.reviewDetail(id!),
    enabled: !!id,
  });
}
export function useConfig() {
  return useQuery({ queryKey: ["perf", "config"], queryFn: () => performanceApi.listConfig() });
}

export function useInvalidatePerf() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["perf"] });
}

export function useReviewActions() {
  const invalidate = useInvalidatePerf();
  const save = useMutation({
    mutationFn: (payload: Record<string, unknown>) => performanceApi.saveScores(payload),
    onSuccess: invalidate,
  });
  const submit = useMutation({
    mutationFn: ({ id, remarks }: { id: string; remarks?: string }) => performanceApi.submitReview(id, remarks),
    onSuccess: invalidate,
  });
  const approve = useMutation({
    mutationFn: ({ id, remarks }: { id: string; remarks?: string }) => performanceApi.approveReview(id, remarks),
    onSuccess: invalidate,
  });
  const reject = useMutation({
    mutationFn: ({ id, remarks }: { id: string; remarks?: string }) => performanceApi.rejectReview(id, remarks),
    onSuccess: invalidate,
  });
  return { save, submit, approve, reject };
}
