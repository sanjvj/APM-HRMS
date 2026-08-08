import { supabase } from "./client";
import { toAppError } from "@/lib/errors";

export type HrExceptionFlag = "CHRONIC_LATE" | "UNAPPROVED_ABSENCE" | "OT_OVER_LIMIT" | "ABSCONDING_RISK";
export type HrExceptionStatus = "OPEN" | "ACKNOWLEDGED" | "RESOLVED";

export interface HrException {
  id: string;
  employee_id: string;
  outlet_id: string | null;
  flag_type: HrExceptionFlag;
  period_start: string;
  period_end: string;
  days_flagged: number;
  metric: Record<string, unknown>;
  status: HrExceptionStatus;
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  employees?: { id: string; first_name: string; last_name: string; employee_code: string; location_id: string | null } | null;
  outlet?: { id: string; name: string } | null;
}

async function invoke<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke<{ data?: T; error?: string }>(
    "hr-exceptions-admin",
    { body: { action, ...body } },
  );
  if (error) throw toAppError(error, "Couldn't reach HR exceptions service.");
  if (data?.error) throw new Error(data.error);
  return data?.data as T;
}

export const hrExceptionsApi = {
  list: (filters: { status?: HrExceptionStatus; flag_type?: HrExceptionFlag } = {}) =>
    invoke<HrException[]>("list", filters),
  acknowledge: (id: string, notes?: string) => invoke<HrException>("acknowledge", { id, notes }),
  resolve: (id: string) => invoke<HrException>("resolve", { id }),
  scan: () => invoke<{ scanned: number; new_flags: number; notifications: number }>("scan"),
};
