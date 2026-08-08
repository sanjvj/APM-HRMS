import { supabase } from "./client";
import { toAppError } from "@/lib/errors";
import type { AttendanceLog } from "@/types/domain";

export interface AttendanceComputed {
  status: "PRESENT" | "ABSENT" | "LATE" | "HALF_DAY" | "LEAVE" | "HOLIDAY" | "WFH";
  late_minutes: number;
  worked_minutes: number;
  scheduled_minutes: number;
  fine_paise: number;
  short_work?: boolean;
  needs_permission?: boolean;
  reason: string;
}

export interface AttendanceConfig {
  late_threshold_minutes: number;
  fine_per_absent_paise: number;
  short_buffer_minutes: number;
  min_present_minutes: number;
  fine_base_paise: number;
  fine_cap_paise: number;
  fine_max_level: number;
  short_work_buffer: number;
  short_work_penalty_points: number;
  permission_min_minutes: number;
  permission_max_minutes: number;
  monthly_level_decay: number;
}

export interface LatePermission {
  id: string;
  employee_id: string;
  log_date: string;
  late_minutes: number;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "WITHDRAWN";
  compensated: boolean;
  compensated_on: string | null;
  approver_id: string | null;
  approver_comment: string | null;
}

export interface FineState {
  employee_id: string;
  period_year: number;
  period_month: number;
  late_count: number;
  current_fine_level: number;
  total_fine_paise: number;
  short_work_count: number;
  last_computed_date: string | null;
}

async function invokeAttendance<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke<{ data?: T; error?: string }>(
    "attendance-admin",
    { body: { action, ...body } },
  );
  if (error) throw toAppError(error, "Couldn't reach the attendance service.");
  if (data?.error) throw new Error(data.error);
  return data?.data as T;
}

export async function getAttendanceConfig(): Promise<AttendanceConfig> {
  return invokeAttendance<AttendanceConfig>("config");
}

export async function listAttendance(input: {
  employeeId?: string;
  fromDate: string;
  toDate: string;
}): Promise<AttendanceLog[]> {
  return invokeAttendance<AttendanceLog[]>("list", input);
}

export async function upsertAttendance(payload: {
  employee_id: string;
  log_date: string;
  check_in?: string | null;
  check_out?: string | null;
  notes?: string | null;
}): Promise<AttendanceLog> {
  return invokeAttendance<AttendanceLog>("upsert", { payload });
}

export async function previewAttendance(input: {
  employeeId: string;
  date: string;
  check_in?: string | null;
  check_out?: string | null;
}): Promise<{ computed: AttendanceComputed; shift: { start_time: string; end_time: string; break_minutes: number } | null }> {
  return invokeAttendance("preview", input);
}

export async function listPermissions(input: { fromDate: string; toDate: string }): Promise<LatePermission[]> {
  return invokeAttendance<LatePermission[]>("permissions_list", input);
}

export async function decidePermission(input: { id: string; decision: "APPROVED" | "REJECTED"; comment?: string }): Promise<LatePermission> {
  return invokeAttendance<LatePermission>("permission_decide", input);
}

export async function compensatePermission(input: { id: string; compensated_on?: string }): Promise<LatePermission> {
  return invokeAttendance<LatePermission>("permission_compensate", input);
}

export async function getFineState(input: { employeeId?: string; year?: number; month?: number }): Promise<FineState | null> {
  return invokeAttendance<FineState | null>("fine_state", input);
}

export function readComputed(log: AttendanceLog): Partial<AttendanceComputed> {
  const raw = log.raw_payload as { computed?: AttendanceComputed } | null;
  return raw?.computed ?? {};
}
