import { supabase } from "./client";
import { toAppError } from "@/lib/errors";

export type ShiftPeriodType = "WEEK" | "MONTH";

export interface ShiftAssignmentRow {
  id: string;
  employee_id: string;
  assigned_by: string | null;
  period_type: ShiftPeriodType;
  period_start: string; // YYYY-MM-DD
  period_end: string;   // YYYY-MM-DD
  start_time: string;   // HH:MM:SS
  end_time: string;     // HH:MM:SS
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface DirectReport {
  id: string;
  employee_code: string;
  first_name: string;
  last_name: string | null;
  designation: string | null;
}

/** ISO date string for the Monday of the week containing `d` (Mon-start). */
export function weekStart(d: Date = new Date()): string {
  const copy = new Date(d);
  const day = copy.getDay(); // 0=Sun..6=Sat
  const diff = (day === 0 ? -6 : 1 - day);
  copy.setDate(copy.getDate() + diff);
  return isoDate(copy);
}
export function weekEnd(startISO: string): string {
  const d = new Date(startISO);
  d.setDate(d.getDate() + 6);
  return isoDate(d);
}
export function monthStart(d: Date = new Date()): string {
  return isoDate(new Date(d.getFullYear(), d.getMonth(), 1));
}
export function monthEnd(startISO: string): string {
  const d = new Date(startISO);
  return isoDate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}
function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function listMyDirectReports(managerEmployeeId: string): Promise<DirectReport[]> {
  const { data, error } = await supabase
    .from("employees")
    .select("id, employee_code, first_name, last_name, designation")
    .eq("reporting_manager_id", managerEmployeeId)
    .eq("is_deleted", false)
    .order("first_name");
  if (error) throw toAppError(error, "Couldn't load your team.");
  return (data ?? []) as DirectReport[];
}

export async function listAssignmentsForPeriod(input: {
  employeeIds: string[];
  periodStart: string;
  periodEnd: string;
}): Promise<ShiftAssignmentRow[]> {
  if (input.employeeIds.length === 0) return [];
  const { data, error } = await supabase
    .from("shift_assignments")
    .select("*")
    .in("employee_id", input.employeeIds)
    .lte("period_start", input.periodEnd)
    .gte("period_end", input.periodStart);
  if (error) throw toAppError(error, "Couldn't load shift assignments.");
  return (data ?? []) as ShiftAssignmentRow[];
}

export async function upsertShiftAssignment(input: {
  employeeId: string;
  assignedBy: string;
  periodType: ShiftPeriodType;
  periodStart: string;
  periodEnd: string;
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  notes?: string;
}): Promise<ShiftAssignmentRow> {
  const payload = {
    employee_id: input.employeeId,
    assigned_by: input.assignedBy,
    period_type: input.periodType,
    period_start: input.periodStart,
    period_end: input.periodEnd,
    start_time: input.startTime,
    end_time: input.endTime,
    notes: input.notes ?? null,
  };
  const { data, error } = await supabase
    .from("shift_assignments")
    .upsert(payload, { onConflict: "employee_id,period_type,period_start" })
    .select("*")
    .single();
  if (error) throw toAppError(error, "Couldn't save the shift assignment.");
  return data as ShiftAssignmentRow;
}
