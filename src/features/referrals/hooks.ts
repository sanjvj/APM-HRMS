import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { referralsApi, type ReferralStatus } from "@/api/referrals";
import { toast } from "@/hooks/use-toast";

export const referralQK = {
  list: (filters: any = {}) => ["referrals", "list", filters] as const,
  get: (id: string) => ["referrals", "get", id] as const,
  stats: (scope: string) => ["referrals", "stats", scope] as const,
  leaderboard: (period: string) => ["referrals", "leaderboard", period] as const,
  rewards: () => ["referrals", "rewards"] as const,
  config: () => ["referrals", "config"] as const,
};

export const useReferralsList = (filters: any = {}) =>
  useQuery({ queryKey: referralQK.list(filters), queryFn: () => referralsApi.list(filters) });

export const useReferral = (id: string | undefined) =>
  useQuery({ queryKey: referralQK.get(id ?? ""), queryFn: () => referralsApi.get(id!), enabled: !!id });

export const useReferralStats = (scope: "me" | "org") =>
  useQuery({ queryKey: referralQK.stats(scope), queryFn: () => referralsApi.stats(scope) });

export const useReferralLeaderboard = (period: "month" | "quarter" | "year" | "all") =>
  useQuery({ queryKey: referralQK.leaderboard(period), queryFn: () => referralsApi.leaderboard(period) });

export const useReferralRewards = () =>
  useQuery({ queryKey: referralQK.rewards(), queryFn: () => referralsApi.rewardsList() });

export const useReferralConfig = () =>
  useQuery({ queryKey: referralQK.config(), queryFn: () => referralsApi.configGet() });

export const useReferralActions = () => {
  const qc = useQueryClient();
  const invAll = () => qc.invalidateQueries({ queryKey: ["referrals"] });
  const wrap = <T,>(fn: () => Promise<T>, msg: string) =>
    fn().then((r) => { toast({ title: msg }); invAll(); return r; })
       .catch((e: any) => { toast({ title: "Action failed", description: e.message, variant: "destructive" }); throw e; });

  return {
    submit: useMutation({ mutationFn: (p: any) => wrap(() => referralsApi.submit(p), "Referral submitted") }),
    updateStatus: useMutation({ mutationFn: ({ id, to, notes }: { id: string; to: ReferralStatus; notes?: string }) => wrap(() => referralsApi.updateStatus(id, to, notes), "Status updated") }),
    linkEmployee: useMutation({ mutationFn: ({ id, employee_id, joined_on }: any) => wrap(() => referralsApi.linkEmployee(id, employee_id, joined_on), "Candidate linked as employee") }),
    markConfirmed: useMutation({ mutationFn: (id: string) => wrap(() => referralsApi.markConfirmed(id), "Employee confirmed") }),
    approveReward: useMutation({ mutationFn: (id: string) => wrap(() => referralsApi.approveReward(id), "Reward approved") }),
    markPaid: useMutation({ mutationFn: ({ id, payroll_period }: any) => wrap(() => referralsApi.markRewardPaid(id, payroll_period), "Reward paid") }),
    withdraw: useMutation({ mutationFn: (id: string) => wrap(() => referralsApi.withdraw(id), "Referral withdrawn") }),
    configUpdate: useMutation({ mutationFn: (patch: any) => wrap(() => referralsApi.configUpdate(patch), "Config saved") }),
  };
};

export const REFERRAL_STATUS_TINT: Record<string, string> = {
  SUBMITTED: "bg-slate-100 text-slate-700",
  UNDER_REVIEW: "bg-blue-50 text-blue-700",
  SCREENING: "bg-blue-100 text-blue-800",
  INTERVIEW_SCHEDULED: "bg-indigo-100 text-indigo-800",
  INTERVIEW_COMPLETED: "bg-indigo-200 text-indigo-900",
  SELECTED: "bg-emerald-100 text-emerald-800",
  OFFER_RELEASED: "bg-amber-100 text-amber-800",
  OFFER_ACCEPTED: "bg-amber-200 text-amber-900",
  JOINED: "bg-green-100 text-green-800",
  PROBATION: "bg-purple-100 text-purple-800",
  CONFIRMED: "bg-teal-100 text-teal-800",
  REWARD_ELIGIBLE: "bg-yellow-100 text-yellow-900",
  REWARD_APPROVED: "bg-orange-100 text-orange-800",
  REWARD_PAID: "bg-emerald-200 text-emerald-900",

  REJECTED: "bg-rose-100 text-rose-700",
  WITHDRAWN: "bg-slate-200 text-slate-600",
};
