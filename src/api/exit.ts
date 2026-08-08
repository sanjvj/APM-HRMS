import { supabase } from "@/integrations/supabase/client";

async function call<T = any>(action: string, body: Record<string, any> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("exit-admin", { body: { action, ...body } });
  if (error) throw new Error(error.message ?? "Exit request failed");
  if (data?.error) throw new Error(typeof data.error === "string" ? data.error : JSON.stringify(data.error));
  return (data?.data ?? data) as T;
}

export type ExitStatus =
  | "DRAFT" | "PENDING_MANAGER" | "PENDING_DEPT_HEAD" | "PENDING_HR"
  | "PENDING_PAYROLL" | "PENDING_FINANCE" | "PENDING_FINAL"
  | "CLEARANCE" | "FNF_READY" | "FNF_APPROVED" | "PAID"
  | "RELIEVED" | "REJECTED" | "WITHDRAWN";

export type ExitType =
  | "RESIGNATION" | "PROBATION_RESIGN" | "RETIREMENT" | "TERMINATION"
  | "MISCONDUCT" | "ABSCONDING" | "MUTUAL" | "CONTRACT_END" | "DEATH" | "MEDICAL";

export interface ExitRequest {
  id: string; employee_id: string; exit_type: ExitType;
  resignation_date: string | null; requested_lwd: string | null; actual_lwd: string | null;
  reason: string | null; remarks: string | null;
  status: ExitStatus; current_stage: string | null;
  notice_days_required: number; notice_days_served: number;
  is_probation: boolean;
  experience_letter_eligible: boolean | null;
  experience_letter_blocked_reason: string | null;
  caution_deposit_forfeited: boolean;
  gate1_approver_id: string | null;
  gate1_status: "pending" | "accepted" | "flagged" | "skipped";
  gate1_note: string | null;
  gate1_decided_at: string | null;
  gate1_confirmed_lwd: string | null;
  gate2_hr_user_id: string | null;
  gate2_started_at: string | null;
  gate2_completed_at: string | null;
  checklist_completed_at: string | null;
  created_at: string;
  employees?: { first_name: string; last_name: string; employee_code: string; designation?: string; date_of_joining?: string };
}

export interface ExitChecklistItem {
  id: string; exit_id: string; code: string; label: string;
  status: "PENDING" | "DONE" | "NA";
  notes: string | null; completed_at: string | null;
}

export interface ExitClearance {
  id: string; exit_id: string; dept: string; status: "PENDING" | "IN_PROGRESS" | "CLEARED" | "BLOCKED" | "WAIVED";
  notes: string | null; cleared_at: string | null;
}
export interface ExitAsset {
  id: string; exit_id: string; asset_type: string; description: string | null;
  issued_date: string | null; returned_date: string | null; condition: string | null;
  damage_notes: string | null; recovery_amount_paise: number; waived: boolean;
}
export interface ExitFnf {
  id: string; exit_id: string; total_earnings_paise: number; total_recoveries_paise: number;
  net_paise: number; status: "DRAFT" | "APPROVED" | "PAID"; snapshot: any;
  computed_at: string; approved_at: string | null; paid_at: string | null; payment_ref: string | null;
}
export interface ExitFnfLine {
  id: string; fnf_id: string; kind: "EARNING" | "RECOVERY"; code: string; label: string;
  amount_paise: number; source: string | null; editable_by_hr: boolean;
}
export interface ExitLetter {
  id: string; exit_id: string; letter_kind: string; version: number;
  html_content: string; generated_at: string;
}
export interface ExitApproval {
  id: string; exit_id: string; stage: string; approver_user_id: string;
  decision: "APPROVED" | "REJECTED"; comments: string | null; decided_at: string;
}

export const exitApi = {
  myExit: () => call<ExitRequest | null>("my_exit"),
  list: (filters: Record<string, any> = {}) => call<ExitRequest[]>("list", { filters }),
  detail: (exit_id: string) => call<{
    exit: ExitRequest & { gate1_approver?: { id: string; first_name: string; last_name: string; employee_code: string } | null };
    approvals: ExitApproval[]; clearances: ExitClearance[];
    assets: ExitAsset[]; fnf: ExitFnf | null; fnf_lines: ExitFnfLine[];
    letters: ExitLetter[]; interview: any;
    checklist: ExitChecklistItem[];
  }>("get_detail", { exit_id }),
  initiate: (payload: Partial<ExitRequest> & { employee_id?: string }) => call<ExitRequest>("initiate", payload),
  submit: (exit_id: string) => call<ExitRequest>("submit", { exit_id }),
  approveStage: (exit_id: string, comments?: string) => call<ExitRequest>("approve_stage", { exit_id, comments }),
  rejectStage: (exit_id: string, comments?: string) => call<ExitRequest>("reject_stage", { exit_id, comments }),
  withdraw: (exit_id: string) => call<ExitRequest>("withdraw", { exit_id }),
  clearanceUpdate: (id: string, status: string, notes?: string) => call<ExitClearance>("clearance_update", { id, status, notes }),
  assetAdd: (payload: Partial<ExitAsset> & { exit_id: string; asset_type: string }) => call<ExitAsset>("asset_add", { payload }),
  assetUpdate: (id: string, patch: Partial<ExitAsset>) => call<ExitAsset>("asset_update", { id, patch }),
  assetRemove: (id: string) => call<{ ok: true }>("asset_remove", { id }),
  computeFnf: (exit_id: string) => call<{ fnf_id: string; earnings_paise: number; recoveries_paise: number; net_paise: number; lines: ExitFnfLine[]; snapshot: any }>("compute_fnf", { exit_id }),
  overrideFnfLine: (line_id: string, amount_paise?: number, label?: string) => call<ExitFnfLine>("override_fnf_line", { line_id, amount_paise, label }),
  approveFnf: (exit_id: string) => call<ExitRequest>("approve_fnf", { exit_id }),
  markPaid: (exit_id: string, payment_ref?: string) => call<ExitRequest>("mark_paid", { exit_id, payment_ref }),
  relieve: (exit_id: string, actual_lwd?: string) => call<ExitRequest>("relieve", { exit_id, actual_lwd }),
  setEligibility: (exit_id: string, eligible: boolean, reason?: string) => call<ExitRequest>("set_experience_eligibility", { exit_id, eligible, reason }),
  generateLetter: (exit_id: string, letter_kind: string) => call<ExitLetter>("generate_letter", { exit_id, letter_kind }),
  hrDashboard: () => call<any>("dashboard_hr"),
  // Two-gate resignation workflow
  gate1Decide: (exit_id: string, decision: "accepted" | "flagged", opts?: { confirmed_lwd?: string; note?: string }) =>
    call<ExitRequest>("gate1_decide", { exit_id, decision, ...opts }),
  hrStartChecklist: (exit_id: string) => call<ExitRequest>("hr_start_checklist", { exit_id }),
  checklistList: (exit_id: string) => call<ExitChecklistItem[]>("checklist_list", { exit_id }),
  checklistUpdate: (id: string, status: "PENDING" | "DONE" | "NA", notes?: string) =>
    call<ExitChecklistItem>("checklist_update", { id, status, notes }),
  issueExperienceLetter: (exit_id: string) => call<ExitLetter>("hr_issue_experience_letter", { exit_id }),
};
