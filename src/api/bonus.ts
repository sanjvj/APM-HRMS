import { supabase } from "@/integrations/supabase/client";

async function call<T = any>(action: string, body: Record<string, any> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("bonus-admin", { body: { action, ...body } });
  if (error) throw new Error(error.message ?? "Bonus request failed");
  if (data?.error) throw new Error(typeof data.error === "string" ? data.error : JSON.stringify(data.error));
  return (data?.data ?? data) as T;
}

export interface BonusCycle {
  id: string;
  name: string;
  diwali_date: string;
  cycle_start: string;
  cycle_end: string;
  status: "UPCOMING" | "ACTIVE" | "LOCKED" | "PAST";
  locked_at?: string | null;
  notes?: string | null;
}

export interface BonusCalculation {
  id: string;
  cycle_id: string;
  employee_id: string;
  approved_working_days: number;
  extra_working_days: number;
  monthly_salary_paise: number;
  monthly_bonus_value_paise: number;
  eligible_months: number;
  final_bonus_paise: number;
  status: "NOT_ELIGIBLE" | "IN_PROGRESS" | "ELIGIBLE" | "MAX_ELIGIBLE" | "COMPLETED";
  confirmed: boolean;
  recalculated_at?: string;
  employees?: { id: string; employee_code: string; first_name: string; last_name: string; designation?: string | null } | null;
}

export const bonusApi = {
  settings: () => call<Record<string, any>>("settings_get"),
  updateSettings: (patch: Record<string, any>) => call<Record<string, any>>("settings_update", { patch }),
  cycles: () => call<BonusCycle[]>("cycle_list"),
  upsertCycle: (payload: Partial<BonusCycle> & { name: string; diwali_date: string; cycle_start: string; cycle_end: string }) =>
    call<BonusCycle>("cycle_upsert", { payload }),
  activateCycle: (cycle_id: string) => call<BonusCycle>("cycle_activate", { cycle_id }),
  lockCycle: (cycle_id: string) => call<BonusCycle>("cycle_lock", { cycle_id }),
  recalcAll: (cycle_id?: string) => call<{ count: number }>("recalculate_all", { cycle_id }),
  recalcEmployee: (employee_id: string, cycle_id?: string) => call<BonusCalculation>("recalculate_employee", { employee_id, cycle_id }),
  listCalculations: (cycle_id?: string) =>
    call<{ data: BonusCalculation[]; cycle: BonusCycle }>("list_calculations", { cycle_id }).then((r: any) => r ?? { data: [], cycle: null }),
  myBonus: (cycle_id?: string) => call<any>("my_bonus", { cycle_id }),
  employeeBonus: (employee_id: string, cycle_id?: string) => call<any>("employee_bonus", { employee_id, cycle_id }),
  dashboard: (cycle_id?: string) => call<any>("dashboard_stats", { cycle_id }),
  payrollDashboard: (year?: number, month?: number) => call<any>("payroll_dashboard_stats", { year, month }),
  releasePayout: (payload: { employee_id: string; cycle_id: string; amount_paise: number; notes?: string }) =>
    call<any>("payout_release", payload),
};
