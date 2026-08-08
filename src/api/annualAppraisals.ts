import { supabase } from "@/integrations/supabase/client";

export type AnnualTier = "OPTIMISTIC" | "MODERATE" | "CONSERVATIVE" | "PIP";
export type AnnualStatus =
  | "DRAFT"
  | "AWAITING_MANAGER"
  | "AWAITING_LEADER"
  | "AWAITING_HR"
  | "FINALIZED"
  | "REJECTED";

export interface AnnualAppraisalRow {
  id: string;
  appraisal_year: number;
  employee_id: string;
  employment_type_snapshot: string | null;
  working_days: number;
  leave_days: number;
  eligible: boolean;
  active_months: number;
  total_score: number;
  yearly_average: number | null;
  tier: AnnualTier | null;
  self_assessment: string | null;
  manager_summary: string | null;
  kra_summary: unknown;
  recommended_pct: number | null;
  md_override: boolean;
  increment_pct_final: number | null;
  increment_amount_paise: number | null;
  effective_date: string | null;
  previous_ctc_paise: number | null;
  new_ctc_paise: number | null;
  status: AnnualStatus;
  manager_submitted_at: string | null;
  leader_approved_at: string | null;
  hr_recorded_at: string | null;
  rejection_reason: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AnnualAppraisalWithEmployee extends AnnualAppraisalRow {
  employee_name: string;
  employee_code: string;
}

export interface EligibilityResult {
  working_days: number;
  leave_days: number;
  employment_type: string | null;
  eligible: boolean;
}

export interface AnnualScoreResult {
  total: number;
  active_months: number;
  average: number | null;
}

export const TIER_META: Record<AnnualTier, { label: string; min: number; max: number; color: string; range: string }> = {
  OPTIMISTIC: { label: "Optimistic", min: 20, max: 35, color: "emerald", range: "≥ 88%" },
  MODERATE: { label: "Moderate", min: 10, max: 20, color: "blue", range: "75–87%" },
  CONSERVATIVE: { label: "Conservative", min: 5, max: 9, color: "amber", range: "60–74%" },
  PIP: { label: "PIP", min: 0, max: 0, color: "rose", range: "< 60%" },
};

export function tierFor(avg: number | null): AnnualTier | null {
  if (avg == null) return null;
  if (avg >= 88) return "OPTIMISTIC";
  if (avg >= 75) return "MODERATE";
  if (avg >= 60) return "CONSERVATIVE";
  return "PIP";
}

export const annualAppraisalsApi = {
  async getEligibility(employeeId: string, year: number): Promise<EligibilityResult> {
    const { data, error } = await supabase.rpc("fn_annual_eligibility", { _emp: employeeId, _year: year });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    return {
      working_days: Number(row?.working_days ?? 0),
      leave_days: Number(row?.leave_days ?? 0),
      employment_type: row?.employment_type ?? null,
      eligible: Boolean(row?.eligible),
    };
  },

  async getScore(employeeId: string, year: number): Promise<AnnualScoreResult> {
    const { data, error } = await supabase.rpc("fn_annual_score", { _emp: employeeId, _year: year });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    return {
      total: Number(row?.total ?? 0),
      active_months: Number(row?.active_months ?? 0),
      average: row?.average == null ? null : Number(row.average),
    };
  },

  async getMonthlyBreakdown(employeeId: string, year: number) {
    const { data, error } = await supabase
      .from("monthly_reviews")
      .select("review_month, final_score, status")
      .eq("reviewee_id", employeeId)
      .like("review_month", `${year}-%`)
      .order("review_month", { ascending: true });
    if (error) throw error;
    return (data ?? []) as { review_month: string; final_score: number | null; status: string }[];
  },

  async getMine(year: number): Promise<AnnualAppraisalRow | null> {
    const emp = await supabase.rpc("current_employee_id");
    const employeeId = emp.data as unknown as string | null;
    if (!employeeId) return null;
    const { data, error } = await supabase
      .from("annual_appraisals")
      .select("*")
      .eq("employee_id", employeeId)
      .eq("appraisal_year", year)
      .maybeSingle();
    if (error) throw error;
    return (data as AnnualAppraisalRow | null) ?? null;
  },

  async list(year: number): Promise<AnnualAppraisalWithEmployee[]> {
    const { data, error } = await supabase
      .from("annual_appraisals")
      .select("*, employee:employees!annual_appraisals_employee_id_fkey(first_name,last_name,employee_code)")
      .eq("appraisal_year", year)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map((r) => {
      const e = (r as { employee?: { first_name?: string; last_name?: string; employee_code?: string } }).employee;
      return {
        ...(r as unknown as AnnualAppraisalRow),
        employee_name: [e?.first_name, e?.last_name].filter(Boolean).join(" ") || "—",
        employee_code: e?.employee_code ?? "",
      };
    });
  },

  async createDraft(employeeId: string, year: number): Promise<AnnualAppraisalRow> {
    const elig = await this.getEligibility(employeeId, year);
    if (!elig.eligible) throw new Error("Not eligible yet — minimum working days not met");
    const score = await this.getScore(employeeId, year);
    const { data, error } = await supabase
      .from("annual_appraisals")
      .insert({
        employee_id: employeeId,
        appraisal_year: year,
        employment_type_snapshot: elig.employment_type,
        working_days: elig.working_days,
        leave_days: elig.leave_days,
        eligible: true,
        active_months: score.active_months,
        total_score: score.total,
        yearly_average: score.average,
        tier: tierFor(score.average),
        status: "DRAFT",
      })
      .select("*")
      .single();
    if (error) throw error;
    return data as AnnualAppraisalRow;
  },

  async saveSelfAssessment(id: string, text: string) {
    if (text.trim().length < 200) throw new Error("Self-assessment must be at least 200 characters");
    const { error } = await supabase
      .from("annual_appraisals")
      .update({ self_assessment: text.trim(), status: "AWAITING_MANAGER" })
      .eq("id", id);
    if (error) throw error;
  },

  async submitManager(input: { id: string; summary: string; recommended_pct: number; md_override: boolean; tier: AnnualTier | null }) {
    if (input.summary.trim().length < 100) throw new Error("Manager summary must be at least 100 characters");
    if (!Number.isFinite(input.recommended_pct) || input.recommended_pct < 0) throw new Error("Enter a valid increment %");
    if (input.tier && !input.md_override) {
      const t = TIER_META[input.tier];
      if (input.recommended_pct > t.max) {
        throw new Error(`Increment exceeds ${t.label} tier ceiling (${t.max}%). Enable MD override to proceed.`);
      }
    }
    const { error } = await supabase
      .from("annual_appraisals")
      .update({
        manager_summary: input.summary.trim(),
        recommended_pct: input.recommended_pct,
        md_override: input.md_override,
        status: "AWAITING_LEADER",
        manager_submitted_at: new Date().toISOString(),
      })
      .eq("id", input.id);
    if (error) throw error;
  },

  async approveLeader(id: string, finalPct: number) {
    if (!Number.isFinite(finalPct) || finalPct < 0) throw new Error("Enter a valid final %");
    const { error } = await supabase
      .from("annual_appraisals")
      .update({
        increment_pct_final: finalPct,
        status: "AWAITING_HR",
        leader_approved_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) throw error;
  },

  async recordHR(id: string, effectiveDate: string): Promise<AnnualAppraisalRow> {
    const { data, error } = await supabase.rpc("fn_apply_annual_increment", {
      _appraisal_id: id,
      _effective_date: effectiveDate,
    });
    if (error) throw error;
    return data as unknown as AnnualAppraisalRow;
  },

  async reject(id: string, reason: string) {
    const { error } = await supabase
      .from("annual_appraisals")
      .update({ status: "REJECTED", rejection_reason: reason })
      .eq("id", id);
    if (error) throw error;
  },
};
