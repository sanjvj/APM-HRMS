import { supabase } from "@/api/client";

export type Cadre = "IC" | "SUPERVISOR" | "MANAGER" | "LEADER";
export type RevisionStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export interface KraGoalRow {
  id?: string;
  employee_id: string;
  fiscal_year: number;
  quarter: number;
  cadre?: Cadre | null;
  kra_name: string;
  measurement_method?: string | null;
  target_value?: number | null;
  unit?: string | null;
  weight_pct: number;
}

export interface QuarterInfo {
  fiscal_year: number;
  quarter: number;
  quarter_start: string;   // ISO date
  revision_window_end: string;
}

export function computeCurrentQuarter(atDate = new Date()): QuarterInfo {
  const ist = new Date(atDate.getTime() + (5.5 * 60 - atDate.getTimezoneOffset()) * 60_000);
  const m = ist.getUTCMonth() + 1; // 1..12
  const y = ist.getUTCFullYear();
  const fy = m >= 4 ? y : y - 1;
  const quarter = m >= 4 && m <= 6 ? 1 : m >= 7 && m <= 9 ? 2 : m >= 10 && m <= 12 ? 3 : 4;
  const qStartMonth = { 1: [fy, 4], 2: [fy, 7], 3: [fy, 10], 4: [fy + 1, 1] }[quarter]!;
  const start = new Date(Date.UTC(qStartMonth[0], qStartMonth[1] - 1, 1));
  const winEnd = new Date(start.getTime());
  winEnd.setUTCDate(winEnd.getUTCDate() + 15);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { fiscal_year: fy, quarter, quarter_start: iso(start), revision_window_end: iso(winEnd) };
}

export const kraGoalsApi = {
  currentQuarter: computeCurrentQuarter,

  async listGoals(employeeId: string, fy: number, quarter: number) {
    const { data, error } = await supabase
      .from("kra_quarterly_goals")
      .select("*")
      .eq("employee_id", employeeId)
      .eq("fiscal_year", fy)
      .eq("quarter", quarter)
      .order("kra_name");
    if (error) throw error;
    return (data ?? []) as KraGoalRow[];
  },

  async listMyReports() {
    const { data: me } = await supabase.rpc("current_employee_id");
    const meId = me as string | null;
    if (!meId) return [];
    const { data, error } = await supabase
      .from("employees")
      .select("id, employee_code, first_name, last_name, designation, intended_role")
      .eq("reporting_manager_id", meId)
      .eq("is_deleted", false)
      .order("first_name");
    if (error) throw error;
    return data ?? [];
  },

  async upsertGoals(payload: {
    employeeId: string;
    fy: number;
    quarter: number;
    cadre: Cadre;
    rows: Array<Omit<KraGoalRow, "employee_id" | "fiscal_year" | "quarter">>;
  }) {
    // Replace-in-transaction: delete removed rows first, then upsert.
    const existing = await this.listGoals(payload.employeeId, payload.fy, payload.quarter);
    const keepNames = new Set(payload.rows.map((r) => r.kra_name.trim()));
    const toDelete = existing.filter((e) => !keepNames.has(e.kra_name.trim())).map((e) => e.id!);
    if (toDelete.length) {
      const { error: delErr } = await supabase.from("kra_quarterly_goals").delete().in("id", toDelete);
      if (delErr) throw delErr;
    }
    const upsertRows = payload.rows.map((r) => ({
      employee_id: payload.employeeId,
      fiscal_year: payload.fy,
      quarter: payload.quarter,
      cadre: payload.cadre,
      kra_name: r.kra_name.trim(),
      measurement_method: r.measurement_method ?? null,
      target_value: r.target_value ?? null,
      unit: r.unit ?? null,
      weight_pct: Number(r.weight_pct) || 0,
    }));
    if (upsertRows.length === 0) return { count: 0 };
    const { error } = await supabase
      .from("kra_quarterly_goals")
      .upsert(upsertRows, { onConflict: "employee_id,fiscal_year,quarter,kra_name" });
    if (error) throw error;
    return { count: upsertRows.length };
  },

  async listCadreTemplates(cadre: Cadre, fy: number, quarter: number) {
    const { data, error } = await supabase
      .from("kra_cadre_templates")
      .select("*")
      .eq("cadre", cadre)
      .eq("fiscal_year", fy)
      .eq("quarter", quarter)
      .order("kra_name");
    if (error) throw error;
    return data ?? [];
  },

  async listRevisions(scope: "mine" | "md" | "employee", opts?: { employeeId?: string }) {
    let q = supabase.from("kra_revision_log").select("*, employees:employee_id(first_name,last_name,employee_code)").order("requested_at", { ascending: false });
    if (scope === "md") q = q.eq("status", "PENDING");
    if (scope === "employee" && opts?.employeeId) q = q.eq("employee_id", opts.employeeId);
    const { data, error } = await q;
    if (error) throw error;
    return data ?? [];
  },

  async createRevision(payload: {
    employeeId: string;
    fy: number;
    quarter: number;
    justification: string;
    oldTargets: KraGoalRow[];
    newTargets: KraGoalRow[];
  }) {
    const { data: user } = await supabase.auth.getUser();
    const uid = user.user?.id;
    if (!uid) throw new Error("Please sign in again");
    const { data, error } = await supabase
      .from("kra_revision_log")
      .insert({
        employee_id: payload.employeeId,
        fiscal_year: payload.fy,
        quarter: payload.quarter,
        requested_by: uid,
        justification: payload.justification,
        old_targets: payload.oldTargets as unknown as never,
        new_targets: payload.newTargets as unknown as never,
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async decideRevision(id: string, decision: "APPROVED" | "REJECTED", comment?: string) {
    const { data, error } = await supabase.rpc("decide_kra_revision", {
      _id: id, _decision: decision, _comment: comment ?? undefined,
    });
    if (error) throw error;
    return data;
  },

  async revisionUsage(employeeId: string, fy: number, quarter: number) {
    const { data, error } = await supabase
      .from("kra_revision_log")
      .select("id,status")
      .eq("employee_id", employeeId)
      .eq("fiscal_year", fy)
      .eq("quarter", quarter);
    if (error) throw error;
    const rows = data ?? [];
    return {
      used: rows.some((r) => r.status === "APPROVED"),
      pending: rows.some((r) => r.status === "PENDING"),
      count: rows.length,
    };
  },
};
