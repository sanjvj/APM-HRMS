import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { leaderboardApi } from "@/api";

const KEYS = {
  config: ["leaderboard", "config"] as const,
  board: (year: number, month?: number) => ["leaderboard", "board", year, month ?? "all"] as const,
  events: (id: string, year: number, month?: number) =>
    ["leaderboard", "events", id, year, month ?? "all"] as const,
  disc: (id?: string) => ["leaderboard", "disc", id ?? "all"] as const,
  appr: (status?: string) => ["leaderboard", "appr", status ?? "all"] as const,
  publicAppr: ["leaderboard", "appr", "public"] as const,
  permittedLevels: ["leaderboard", "permittedLevels"] as const,
};

const inv = (qc: ReturnType<typeof useQueryClient>) => qc.invalidateQueries({ queryKey: ["leaderboard"] });

export const useLeaderboardConfig = () =>
  useQuery({ queryKey: KEYS.config, queryFn: leaderboardApi.getConfig, staleTime: 5 * 60_000 });

export const useLeaderboard = (year: number, month?: number) =>
  useQuery({ queryKey: KEYS.board(year, month), queryFn: () => leaderboardApi.getLeaderboard(year, month) });

export const useScoreEvents = (employeeId: string | undefined, year: number, month?: number) =>
  useQuery({
    queryKey: KEYS.events(employeeId ?? "self", year, month),
    queryFn: () => leaderboardApi.getEvents(employeeId, year, month),
    enabled: !!employeeId,
  });

export const useDisciplinaryLogs = (employeeId?: string) =>
  useQuery({ queryKey: KEYS.disc(employeeId), queryFn: () => leaderboardApi.listDisciplinary(employeeId) });

export const useAppreciations = (status?: string) =>
  useQuery({ queryKey: KEYS.appr(status), queryFn: () => leaderboardApi.listAppreciations(status) });

export const usePublicAppreciations = () =>
  useQuery({ queryKey: KEYS.publicAppr, queryFn: () => leaderboardApi.listPublicAppreciations() });

export const usePermittedDisciplinaryLevels = () =>
  useQuery({
    queryKey: KEYS.permittedLevels,
    queryFn: () => leaderboardApi.getPermittedLevels(),
    staleTime: 5 * 60_000,
  });

export function useCreateDisciplinary() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: leaderboardApi.createDisciplinary, onSuccess: () => inv(qc) });
}
export function useMarkDisciplinaryPaid() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { id: string; paid: boolean; notes?: string }) =>
      leaderboardApi.markDisciplinaryPaid(i.id, i.paid, i.notes),
    onSuccess: () => {
      inv(qc);
      qc.invalidateQueries({ queryKey: ["payroll", "welfare"] });
    },
  });
}
export function useNominateAppreciation() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: leaderboardApi.nominateAppreciation, onSuccess: () => inv(qc) });
}
export function useApproveAppreciation() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => leaderboardApi.approveAppreciation(id), onSuccess: () => inv(qc) });
}
export function useRejectAppreciation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { id: string; reason: string }) => leaderboardApi.rejectAppreciation(i.id, i.reason),
    onSuccess: () => inv(qc),
  });
}
export function useRecomputeScores() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { year: number; month: number; employee_id?: string }) =>
      leaderboardApi.recompute(i.year, i.month, i.employee_id),
    onSuccess: () => inv(qc),
  });
}

