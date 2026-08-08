import { supabase } from "./client";
import { toAppError } from "@/lib/errors";

export type AdvanceStatus =
  | "pending_nominee" | "pending_hr" | "approved" | "rejected" | "repaid";

export type AdvanceListTab = "mine" | "nominee" | "hr_queue" | "all_md";

export interface SalaryAdvance {
  id: string;
  employee_id: string;
  amount_paise: number;
  reason: string;
  attester_employee_id: string | null;
  nominee_id: string | null;
  recovery_months: number;
  repayment_months: number;
  per_month_paise: number;
  monthly_deduction_amount: number;
  recovered_paise: number;
  fallback_to_attester: boolean;
  status: AdvanceStatus;
  attester_approved_at: string | null;
  admin_approved_at: string | null;
  rejected_reason: string | null;
  disbursed_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  employees?: { id: string; first_name: string; last_name: string; employee_code: string } | null;
  nominee?: { id: string; first_name: string; last_name: string; employee_code: string } | null;
  /** @deprecated use `nominee` */
  attester?: { id: string; first_name: string; last_name: string; employee_code: string } | null;
}

async function invoke<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke<{ data?: T; error?: string }>(
    "advance-admin",
    { body: { action, ...body } },
  );
  if (error) throw toAppError(error, "Couldn't reach advance service.");
  if (data?.error) throw new Error(data.error);
  return data?.data as T;
}

export const advancesApi = {
  request: (input: {
    amount_paise: number;
    reason: string;
    nominee_id: string;
    repayment_months?: number;
    fallback_to_attester?: boolean;
  }) => invoke<SalaryAdvance>("request", input),
  list: (filters: { tab?: AdvanceListTab; status?: AdvanceStatus; employee_id?: string } = {}) =>
    invoke<SalaryAdvance[]>("list", filters),
  get: (id: string) => invoke<SalaryAdvance>("get", { id }),
  nomineeDecision: (id: string, approve: boolean, reason?: string) =>
    invoke<SalaryAdvance>("nominee_decision", { id, approve, reason }),
  hrDecision: (id: string, approve: boolean, reason?: string) =>
    invoke<SalaryAdvance>("hr_decision", { id, approve, reason }),
  cancel: (id: string) => invoke<SalaryAdvance>("cancel", { id }),

  /** @deprecated use nomineeDecision */
  attest: (id: string, approve: boolean, reason?: string) =>
    invoke<SalaryAdvance>("nominee_decision", { id, approve, reason }),
  /** @deprecated use hrDecision */
  approve: (id: string) => invoke<SalaryAdvance>("hr_decision", { id, approve: true }),
  /** @deprecated use hrDecision */
  reject: (id: string, reason?: string) => invoke<SalaryAdvance>("hr_decision", { id, approve: false, reason }),
};
