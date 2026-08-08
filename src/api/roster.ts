import { supabase } from "./client";
import { toAppError } from "@/lib/errors";

export interface RosterPeriod {
  id: string;
  month: string;
  leader_deadline: string;
  manager_deadline: string;
  supervisor_deadline: string;
  individual_deadline: string;
  grace_hours: number;
  settled_levels: string[];
}

export interface RosterPending {
  month: string;
  role: string | null;
  total_reports: number;
  missing_reports: number;
  weeks_in_month: number;
  needs_leaves: boolean;
  leaves_submitted: boolean;
  leave_status: "PENDING" | "APPROVED" | "REJECTED" | null;
  pending_leave_approvals: number;
  assign_deadline: string | null;
  individual_deadline: string;
  grace_hours: number;
}

export interface PointsLedgerRow {
  id: string;
  employee_id: string;
  period_month: string;
  delta: number;
  reason: string;
  source: string;
  created_at: string;
}

export async function getRosterPeriod(month: string): Promise<RosterPeriod | null> {
  const { data, error } = await supabase.rpc("get_or_create_roster_period", { p_month: month });
  if (error) throw toAppError(error, "Couldn't load the roster deadlines.");
  return (data as unknown as RosterPeriod) ?? null;
}

export async function getRosterPending(employeeId: string, month: string): Promise<RosterPending | null> {
  const { data, error } = await supabase.rpc("roster_pending_for", {
    p_employee: employeeId,
    p_month: month,
  });
  if (error) throw toAppError(error, "Couldn't check your roster status.");
  return (data as unknown as RosterPending) ?? null;
}

export async function listMyPoints(employeeId: string): Promise<PointsLedgerRow[]> {
  const { data, error } = await supabase
    .from("points_ledger")
    .select("*")
    .eq("employee_id", employeeId)
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) throw toAppError(error, "Couldn't load your roster points.");
  return (data ?? []) as PointsLedgerRow[];
}

/** Totals per employee, optionally restricted to a year (and month). */
export async function listPointsTotals(year?: number, month?: number): Promise<Record<string, number>> {
  let from: string | undefined;
  let to: string | undefined;
  if (year) {
    from = month ? `${year}-${String(month).padStart(2, "0")}-01` : `${year}-01-01`;
    const toDate = month
      ? new Date(Date.UTC(year, month, 1))
      : new Date(Date.UTC(year + 1, 0, 1));
    to = toDate.toISOString().slice(0, 10);
  }
  const { data, error } = await supabase.rpc("points_totals", { _from: from, _to: to });
  if (error) throw toAppError(error, "Couldn't load roster points.");
  const totals: Record<string, number> = {};
  for (const row of (data ?? []) as { employee_id: string; total: number }[]) {
    totals[row.employee_id] = Number(row.total);
  }
  return totals;
}

