import { supabase } from "@/integrations/supabase/client";

async function call<T = any>(action: string, body: Record<string, any> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("referrals-admin", {
    body: { action, ...body },
  });
  if (error) {
    // Supabase FunctionsHttpError swallows non-2xx bodies — dig out the real message.
    let msg = error.message ?? "Referral request failed";
    try {
      const res = (error as any)?.context?.response as Response | undefined;
      if (res) {
        const parsed = await res.clone().json();
        const err = parsed?.error;
        if (err) msg = typeof err === "string" ? err : JSON.stringify(err);
      }
    } catch { /* fall through with default message */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(typeof data.error === "string" ? data.error : JSON.stringify(data.error));
  return (data?.data ?? data) as T;
}


export type ReferralStatus =
  | "SUBMITTED" | "UNDER_REVIEW" | "SCREENING" | "INTERVIEW_SCHEDULED" | "INTERVIEW_COMPLETED"
  | "SELECTED" | "OFFER_RELEASED" | "OFFER_ACCEPTED" | "JOINED" | "PROBATION" | "CONFIRMED"
  | "REWARD_ELIGIBLE" | "REWARD_PAID" | "REJECTED" | "WITHDRAWN";
export type RewardState = "NONE" | "ELIGIBLE" | "APPROVED" | "PAID" | "CANCELLED";

export interface Referral {
  id: string;
  referral_code: string;
  referrer_employee_id: string;
  candidate_name: string;
  candidate_email: string | null;
  candidate_phone: string | null;
  position: string | null;
  current_company: string | null;
  current_designation: string | null;
  experience_years: number | null;
  skills: string[] | null;
  preferred_position: string | null;
  preferred_location_id: string | null;
  expected_salary_paise: number | null;
  notice_period_days: number | null;
  relationship: string | null;
  remarks: string | null;
  resume_path: string | null;
  lifecycle_status: ReferralStatus;
  reward_state: RewardState;
  reward_amount_paise: number | null;
  reward_paid_on: string | null;
  reward_payroll_period: string | null;
  joined_employee_id: string | null;
  joined_on: string | null;
  probation_end_date: string | null;
  confirmed_on: string | null;
  rejection_reason: string | null;
  created_at: string;
  referrer?: { id: string; employee_code: string; first_name: string; last_name: string; department: string | null; designation: string | null };
  joined_employee?: { id: string; employee_code: string; first_name: string; last_name: string } | null;
}

export interface ReferralEvent {
  id: string; referral_id: string; from_status: ReferralStatus | null; to_status: ReferralStatus;
  actor: string | null; notes: string | null; meta: any; created_at: string;
}

export interface ReferralConfig {
  id: number;
  reward_amount_paise: number;
  probation_days: number;
  payout_mode: "SALARY" | "INCENTIVE" | "MANUAL";
  auto_eligible_on_confirm: boolean;
  stages: any;
  updated_at?: string;
}

export const referralsApi = {
  configGet: () => call<ReferralConfig>("config_get"),
  configUpdate: (patch: Partial<ReferralConfig>) => call<ReferralConfig>("config_update", { patch }),
  submit: (payload: Partial<Referral>) => call<Referral>("submit", { payload }),
  list: (filters: Record<string, any> = {}) => call<Referral[]>("list", { filters }),
  get: (id: string) => call<{ referral: Referral; events: ReferralEvent[]; reward: any; resume_url: string | null }>("get", { id }),
  updateStatus: (id: string, to: ReferralStatus, notes?: string) => call<Referral>("update_status", { id, to, notes }),
  linkEmployee: (id: string, employee_id: string, joined_on?: string) => call<Referral>("link_employee", { id, employee_id, joined_on }),
  markConfirmed: (id: string) => call<Referral>("mark_confirmed", { id }),
  approveReward: (id: string) => call<any>("approve_reward", { id }),
  markRewardPaid: (id: string, payroll_period?: string) => call<any>("mark_reward_paid", { id, payroll_period }),
  withdraw: (id: string) => call<Referral>("withdraw", { id }),
  leaderboard: (period: "month" | "quarter" | "year" | "all" = "all") => call<any[]>("leaderboard", { period }),
  stats: (scope: "me" | "org" = "me") => call<any>("stats", { scope }),
  rewardsList: () => call<any[]>("rewards_list"),
  reportCsvUrl: () => `${(import.meta as any).env.VITE_SUPABASE_URL}/functions/v1/referrals-admin`,
  resumeSignedUpload: (filename: string) => call<{ path: string; token: string; signedUrl: string }>("resume_signed_upload", { filename }),
};
