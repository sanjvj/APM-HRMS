import { supabase } from "@/integrations/supabase/client";
import type { AppRole } from "@/types/domain";

export type MonthlyReviewStatus = "pending" | "submitted";

export interface MonthlyReviewRow {
  id: string;
  review_month: string;
  reviewee_id: string;
  reviewer_id: string;
  reviewee_tier: AppRole;
  results_score: number | null;
  skills_score: number | null;
  attitude_score: number | null;
  final_score: number | null;
  comments: string | null;
  status: MonthlyReviewStatus;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MonthlyReviewWithNames extends MonthlyReviewRow {
  reviewee_name: string;
  reviewee_code: string;
  reviewer_name: string;
  reviewer_code: string;
}

export const monthlyReviewsApi = {
  async list(month?: string): Promise<MonthlyReviewWithNames[]> {
    let q = supabase
      .from("monthly_reviews")
      .select(
        `id, review_month, reviewee_id, reviewer_id, reviewee_tier,
         results_score, skills_score, attitude_score, final_score,
         comments, status, submitted_at, created_at, updated_at,
         reviewee:employees!monthly_reviews_reviewee_id_fkey(first_name,last_name,employee_code),
         reviewer:employees!monthly_reviews_reviewer_id_fkey(first_name,last_name,employee_code)`,
      )
      .order("review_month", { ascending: false });
    if (month) q = q.eq("review_month", month);
    const { data, error } = await q;
    if (error) throw error;
    return (data ?? []).map((r) => {
      const reviewee = (r as { reviewee?: { first_name?: string; last_name?: string; employee_code?: string } }).reviewee;
      const reviewer = (r as { reviewer?: { first_name?: string; last_name?: string; employee_code?: string } }).reviewer;
      return {
        ...(r as unknown as MonthlyReviewRow),
        reviewee_name: [reviewee?.first_name, reviewee?.last_name].filter(Boolean).join(" ") || "—",
        reviewee_code: reviewee?.employee_code ?? "",
        reviewer_name: [reviewer?.first_name, reviewer?.last_name].filter(Boolean).join(" ") || "—",
        reviewer_code: reviewer?.employee_code ?? "",
      };
    });
  },

  async submit(input: {
    id: string;
    results_score: number;
    skills_score: number;
    attitude_score: number;
    comments: string;
  }): Promise<void> {
    const { results_score, skills_score, attitude_score, comments } = input;
    for (const v of [results_score, skills_score, attitude_score]) {
      if (!Number.isFinite(v) || v < 1 || v > 10) {
        throw new Error("Scores must be between 1 and 10");
      }
    }
    if (comments.length > 300) throw new Error("Comments must be 300 characters or fewer");
    const { error } = await supabase
      .from("monthly_reviews")
      .update({
        results_score,
        skills_score,
        attitude_score,
        comments: comments.trim() || null,
        status: "submitted",
      })
      .eq("id", input.id);
    if (error) throw error;
  },
};

// Weight helper — mirrors DB fn_monthly_weighted_score
export function weightProfile(tier: AppRole): { r: number; s: number; a: number } {
  if (tier === "MANAGER" || tier === "LEADER" || tier === "MD") return { r: 0.6, s: 0.25, a: 0.15 };
  return { r: 0.7, s: 0.2, a: 0.1 };
}

export function weightedFinal(tier: AppRole, r: number, s: number, a: number) {
  const w = weightProfile(tier);
  return Math.round((r * w.r + s * w.s + a * w.a) * 100) / 100;
}
