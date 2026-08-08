import { supabase } from "./client";
import { toAppError } from "@/lib/errors";
import type { LeaveRequest, LeaveBalance, LeaveType, RequestStatus } from "@/types/domain";

export interface LeaveConfig {
  max_past_days: number;
  default_annual_quota: number;
  nr_tier_180_days: number;
  nr_tier_300_days: number;
}

export interface LeaveEligibility {
  tenure_days: number;
  employment_type: string;
  total_eligible_days: number;
  tier: string;
  reason: string;
}

export interface LeaveConfigResponse {
  config: LeaveConfig;
  eligibility: LeaveEligibility | null;
}

export type LeaveScope = "self" | "queue" | "team" | "all" | "override" | "auto";

export interface LeaveListFilters {
  scope?: LeaveScope;
  employeeId?: string;
  status?: RequestStatus | "ALL";
  fromDate?: string;
  toDate?: string;
}

export interface LeaveListResponse {
  data: LeaveRow[];
  read_only?: boolean;
}


export type LeaveRow = LeaveRequest & {
  coverage_flag?: boolean;
  escalated_to_id?: string | null;
  escalation_level?: number | null;
  appeal_deadline?: string | null;
  rejected_at?: string | null;
};




export interface LeaveApplyPayload {
  employee_id?: string; // omit to default to self
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  reason?: string;
}

async function invokeLeave<T>(
  action: string,
  body: Record<string, unknown> = {},
  fallback?: string,
): Promise<T> {
  const { data, error } = await supabase.functions.invoke<{ data?: T; error?: string }>(
    "leave-admin",
    { body: { action, ...body } },
  );
  if (error) throw toAppError(error, fallback ?? "Couldn't reach leave service. Please try again.");
  if (data?.error) {
    // Surface backend validation messages directly — they're already user-safe.
    throw new Error(data.error);
  }
  return data?.data as T;
}

export async function getLeaveConfig(): Promise<LeaveConfigResponse> {
  return invokeLeave<LeaveConfigResponse>("config");
}

export async function getEligibility(employeeId: string): Promise<LeaveEligibility> {
  return invokeLeave<LeaveEligibility>("eligibility", { employeeId });
}

export async function listLeaveRequests(filters: LeaveListFilters = {}): Promise<LeaveRow[]> {
  const res = await listLeaveRequestsFull(filters);
  return res.data;
}

export async function listLeaveRequestsFull(filters: LeaveListFilters = {}): Promise<LeaveListResponse> {
  const { data, error } = await supabase.functions.invoke<{
    data?: LeaveRow[];
    read_only?: boolean;
    error?: string;
  }>("leave-admin", { body: { action: "list", ...filters } });
  if (error) throw toAppError(error, "Couldn't reach leave service. Please try again.");
  if (data?.error) throw new Error(data.error);
  return { data: data?.data ?? [], read_only: data?.read_only ?? false };
}


export async function listLeaveBalances(
  employeeId: string,
  year?: number,
): Promise<LeaveBalance[]> {
  return invokeLeave<LeaveBalance[]>("balance", { employeeId, year });
}

export async function applyLeave(payload: LeaveApplyPayload): Promise<LeaveRequest> {
  return invokeLeave<LeaveRequest>("apply", { payload });
}

export async function decideLeave(
  id: string,
  decision: "APPROVED" | "REJECTED",
  comment?: string,
  override?: boolean,
): Promise<LeaveRequest> {
  return invokeLeave<LeaveRequest>("decide", { id, decision, comment, override });
}

export async function appealLeave(id: string, reason: string): Promise<LeaveRequest> {
  return invokeLeave<LeaveRequest>("appeal", { id, reason });
}

export async function cancelLeave(id: string): Promise<LeaveRequest> {
  return invokeLeave<LeaveRequest>("cancel", { id });
}


// ---------------- NR engine ----------------

export interface NrCycle {
  id: string;
  employee_id: string;
  tier: 180 | 300;
  eligibility_date: string;
  entitlement_days: number;
  breathing_days: number;
  leave_start_date: string | null;
  leave_end_date: string | null;
  expected_return_date: string | null;
  actual_return_date: string | null;
  breathing_used: number;
  state: "ELIGIBLE" | "ENTITLEMENT_LEAVE" | "BREATHING" | "RETURNED" | "UNAPPROVED" | "ABSCONDED";
  appraisal_delayed: boolean;
  notes: string | null;
}

export interface NrBonus {
  id: string;
  cycle_id: string;
  employee_id: string;
  milestone_days: number;
  bonus_days: number;
  due_date: string;
  status: "PENDING" | "PAID" | "CANCELLED";
  paid_at: string | null;
  cancelled_reason: string | null;
}

export interface NrEligibility {
  employment_type: string;
  worked_days: number;
  tiers: Array<{ tier: 180 | 300; reached: boolean; cycle_id: string | null }>;
}

export async function recomputeNrEligibility(employeeId: string): Promise<NrEligibility> {
  return invokeLeave<NrEligibility>("nr_eligibility_recompute", { employeeId });
}

export async function listNrCycles(employeeId?: string): Promise<NrCycle[]> {
  return invokeLeave<NrCycle[]>("nr_cycles_list", { employeeId });
}

export async function listNrBonuses(employeeId?: string): Promise<NrBonus[]> {
  return invokeLeave<NrBonus[]>("nr_bonuses_list", { employeeId });
}

export async function nrStartLeave(cycleId: string, startDate: string): Promise<NrCycle> {
  return invokeLeave<NrCycle>("nr_start_leave", { cycleId, startDate });
}

export async function nrRecordReturn(cycleId: string, returnDate: string): Promise<NrCycle> {
  return invokeLeave<NrCycle>("nr_record_return", { cycleId, returnDate });
}

export async function nrMarkAbscond(cycleId: string): Promise<NrCycle> {
  return invokeLeave<NrCycle>("nr_mark_abscond", { cycleId });
}

export async function nrPayBonus(id: string): Promise<NrBonus> {
  return invokeLeave<NrBonus>("nr_pay_bonus", { id });
}

// ---------------- Policy v2 ----------------
export type Religion = "HINDU" | "MUSLIM" | "CHRISTIAN" | "JAIN" | "SIKH" | "BUDDHIST" | "OTHER";
export type EmployeeSegment = "OPERATIONS" | "CORPORATE";

export interface PolicyForMe {
  employee_id: string;
  segment: EmployeeSegment;
  policy_type: string;
  employment_type: string;
  religion: Religion | null;
  in_probation: boolean;
  probation_end_date: string | null;
  allowed_leave_types: string[];
  balances: {
    weekoff_this_month: number;
    has_credit_27: boolean;
    worked_days_this_month: number;
  };
  festivals: Array<{ id: string; name: string; festival_date: string }>;
  holidays: Array<{ holiday_date: string; name: string; applies_to: string }>;
}

export interface FestivalCatalogRow {
  id: string;
  name: string;
  religion: Religion;
  festival_date: string;
  year: number;
}

export interface PublicHolidayRow {
  id: string;
  holiday_date: string;
  name: string;
  applies_to: "ALL" | "OPS" | "CORP";
}

export interface PermissionRequest {
  id: string;
  employee_id: string;
  request_date: string;
  exit_time: string;
  hours: number;
  planned_comp_date: string | null;
  reason: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "WITHDRAWN";
  approver_id: string | null;
  approver_comment: string | null;
  auto_converted: boolean;
}

export async function getPolicyForMe(): Promise<PolicyForMe | null> {
  return invokeLeave<PolicyForMe | null>("policy_for_me");
}

export async function listFestivals(religion?: string): Promise<FestivalCatalogRow[]> {
  return invokeLeave<FestivalCatalogRow[]>("festivals_list", { religion });
}

export async function listHolidays(): Promise<PublicHolidayRow[]> {
  return invokeLeave<PublicHolidayRow[]>("holidays_list");
}

export async function upsertHoliday(payload: { holiday_date: string; name: string; applies_to: string }): Promise<PublicHolidayRow> {
  return invokeLeave<PublicHolidayRow>("holiday_upsert", { payload });
}

export async function deleteHoliday(id: string): Promise<void> {
  await invokeLeave("holiday_delete", { id });
}

export async function upsertFestival(payload: { name: string; religion: string; festival_date: string }): Promise<FestivalCatalogRow> {
  return invokeLeave<FestivalCatalogRow>("festival_upsert", { payload });
}

export async function deleteFestival(id: string): Promise<void> {
  await invokeLeave("festival_delete", { id });
}

export async function applyPermission(payload: {
  request_date: string;
  exit_time: string;
  hours: number;
  planned_comp_date?: string | null;
  reason?: string;
}): Promise<PermissionRequest> {
  return invokeLeave<PermissionRequest>("permission_apply", { payload });
}

export async function listPermissions(employeeId?: string): Promise<PermissionRequest[]> {
  return invokeLeave<PermissionRequest[]>("permission_list", { employeeId });
}

export async function decidePermission(id: string, decision: "APPROVED" | "REJECTED", comment?: string): Promise<PermissionRequest> {
  return invokeLeave<PermissionRequest>("permission_decide", { id, decision, comment });
}

// Extended apply payload for new types
export interface ApplyLeaveExtra {
  festival_name?: string;
}
export async function applyLeaveExt(payload: LeaveApplyPayload & ApplyLeaveExtra): Promise<LeaveRequest> {
  return invokeLeave<LeaveRequest>("apply", { payload });
}
