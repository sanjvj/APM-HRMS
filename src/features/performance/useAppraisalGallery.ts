import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEmployees } from "@/features/employees/hooks";
import type { Employee } from "@/types/domain";

export type AppraisalTier = "PLATINUM" | "GOLD" | "SILVER" | "BRONZE" | "NEEDS_IMPROVEMENT";

export interface BadgeCatalogEntry {
  code: string;
  name: string;
  unlockRule: string;
  description: string;
  sortOrder: number;
}

export interface AppraisalSettings {
  hikeBudgetPctDefault: number;
  minScoreFullUnlock: number;
  mdChairmanExempt: boolean;
  directiveBanner: string;
}

export interface AppraisalCard {
  employeeId: string;
  name: string;
  code: string;
  designation: string;
  initials: string;
  intendedRole: string | null;
  employmentType: string;
  tier: AppraisalTier;
  overallPct: number;
  kraPct: number;
  skillsPct: number;
  attitudePct: number;
  annualIncrementPaise: number;
  monthlyIncrementPaise: number;
  points: number;
  earnedBadgeCodes: string[];
  badgesEarned: number;
  badgesTotal: number;
  basePaise: number;
  hikeBudgetPct: number;
  minScoreFullUnlock: number;
  hikeBudgetPaise: number;
  isExempt: boolean;
  exemptReason?: string;
  isUnrated: boolean;
}

const TIER_ORDER: AppraisalTier[] = ["PLATINUM", "GOLD", "SILVER", "BRONZE", "NEEDS_IMPROVEMENT"];

const TIER_NEXT_THRESHOLD: Record<AppraisalTier, number> = {
  PLATINUM: 100,
  GOLD: 90,
  SILVER: 75,
  BRONZE: 60,
  NEEDS_IMPROVEMENT: 45,
};

export function tierFromPct(pct: number): AppraisalTier {
  if (pct >= 90) return "PLATINUM";
  if (pct >= 75) return "GOLD";
  if (pct >= 60) return "SILVER";
  if (pct >= 45) return "BRONZE";
  return "NEEDS_IMPROVEMENT";
}

export function tierLabel(t: AppraisalTier): string {
  return {
    PLATINUM: "Platinum",
    GOLD: "Gold",
    SILVER: "Silver",
    BRONZE: "Bronze",
    NEEDS_IMPROVEMENT: "Needs Improvement",
  }[t];
}

export function tierTitle(t: AppraisalTier): string {
  return {
    PLATINUM: "Maestro",
    GOLD: "Connoisseur",
    SILVER: "Artisan",
    BRONZE: "Apprentice",
    NEEDS_IMPROVEMENT: "Initiate",
  }[t];
}

export function nextTierOf(t: AppraisalTier): AppraisalTier {
  const idx = TIER_ORDER.indexOf(t);
  return idx <= 0 ? t : TIER_ORDER[idx - 1];
}

export function tierNext(t: AppraisalTier): number {
  return TIER_NEXT_THRESHOLD[t];
}

export function calcIncrementPaise(
  score: number,
  basePaise: number,
  budgetPct: number,
  minFull: number,
): number {
  if (score <= 0 || basePaise <= 0 || budgetPct <= 0) return 0;
  const utilization = Math.min(1, minFull > 0 ? score / minFull : 0);
  return Math.floor(basePaise * (budgetPct / 100) * utilization);
}

function initialsOf(e: Employee): string {
  const a = (e.first_name ?? "").trim();
  const b = (e.last_name ?? "").trim();
  return ((a[0] ?? "") + (b[0] ?? "") || (e.employee_code?.slice(-2) ?? "?")).toUpperCase();
}

function isMdOrChairman(role: string | null): boolean {
  const r = (role ?? "").toUpperCase();
  return r === "MD" || r === "CHAIRMAN" || r === "MANAGING_DIRECTOR";
}

function computeExemption(
  e: Employee,
  stateExempt: boolean,
  stateReason: string | null,
  mdChairmanExempt: boolean,
): { exempt: boolean; reason?: string } {
  if (stateExempt) return { exempt: true, reason: stateReason ?? "Marked exempt" };
  if (e.lifecycle_stage && e.lifecycle_stage !== "ACTIVE")
    return { exempt: true, reason: "Not active" };
  if (mdChairmanExempt && isMdOrChairman(e.intended_role))
    return { exempt: true, reason: "MD / Chairman" };
  const doj = e.date_of_joining ? new Date(e.date_of_joining) : null;
  if (doj) {
    const days = (Date.now() - doj.getTime()) / 86_400_000;
    if (days < 90) return { exempt: true, reason: "Tenure < 90 days" };
  }
  return { exempt: false };
}

async function fetchSettings(): Promise<AppraisalSettings> {
  const { data, error } = await supabase
    .from("appraisal_settings")
    .select("hike_budget_pct_default,min_score_full_unlock,md_chairman_exempt,directive_banner")
    .maybeSingle();
  if (error) throw error;
  return {
    hikeBudgetPctDefault: Number(data?.hike_budget_pct_default ?? 0),
    minScoreFullUnlock: Number(data?.min_score_full_unlock ?? 90),
    mdChairmanExempt: data?.md_chairman_exempt ?? true,
    directiveBanner:
      data?.directive_banner ??
      "MD & Chairman are exempt from the increment template (profit, not salary).",
  };
}

async function fetchState() {
  const { data, error } = await supabase
    .from("employee_appraisal_state")
    .select(
      "employee_id,overall_score,kra_score,skills_score,attitude_score,hike_budget_pct,exempt_flag,exempt_reason",
    );
  if (error) throw error;
  return data ?? [];
}

async function fetchBadgeCatalog(): Promise<BadgeCatalogEntry[]> {
  const { data, error } = await supabase
    .from("appraisal_badges")
    .select("code,name,description,unlock_rule,sort_order")
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    code: r.code,
    name: r.name,
    description: r.description ?? "",
    unlockRule: r.unlock_rule ?? "",
    sortOrder: r.sort_order ?? 0,
  }));
}

async function fetchEarnedBadges() {
  const { data, error } = await supabase
    .from("employee_appraisal_badges")
    .select("employee_id,badge_code");
  if (error) throw error;
  return data ?? [];
}

export function useAppraisalSettings() {
  return useQuery({ queryKey: ["appraisal", "settings"], queryFn: fetchSettings });
}

export function useAppraisalBadgeCatalog() {
  return useQuery({ queryKey: ["appraisal", "badges", "catalog"], queryFn: fetchBadgeCatalog });
}

export function useAppraisalGallery() {
  const empQ = useEmployees({});
  const settingsQ = useAppraisalSettings();
  const catalogQ = useAppraisalBadgeCatalog();

  const stateQ = useQuery({ queryKey: ["appraisal", "state"], queryFn: fetchState });
  const earnedQ = useQuery({ queryKey: ["appraisal", "earned"], queryFn: fetchEarnedBadges });

  const settings = settingsQ.data;
  const catalog = catalogQ.data ?? [];

  const stateByEmp = useMemo(() => {
    const m = new Map<string, {
      overall: number; kra: number; skills: number; attitude: number;
      hikeBudgetPct: number | null; exempt: boolean; reason: string | null;
    }>();
    for (const r of stateQ.data ?? []) {
      m.set(r.employee_id, {
        overall: Number(r.overall_score ?? 0),
        kra: Number(r.kra_score ?? 0),
        skills: Number(r.skills_score ?? 0),
        attitude: Number(r.attitude_score ?? 0),
        hikeBudgetPct: r.hike_budget_pct == null ? null : Number(r.hike_budget_pct),
        exempt: !!r.exempt_flag,
        reason: r.exempt_reason ?? null,
      });
    }
    return m;
  }, [stateQ.data]);

  const earnedByEmp = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const row of earnedQ.data ?? []) {
      const arr = m.get(row.employee_id) ?? [];
      arr.push(row.badge_code);
      m.set(row.employee_id, arr);
    }
    return m;
  }, [earnedQ.data]);

  const cards = useMemo<AppraisalCard[]>(() => {
    if (!settings) return [];
    const totalBadges = catalog.length || 0;
    const list = (empQ.data ?? []).filter((e) => !e.is_deleted);
    return list.map((e) => {
      const st = stateByEmp.get(e.id);
      const overall = st?.overall ?? 0;
      const kra = st?.kra ?? 0;
      const skills = st?.skills ?? 0;
      const attitude = st?.attitude ?? 0;
      const budgetPct = st?.hikeBudgetPct ?? settings.hikeBudgetPctDefault;
      const ex = computeExemption(e, st?.exempt ?? false, st?.reason ?? null, settings.mdChairmanExempt);
      const base = e.ctc_paise ?? 0;
      const annual = ex.exempt ? 0 : calcIncrementPaise(overall, base, budgetPct, settings.minScoreFullUnlock);
      const monthly = Math.round(annual / 12);
      const earnedCodes = earnedByEmp.get(e.id) ?? [];
      const hikeBudgetPaise = Math.round(base * (budgetPct / 100));
      return {
        employeeId: e.id,
        name: `${e.first_name ?? ""} ${e.last_name ?? ""}`.trim() || e.employee_code,
        code: e.employee_code,
        designation: e.designation ?? "—",
        initials: initialsOf(e),
        intendedRole: e.intended_role,
        employmentType: e.employment_type,
        tier: tierFromPct(overall),
        overallPct: Math.round(overall * 10) / 10,
        kraPct: Math.round(kra * 10) / 10,
        skillsPct: Math.round(skills * 10) / 10,
        attitudePct: Math.round(attitude * 10) / 10,
        annualIncrementPaise: annual,
        monthlyIncrementPaise: monthly,
        points: Math.round(overall * 10),
        earnedBadgeCodes: earnedCodes,
        badgesEarned: earnedCodes.length,
        badgesTotal: totalBadges,
        basePaise: base,
        hikeBudgetPct: budgetPct,
        minScoreFullUnlock: settings.minScoreFullUnlock,
        hikeBudgetPaise,
        isExempt: ex.exempt,
        exemptReason: ex.reason,
        isUnrated: !st || overall <= 0,
      };
    });
  }, [empQ.data, stateByEmp, earnedByEmp, settings, catalog]);

  return {
    cards,
    catalog,
    settings,
    isLoading:
      empQ.isLoading || settingsQ.isLoading || catalogQ.isLoading || stateQ.isLoading || earnedQ.isLoading,
    isError: empQ.isError || settingsQ.isError || catalogQ.isError || stateQ.isError || earnedQ.isError,
    error: empQ.error ?? settingsQ.error ?? catalogQ.error ?? stateQ.error ?? earnedQ.error,
  };
}

export function cardTierLabel(c: AppraisalCard): string {
  if (c.isExempt) return "Exempt";
  if (c.isUnrated) return "Pending Review";
  return tierLabel(c.tier);
}

export function cardTierTitle(c: AppraisalCard): string {
  if (c.isExempt) return "Exempt";
  if (c.isUnrated) return "Awaiting Review";
  return tierTitle(c.tier);
}

export type AppraisalGroupKey = AppraisalTier | "PENDING_REVIEW" | "EXEMPT";

export function groupByTier(
  cards: AppraisalCard[],
): Array<{ key: AppraisalGroupKey; label: string; items: AppraisalCard[] }> {
  const pending: AppraisalCard[] = [];
  const exempt: AppraisalCard[] = [];
  const byTier = new Map<AppraisalTier, AppraisalCard[]>();
  for (const t of TIER_ORDER) byTier.set(t, []);
  for (const c of cards) {
    if (c.isExempt) exempt.push(c);
    else if (c.isUnrated) pending.push(c);
    else byTier.get(c.tier)!.push(c);
  }
  const groups: Array<{ key: AppraisalGroupKey; label: string; items: AppraisalCard[] }> = [];
  if (pending.length) groups.push({ key: "PENDING_REVIEW", label: "Pending Review", items: pending });
  for (const t of TIER_ORDER) {
    const items = byTier.get(t) ?? [];
    if (items.length) groups.push({ key: t, label: tierLabel(t), items });
  }
  if (exempt.length) groups.push({ key: "EXEMPT", label: "Exempt", items: exempt });
  return groups;
}
