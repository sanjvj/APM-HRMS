import { supabase } from "./client";
import { toAppError } from "@/lib/errors";

export type DisciplinaryLevel = "L1" | "L2" | "L3" | "L4";
export type AppreciationEventType =
  | "APPRECIATION"
  | "SAVED_LOSS"
  | "GOOGLE_REVIEW"
  | "OUTLET_AWARD"
  | "CUSTOMER_FEEDBACK"
  | "COUPON_REDEMPTION";

export interface LeaderboardRow {
  employee_id: string;
  first_name: string;
  last_name: string;
  employee_code: string;
  score: number;
  breakdown: Record<string, number>;
}
export interface ScoreEvent {
  id: string;
  employee_id: string;
  period_year: number;
  period_month: number;
  event_type: string;
  points: number;
  occurred_on: string;
  reason: string | null;
  visibility?: "public" | "private";
}
export interface StreakRow {
  employee_id: string;
  current_streak: number;
  last_present_date: string | null;
  highest_milestone: number;
}
export interface DisciplinaryRow {
  id: string;
  employee_id: string;
  level: DisciplinaryLevel | null;
  severity: string;
  incident_date: string;
  description: string;
  action_taken: string | null;
  fine_paise: number;
  issued_by: string | null;
  created_at: string;
  fine_paid?: boolean;
  fine_paid_at?: string | null;
  fine_payment_notes?: string | null;
  recommended_by?: string | null;
  hr_notified_at?: string | null;
  fnf_settlement_id?: string | null;
}
export interface AppreciationRow {
  id: string;
  employee_id: string;
  category: AppreciationEventType;
  event_type?: AppreciationEventType;
  points: number;
  reason: string;
  nominator_id: string | null;
  approver1_user_id: string | null;
  approver2_user_id: string | null;
  approver1_at: string | null;
  approver2_at: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "WITHDRAWN";
  rejected_reason: string | null;
  created_at: string;
  requires_dual_approval?: boolean;
  manager_approval_at?: string | null;
  manager_approval_user_id?: string | null;
}

async function invoke<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke<{ data?: T; error?: string }>(
    "leaderboard-admin",
    { body: { action, payload } },
  );
  if (error) throw toAppError(error);
  if (data && (data as { error?: string }).error) throw toAppError(new Error((data as { error: string }).error));
  return (data?.data as T) ?? (undefined as unknown as T);
}

export interface BadgeRow {
  id: string;
  employee_id: string;
  badge_code: "RISING_STAR" | "GOLD_STAR";
  earned_at: string;
  lost_at: string | null;
  count: number;
  meta: Record<string, unknown>;
}

export const leaderboardApi = {
  getConfig: () => invoke<Record<string, number>>("get_config"),
  getLeaderboard: (year: number, month?: number) => invoke<LeaderboardRow[]>("leaderboard", { year, month }),
  getEvents: (employee_id: string | undefined, year: number, month?: number) =>
    invoke<{ events: ScoreEvent[]; streak: StreakRow | null }>("events", { employee_id, year, month }),
  getBadges: (employee_id?: string) => invoke<BadgeRow[]>("badges", { employee_id }),
  recompute: (year: number, month: number, employee_id?: string) =>
    invoke<{ recomputed: number }>("recompute", { year, month, employee_id }),

  getPermittedLevels: () =>
    invoke<{ levels: DisciplinaryLevel[]; canLog: boolean }>("list_permitted_levels"),
  listDisciplinary: (employee_id?: string) =>
    invoke<DisciplinaryRow[]>("list_disciplinary", { employee_id }),
  createDisciplinary: (input: {
    employee_id: string;
    level: DisciplinaryLevel;
    incident_date: string;
    description: string;
    action_taken?: string;
    recommended_by?: string | null;
  }) => invoke<DisciplinaryRow>("create_disciplinary", input),
  markDisciplinaryPaid: (id: string, paid: boolean, notes?: string) =>
    invoke<DisciplinaryRow>("mark_disciplinary_paid", { id, paid, notes }),

  listAppreciations: (status?: string) => invoke<AppreciationRow[]>("list_appreciations", { status }),
  listPublicAppreciations: () => invoke<AppreciationRow[]>("list_public_appreciations"),
  nominateAppreciation: (input: {
    employee_id: string;
    reason: string;
    event_type?: AppreciationEventType;
    /** @deprecated use event_type */
    category?: AppreciationEventType;
  }) => invoke<AppreciationRow>("nominate_appreciation", input),
  approveAppreciation: (id: string) => invoke<AppreciationRow>("approve_appreciation", { id }),
  rejectAppreciation: (id: string, reason: string) => invoke<AppreciationRow>("reject_appreciation", { id, reason }),

  getDisciplinary: (id: string) =>
    invoke<{ row: DisciplinaryRow; employee: EmployeeSummary | null }>("get_disciplinary", { id }),
  getAppreciation: (id: string) =>
    invoke<{ row: AppreciationRow; employee: EmployeeSummary | null; nominator: EmployeeSummary | null }>(
      "get_appreciation",
      { id },
    ),
};

export interface EmployeeSummary {
  id: string;
  first_name: string;
  last_name: string;
  employee_code: string;
  designation: string | null;
}


