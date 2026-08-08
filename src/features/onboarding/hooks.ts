import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { onboardingApi } from "@/api";

const KEYS = {
  config: ["onboarding", "config"] as const,
  status: (id: string) => ["onboarding", "status", id || "self"] as const,
  docs: (id: string) => ["onboarding", "docs", id || "self"] as const,
  videos: (id: string) => ["onboarding", "videos", id || "self"] as const,
  essentials: (id: string) => ["onboarding", "essentials", id || "self"] as const,
  adminList: ["onboarding", "admin_list"] as const,
};

const invalidate = (qc: ReturnType<typeof useQueryClient>) =>
  qc.invalidateQueries({ queryKey: ["onboarding"] });

export const useOnboardingConfig = () =>
  useQuery({ queryKey: KEYS.config, queryFn: onboardingApi.getConfig, staleTime: 5 * 60_000 });
export const useOnboardingStatus = (employeeId?: string) =>
  useQuery({ queryKey: KEYS.status(employeeId ?? ""), queryFn: () => onboardingApi.getStatus(employeeId) });
export const useOnboardingDocuments = (employeeId?: string, options?: { enabled?: boolean }) =>
  useQuery({
    queryKey: KEYS.docs(employeeId ?? ""),
    queryFn: () => onboardingApi.listDocuments(employeeId),
    enabled: options?.enabled ?? !!employeeId,
  });
export const useOnboardingVideos = (employeeId?: string) =>
  useQuery({ queryKey: KEYS.videos(employeeId ?? ""), queryFn: () => onboardingApi.listVideos(employeeId) });
export const useOnboardingEssentials = (employeeId?: string, options?: { enabled?: boolean }) =>
  useQuery({
    queryKey: KEYS.essentials(employeeId ?? ""),
    queryFn: () => onboardingApi.listEssentials(employeeId),
    enabled: options?.enabled ?? !!employeeId,
  });
export const useOnboardingAdminList = () =>
  useQuery({ queryKey: KEYS.adminList, queryFn: onboardingApi.adminList });

export function useUploadDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { file: File; doc_key: string; employee_id?: string }) =>
      onboardingApi.uploadDocViaFunction(input),
    onSuccess: () => invalidate(qc),
  });
}

export function useReviewDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { id: string; decision: "APPROVED" | "REJECTED"; comment?: string }) =>
      onboardingApi.reviewDocument(i.id, i.decision, i.comment),
    onSuccess: () => invalidate(qc),
  });
}

export function useSubmitQuiz() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: onboardingApi.submitQuiz,
    onSuccess: () => invalidate(qc),
  });
}

export function useIssueEssential() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: onboardingApi.issueEssential, onSuccess: () => invalidate(qc) });
}

export function useApproveOnboarding() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: onboardingApi.approve, onSuccess: () => invalidate(qc) });
}
export function useRejectOnboarding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { employeeId: string; reason: string }) => onboardingApi.reject(i.employeeId, i.reason),
    onSuccess: () => invalidate(qc),
  });
}
export function useRevokeOnboarding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (employeeId: string) => onboardingApi.revoke(employeeId),
    onSuccess: () => invalidate(qc),
  });
}
export function useSubmitForApproval() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (employeeId?: string) => onboardingApi.submitForApproval(employeeId),
    onSuccess: () => invalidate(qc),
  });
}

export function useWaiveVideos() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { employeeId: string; reason: string }) => onboardingApi.waiveVideos(i.employeeId, i.reason),
    onSuccess: () => invalidate(qc),
  });
}
export function useRestoreVideos() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (employeeId: string) => onboardingApi.restoreVideos(employeeId),
    onSuccess: () => invalidate(qc),
  });
}

export function useTrainingApprove() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (employeeId: string) => onboardingApi.trainingApprove(employeeId),
    onSuccess: () => invalidate(qc),
  });
}
export function useTrainingReject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { employeeId: string; reason: string }) => onboardingApi.trainingReject(i.employeeId, i.reason),
    onSuccess: () => invalidate(qc),
  });
}
export function useTrainingUndoRejection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (employeeId: string) => onboardingApi.trainingUndoRejection(employeeId),
    onSuccess: () => invalidate(qc),
  });
}
export function useTrainingUndoApproval() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (employeeId: string) => onboardingApi.trainingUndoApproval(employeeId),
    onSuccess: () => invalidate(qc),
  });
}
export function useTrainingForceDelete() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (employeeId: string) => onboardingApi.trainingForceDelete(employeeId),
    onSuccess: () => invalidate(qc),
  });
}



export const useAdminOnboardingConfig = () =>
  useQuery({ queryKey: ["onboarding", "admin_config"], queryFn: onboardingApi.getAdminConfig });
export const useAdminVideosList = () =>
  useQuery({ queryKey: ["onboarding", "admin_videos"], queryFn: onboardingApi.listAdminVideos });

export function useSaveAdminConfig() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: onboardingApi.saveAdminConfig, onSuccess: () => invalidate(qc) });
}
export function useSaveVideo() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: onboardingApi.saveVideo, onSuccess: () => invalidate(qc) });
}
export function useDeleteVideo() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: onboardingApi.deleteVideo, onSuccess: () => invalidate(qc) });
}
