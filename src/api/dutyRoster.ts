import { supabase } from "./client";
import { toAppError } from "@/lib/errors";

export type RosterLeaveStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface DutyRosterRow {
  id: string;
  employee_id: string;
  month: string; // YYYY-MM-DD (first of month)
  leave_dates: string[]; // YYYY-MM-DD
  status: RosterLeaveStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  submitted_at: string;
  created_at: string;
  updated_at: string;
}

/** Returns YYYY-MM-01 for the first day of the given (or current) month. */
export function monthKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}-01`;
}

export async function getMyRoster(employeeId: string, month: string): Promise<DutyRosterRow | null> {
  const { data, error } = await supabase
    .from("duty_roster")
    .select("*")
    .eq("employee_id", employeeId)
    .eq("month", month)
    .maybeSingle();
  if (error) throw toAppError(error, "Couldn't load your duty roster.");
  return (data as DutyRosterRow | null) ?? null;
}

export async function submitRoster(input: {
  employeeId: string;
  month: string;
  leaveDates: string[];
  existingId?: string | null;
}): Promise<DutyRosterRow> {
  // A rejected month can be re-picked: update the same row back to PENDING.
  if (input.existingId) {
    const { data, error } = await supabase
      .from("duty_roster")
      .update({
        leave_dates: input.leaveDates,
        status: "PENDING",
        reviewed_by: null,
        reviewed_at: null,
        review_note: null,
        submitted_at: new Date().toISOString(),
      })
      .eq("id", input.existingId)
      .select("*")
      .single();
    if (error) throw toAppError(error, "Couldn't resubmit your duty roster.");
    return data as DutyRosterRow;
  }

  const { data, error } = await supabase
    .from("duty_roster")
    .insert({
      employee_id: input.employeeId,
      month: input.month,
      leave_dates: input.leaveDates,
    })
    .select("*")
    .single();
  if (error) throw toAppError(error, "Couldn't submit your duty roster.");
  return data as DutyRosterRow;
}

export interface TeamRosterRow extends DutyRosterRow {
  employee: {
    id: string;
    employee_code: string | null;
    first_name: string | null;
    last_name: string | null;
    designation: string | null;
    intended_role: string | null;
    reporting_manager_id: string | null;
  } | null;
}

const EMP_SELECT =
  "*, employee:employees!duty_roster_employee_id_fkey(id, employee_code, first_name, last_name, designation, intended_role, reporting_manager_id)";

export async function listTeamRosters(month: string): Promise<TeamRosterRow[]> {
  const { data, error } = await supabase
    .from("duty_roster")
    .select(EMP_SELECT)
    .eq("month", month)
    .order("submitted_at", { ascending: false });
  if (error) throw toAppError(error, "Couldn't load team duty rosters.");
  return (data ?? []) as unknown as TeamRosterRow[];
}

/** Leave plans submitted by this manager's direct reports for the month. */
export async function listReportRosters(managerId: string, month: string): Promise<TeamRosterRow[]> {
  const { data, error } = await supabase
    .from("duty_roster")
    .select(EMP_SELECT)
    .eq("month", month)
    .order("submitted_at", { ascending: true });
  if (error) throw toAppError(error, "Couldn't load your team's leave plans.");
  // RLS already limits rows to self + people this manager manages. Rows whose
  // employee embed is hidden are kept (they can't be the manager's own row).
  return ((data ?? []) as unknown as TeamRosterRow[]).filter((r) =>
    r.employee
      ? r.employee.reporting_manager_id === managerId
      : r.employee_id !== managerId,
  );
}

export async function reviewRoster(input: {
  rosterId: string;
  decision: Extract<RosterLeaveStatus, "APPROVED" | "REJECTED">;
  reviewerId: string;
  note?: string | null;
}): Promise<DutyRosterRow> {
  const { data, error } = await supabase
    .from("duty_roster")
    .update({
      status: input.decision,
      reviewed_by: input.reviewerId,
      reviewed_at: new Date().toISOString(),
      review_note: input.note?.trim() ? input.note.trim() : null,
    })
    .eq("id", input.rosterId)
    .select("*")
    .single();
  if (error) throw toAppError(error, "Couldn't record your decision.");
  return data as DutyRosterRow;
}

/** Approve or reject several leave plans in one request. */
export async function reviewRosters(input: {
  rosterIds: string[];
  decision: Extract<RosterLeaveStatus, "APPROVED" | "REJECTED">;
  reviewerId: string;
  note?: string | null;
}): Promise<DutyRosterRow[]> {
  if (input.rosterIds.length === 0) return [];
  const { data, error } = await supabase
    .from("duty_roster")
    .update({
      status: input.decision,
      reviewed_by: input.reviewerId,
      reviewed_at: new Date().toISOString(),
      review_note: input.note?.trim() ? input.note.trim() : null,
    })
    .in("id", input.rosterIds)
    .select("*");
  if (error) throw toAppError(error, "Couldn't record your decisions.");
  return (data ?? []) as DutyRosterRow[];
}
