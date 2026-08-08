// Bonus Admin — Diwali-to-Diwali outlet bonus engine.
// Actions:
//   settings_get              -> outlet policy settings + config
//   settings_update           -> upsert policy settings (HR only)
//   cycle_list                -> all bonus cycles
//   cycle_upsert              -> create/update cycle (HR)
//   cycle_activate            -> activate cycle (HR)
//   cycle_lock                -> lock cycle (HR)
//   recalculate_all           -> recompute all employees for active cycle
//   recalculate_employee      -> recompute for one employee
//   list_calculations         -> paged list of bonus_calculations w/ employee, filters
//   my_bonus                  -> employee's own bonus + monthly breakdown
//   employee_bonus            -> single employee bonus + monthly breakdown (HR/mgr)
//   dashboard_stats           -> KPI + charts for bonus dashboard
//   payroll_dashboard_stats   -> KPI + charts for payroll dashboard
//   payout_release            -> mark bonus payout as released (HR)
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const HR_ROLES = new Set(["MD", "MANAGER"]);
const READ_ALL = new Set(["MD", "MANAGER", "HR"]);

const admin = () => createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function getAuth(req: Request) {
  const authz = req.headers.get("Authorization") ?? "";
  const jwt = authz.replace(/^Bearer\s+/i, "");
  if (!jwt) throw json({ error: "Unauthorized" }, 401);
  const db = admin();
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) throw json({ error: "Unauthorized" }, 401);
  const { data: roles } = await db.from("user_roles").select("role").eq("user_id", data.user.id);
  const roleNames = (roles ?? []).map((r) => r.role as string);
  const { data: emp } = await db
    .from("employees").select("id").or(`user_id.eq.${data.user.id},code_login_user_id.eq.${data.user.id}`).maybeSingle();
  return { user: data.user, roles: roleNames, employeeId: emp?.id as string | undefined };
}

function hasRole(roles: string[], set: Set<string>) {
  return roles.some((r) => set.has(r));
}

async function loadPolicy() {
  const keys = [
    "payroll.outlet.standard_days",
    "payroll.outlet.required_working_days",
    "payroll.outlet.paid_weekoffs",
    "payroll.outlet.bonus_min_days",
    "payroll.outlet.bonus_max_days",
    "payroll.outlet.bonus_divisor",
    "payroll.outlet.bonus_rounding",
    "payroll.outlet.auto_recalc",
  ];
  const { data } = await admin()
    .from("system_config").select("key,value").eq("scope", "GLOBAL").eq("is_active", true).in("key", keys);
  const out: Record<string, any> = {
    standard_days: 30, required_working_days: 26, paid_weekoffs: 4,
    bonus_min_days: 160, bonus_max_days: 300, bonus_divisor: 12,
    bonus_rounding: "HALF_UP_1DP", auto_recalc: true,
  };
  for (const r of data ?? []) {
    const k = (r.key as string).replace("payroll.outlet.", "");
    out[k] = r.value;
  }
  return out;
}

async function getEmployeeMonthlySalaryPaise(employeeId: string): Promise<number> {
  // Prefer employee_payroll_settings.ctc_paise if present; fall back to employees.ctc_paise
  const db = admin();
  const { data: eps } = await db.from("employee_payroll_settings").select("*").eq("employee_id", employeeId).maybeSingle();
  const cand = [
    (eps as any)?.monthly_ctc_paise,
    (eps as any)?.gross_paise,
    (eps as any)?.ctc_paise,
    (eps as any)?.monthly_salary_paise,
  ].find((v) => typeof v === "number" && v > 0);
  if (cand) return Number(cand);
  const { data: e } = await db.from("employees").select("id, ctc_paise, gross_paise, monthly_ctc_paise, monthly_salary_paise").eq("id", employeeId).maybeSingle();
  const c2 = [
    (e as any)?.monthly_ctc_paise,
    (e as any)?.monthly_salary_paise,
    (e as any)?.gross_paise,
    (e as any)?.ctc_paise,
  ].find((v) => typeof v === "number" && v > 0);
  return Number(c2 ?? 0);
}

function roundHalfUp1dp(n: number) {
  return Math.round(n * 10) / 10;
}

function computeEligibleMonths(approvedDays: number, maxDays: number) {
  const capped = Math.min(Math.max(0, approvedDays), maxDays);
  return roundHalfUp1dp(capped / 26);
}

function computeBonus(monthlySalary: number, eligibleMonths: number, divisor: number) {
  if (monthlySalary <= 0) return 0;
  const monthlyBonusValue = monthlySalary / divisor;
  const bonus = Math.floor(eligibleMonths * monthlyBonusValue);
  return Math.min(bonus, monthlySalary);
}

function statusFor(approvedDays: number, confirmed: boolean, policy: any, cycleEnded: boolean): string {
  if (!confirmed) return "NOT_ELIGIBLE";
  if (approvedDays >= policy.bonus_max_days) return cycleEnded ? "COMPLETED" : "MAX_ELIGIBLE";
  if (approvedDays >= policy.bonus_min_days) return cycleEnded ? "COMPLETED" : "ELIGIBLE";
  return cycleEnded ? "NOT_ELIGIBLE" : "IN_PROGRESS";
}

async function getActiveCycle() {
  const { data } = await admin().from("bonus_cycles").select("*").eq("status", "ACTIVE").order("cycle_end", { ascending: false }).limit(1).maybeSingle();
  return data;
}

async function getCycle(cycleId?: string) {
  if (!cycleId) return getActiveCycle();
  const { data } = await admin().from("bonus_cycles").select("*").eq("id", cycleId).maybeSingle();
  return data;
}

async function approvedWorkingDaysInCycle(employeeId: string, cycleStart: string, cycleEnd: string) {
  // Uses v_monthly_attendance_counters, filtered by cycle range (whole months touched)
  const db = admin();
  const s = new Date(cycleStart);
  const e = new Date(cycleEnd);
  const startY = s.getUTCFullYear(), startM = s.getUTCMonth() + 1;
  const endY = e.getUTCFullYear(), endM = e.getUTCMonth() + 1;
  const { data } = await db
    .from("v_monthly_attendance_counters")
    .select("year,month,approved_working_days,extra_working_days")
    .eq("employee_id", employeeId);
  let approved = 0, extra = 0;
  const monthly: Array<{ year: number; month: number; approved: number; extra: number }> = [];
  for (const r of data ?? []) {
    const y = r.year as number, m = r.month as number;
    const inRange = (y > startY || (y === startY && m >= startM)) && (y < endY || (y === endY && m <= endM));
    if (!inRange) continue;
    approved += Number(r.approved_working_days ?? 0);
    extra += Number(r.extra_working_days ?? 0);
    monthly.push({ year: y, month: m, approved: Number(r.approved_working_days ?? 0), extra: Number(r.extra_working_days ?? 0) });
  }
  return { approved, extra, monthly };
}

async function isConfirmed(employeeId: string) {
  const { data } = await admin()
    .from("employees").select("confirmation_date, lifecycle_stage, employment_status").eq("id", employeeId).maybeSingle();
  if (!data) return false;
  const conf = (data as any).confirmation_date;
  if (conf && new Date(conf) <= new Date()) return true;
  const stg = (data as any).lifecycle_stage;
  return stg === "ACTIVE" || stg === "CONFIRMED";
}

async function computeForEmployee(cycle: any, employeeId: string, policy: any) {
  const salary = await getEmployeeMonthlySalaryPaise(employeeId);
  const { approved, extra } = await approvedWorkingDaysInCycle(employeeId, cycle.cycle_start, cycle.cycle_end);
  const confirmed = await isConfirmed(employeeId);
  const eligibleMonths = computeEligibleMonths(approved, policy.bonus_max_days);
  const monthlyBonusValue = Math.floor(salary / policy.bonus_divisor);
  const cycleEnded = new Date(cycle.cycle_end) < new Date();
  const status = statusFor(approved, confirmed, policy, cycleEnded);
  const finalBonus = (confirmed && approved >= policy.bonus_min_days) ? computeBonus(salary, eligibleMonths, policy.bonus_divisor) : 0;
  return {
    cycle_id: cycle.id,
    employee_id: employeeId,
    approved_working_days: approved,
    extra_working_days: extra,
    monthly_salary_paise: salary,
    monthly_bonus_value_paise: monthlyBonusValue,
    eligible_months: eligibleMonths,
    final_bonus_paise: finalBonus,
    status,
    confirmed,
    dirty: false,
    recalculated_at: new Date().toISOString(),
  };
}

async function upsertCalc(row: any) {
  const db = admin();
  const { error } = await db.from("bonus_calculations").upsert(row, { onConflict: "cycle_id,employee_id" });
  if (error) throw error;
}

async function auditLog(actor: string | undefined, action: string, entity: string, entity_id: string | null, before: any, after: any, reason?: string) {
  await admin().from("payroll_audit_log").insert({
    actor: actor ?? null, action, entity, entity_id, before_data: before ?? null, after_data: after ?? null, reason: reason ?? null,
  });
}

// ------------------------ Router ------------------------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const auth = await getAuth(req);
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "");
    const db = admin();

    switch (action) {
      case "settings_get": {
        const policy = await loadPolicy();
        return json({ data: policy });
      }
      case "settings_update": {
        if (!hasRole(auth.roles, HR_ROLES)) return json({ error: "Forbidden" }, 403);
        const patch = body?.patch ?? {};
        const rows = Object.entries(patch).map(([k, v]) => ({
          scope: "GLOBAL", scope_id: null, key: `payroll.outlet.${k}`, value: v, is_active: true,
        }));
        for (const r of rows) {
          await db.from("system_config").upsert(r as any, { onConflict: "scope,scope_id,key" });
        }
        await auditLog(auth.user.id, "SETTINGS_UPDATE", "system_config", null, null, patch);
        return json({ data: await loadPolicy() });
      }
      case "cycle_list": {
        const { data } = await db.from("bonus_cycles").select("*").order("cycle_end", { ascending: false });
        return json({ data });
      }
      case "cycle_upsert": {
        if (!hasRole(auth.roles, HR_ROLES)) return json({ error: "Forbidden" }, 403);
        const p = body?.payload ?? {};
        if (!p.name || !p.diwali_date || !p.cycle_start || !p.cycle_end) return json({ error: "Missing fields" }, 400);
        const row = {
          id: p.id ?? undefined,
          name: p.name, diwali_date: p.diwali_date,
          cycle_start: p.cycle_start, cycle_end: p.cycle_end,
          status: p.status ?? "UPCOMING", notes: p.notes ?? null,
        };
        const { data, error } = await db.from("bonus_cycles").upsert(row).select("*").single();
        if (error) return json({ error: error.message }, 400);
        await auditLog(auth.user.id, "CYCLE_UPSERT", "bonus_cycles", data.id, null, data);
        return json({ data });
      }
      case "cycle_activate": {
        if (!hasRole(auth.roles, HR_ROLES)) return json({ error: "Forbidden" }, 403);
        const id = body?.cycle_id;
        if (!id) return json({ error: "cycle_id required" }, 400);
        await db.from("bonus_cycles").update({ status: "PAST" }).eq("status", "ACTIVE");
        const { data, error } = await db.from("bonus_cycles").update({ status: "ACTIVE" }).eq("id", id).select("*").single();
        if (error) return json({ error: error.message }, 400);
        await auditLog(auth.user.id, "CYCLE_ACTIVATE", "bonus_cycles", id, null, data);
        return json({ data });
      }
      case "cycle_lock": {
        if (!hasRole(auth.roles, HR_ROLES)) return json({ error: "Forbidden" }, 403);
        const id = body?.cycle_id;
        const { data, error } = await db.from("bonus_cycles").update({ status: "LOCKED", locked_at: new Date().toISOString() }).eq("id", id).select("*").single();
        if (error) return json({ error: error.message }, 400);
        await auditLog(auth.user.id, "CYCLE_LOCK", "bonus_cycles", id, null, data);
        return json({ data });
      }
      case "recalculate_all": {
        if (!hasRole(auth.roles, HR_ROLES)) return json({ error: "Forbidden" }, 403);
        const cycle = await getCycle(body?.cycle_id);
        if (!cycle) return json({ error: "No active cycle" }, 400);
        const policy = await loadPolicy();
        const { data: emps } = await db.from("employees").select("id").eq("is_deleted", false);
        let count = 0;
        for (const e of emps ?? []) {
          const row = await computeForEmployee(cycle, e.id as string, policy);
          await upsertCalc(row);
          count++;
        }
        await auditLog(auth.user.id, "BONUS_RECALC_ALL", "bonus_calculations", cycle.id, null, { count });
        return json({ data: { count } });
      }
      case "recalculate_employee": {
        const empId = body?.employee_id;
        if (!empId) return json({ error: "employee_id required" }, 400);
        if (!hasRole(auth.roles, HR_ROLES) && auth.employeeId !== empId) {
          return json({ error: "Forbidden" }, 403);
        }
        const cycle = await getCycle(body?.cycle_id);
        if (!cycle) return json({ error: "No active cycle" }, 400);
        const policy = await loadPolicy();
        const row = await computeForEmployee(cycle, empId, policy);
        await upsertCalc(row);
        return json({ data: row });
      }
      case "list_calculations": {
        if (!hasRole(auth.roles, READ_ALL)) return json({ error: "Forbidden" }, 403);
        const cycle = await getCycle(body?.cycle_id);
        if (!cycle) return json({ data: [] });
        const { data } = await db
          .from("bonus_calculations")
          .select("*, employees:employee_id (id, employee_code, first_name, last_name, business_function_id, location_id, designation)")
          .eq("cycle_id", cycle.id)
          .order("final_bonus_paise", { ascending: false });
        return json({ data, cycle });
      }
      case "my_bonus":
      case "employee_bonus": {
        const empId = action === "my_bonus" ? auth.employeeId : (body?.employee_id ?? auth.employeeId);
        if (!empId) return json({ error: "No employee context" }, 400);
        if (action === "employee_bonus" && empId !== auth.employeeId && !hasRole(auth.roles, READ_ALL)) {
          return json({ error: "Forbidden" }, 403);
        }
        const cycle = await getCycle(body?.cycle_id);
        if (!cycle) return json({ data: null });
        const policy = await loadPolicy();
        const { data: existing } = await db.from("bonus_calculations").select("*").eq("cycle_id", cycle.id).eq("employee_id", empId).maybeSingle();
        let calc = existing;
        if (!calc) {
          const row = await computeForEmployee(cycle, empId, policy);
          await upsertCalc(row);
          calc = row as any;
        }
        const { monthly } = await approvedWorkingDaysInCycle(empId, cycle.cycle_start, cycle.cycle_end);
        const monthlyBonusValue = calc?.monthly_bonus_value_paise ?? 0;
        const monthlyBreakdown = monthly.map((m) => ({
          year: m.year, month: m.month,
          approved_days: m.approved, extra_days: m.extra,
          attendance_pct: m.approved > 0 ? Math.round((m.approved / policy.required_working_days) * 100) : 0,
          eligible_month: roundHalfUp1dp(m.approved / 26),
          bonus_earned_paise: Math.floor(roundHalfUp1dp(m.approved / 26) * monthlyBonusValue),
        }));
        // Remaining
        const remainingDays = Math.max(0, policy.bonus_min_days - (calc?.approved_working_days ?? 0));
        const eligibilityPct = Math.min(100, Math.round(((calc?.approved_working_days ?? 0) / policy.bonus_max_days) * 100));
        return json({ data: { cycle, policy, calculation: calc, monthly: monthlyBreakdown, remaining_days: remainingDays, eligibility_pct: eligibilityPct } });
      }
      case "dashboard_stats": {
        if (!hasRole(auth.roles, READ_ALL)) return json({ error: "Forbidden" }, 403);
        const cycle = await getCycle(body?.cycle_id);
        if (!cycle) return json({ data: { cycle: null } });
        const { data: calcs } = await db.from("bonus_calculations").select("*").eq("cycle_id", cycle.id);
        const rows = calcs ?? [];
        const eligible = rows.filter((r: any) => r.final_bonus_paise > 0);
        const notEligible = rows.filter((r: any) => r.final_bonus_paise === 0);
        const near = rows.filter((r: any) => r.status === "IN_PROGRESS" && r.approved_working_days >= 140 && r.approved_working_days < 160);
        const maxEligible = rows.filter((r: any) => r.approved_working_days >= 300);
        const totalPayable = eligible.reduce((a: number, r: any) => a + Number(r.final_bonus_paise), 0);
        const bonuses = eligible.map((r: any) => Number(r.final_bonus_paise));
        const avg = bonuses.length ? Math.floor(bonuses.reduce((a, b) => a + b, 0) / bonuses.length) : 0;
        const lowest = bonuses.length ? Math.min(...bonuses) : 0;
        const highest = bonuses.length ? Math.max(...bonuses) : 0;
        const avgWorking = rows.length ? Math.round(rows.reduce((a: number, r: any) => a + Number(r.approved_working_days), 0) / rows.length) : 0;
        const avgMonths = rows.length ? Number((rows.reduce((a: number, r: any) => a + Number(r.eligible_months), 0) / rows.length).toFixed(1)) : 0;
        const avgMonthlyBonus = rows.length ? Math.floor(rows.reduce((a: number, r: any) => a + Number(r.monthly_bonus_value_paise), 0) / rows.length) : 0;
        // Distribution buckets
        const buckets = [0, 5000_00, 10000_00, 20000_00, 30000_00, 50000_00, 100000_00, Infinity];
        const bucketLabels = ["0-5K", "5-10K", "10-20K", "20-30K", "30-50K", "50K-1L", "1L+"];
        const dist = bucketLabels.map((label, i) => ({
          label,
          count: rows.filter((r: any) => r.final_bonus_paise >= buckets[i] && r.final_bonus_paise < buckets[i + 1]).length,
        }));
        // Working days histogram
        const wdBuckets = [0, 40, 80, 120, 160, 200, 240, 300, Infinity];
        const wdLabels = ["0-40", "40-80", "80-120", "120-160", "160-200", "200-240", "240-300", "300+"];
        const wdHist = wdLabels.map((label, i) => ({
          label, count: rows.filter((r: any) => r.approved_working_days >= wdBuckets[i] && r.approved_working_days < wdBuckets[i + 1]).length,
        }));
        // Top 10
        const top10 = [...rows].sort((a: any, b: any) => Number(b.final_bonus_paise) - Number(a.final_bonus_paise)).slice(0, 10);
        // Enrich top10 with names
        const empIds = top10.map((r: any) => r.employee_id);
        const { data: eList } = await db.from("employees").select("id,employee_code,first_name,last_name").in("id", empIds);
        const eMap = Object.fromEntries((eList ?? []).map((e) => [e.id, e]));
        const top10Enriched = top10.map((r: any) => ({ ...r, employee: eMap[r.employee_id] ?? null }));

        return json({
          data: {
            cycle,
            kpis: {
              eligible: eligible.length,
              not_eligible: notEligible.length,
              near_eligibility: near.length,
              max_eligible: maxEligible.length,
              total_payable_paise: totalPayable,
              avg_bonus_paise: avg,
              lowest_bonus_paise: lowest,
              highest_bonus_paise: highest,
              avg_working_days: avgWorking,
              avg_eligible_months: avgMonths,
              avg_monthly_bonus_paise: avgMonthlyBonus,
              total_calculated: rows.length,
            },
            distribution: dist,
            working_days_histogram: wdHist,
            eligibility_funnel: [
              { stage: "Total", value: rows.length },
              { stage: "Confirmed", value: rows.filter((r: any) => r.confirmed).length },
              { stage: ">=160 days", value: rows.filter((r: any) => r.approved_working_days >= 160).length },
              { stage: "Eligible", value: eligible.length },
              { stage: "Max Eligible", value: maxEligible.length },
            ],
            top_10: top10Enriched,
          },
        });
      }
      case "payroll_dashboard_stats": {
        if (!hasRole(auth.roles, READ_ALL)) return json({ error: "Forbidden" }, 403);
        const now = new Date();
        const y = body?.year ?? now.getFullYear();
        const m = body?.month ?? (now.getMonth() + 1);
        const from = `${y}-${String(m).padStart(2, "0")}-01`;
        const lastDay = new Date(y, m, 0).getDate();
        const to = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

        const [emps, weekoff, payrolls, addWages] = await Promise.all([
          db.from("employees").select("id").eq("is_deleted", false),
          db.from("weekoff_work_requests").select("id,status,employee_id,work_date").gte("work_date", from).lte("work_date", to),
          db.from("payroll_records").select("id,employee_id,gross_paise,net_paise,period_year,period_month").eq("period_year", y).eq("period_month", m),
          db.from("payroll_additional_wages").select("*").eq("period_year", y).eq("period_month", m),
        ]);
        const wr = weekoff.data ?? [];
        const pr = payrolls.data ?? [];
        const aw = addWages.data ?? [];
        const totalEmployees = (emps.data ?? []).length;
        const uniqueWeekoffEmps = new Set(wr.filter((w: any) => w.status === "APPROVED").map((w: any) => w.employee_id)).size;
        const pending = wr.filter((w: any) => w.status === "PENDING").length;
        const approved = wr.filter((w: any) => w.status === "APPROVED").length;
        const rejected = wr.filter((w: any) => w.status === "REJECTED").length;
        const monthlyPayroll = pr.reduce((a: number, p: any) => a + Number(p.gross_paise ?? 0), 0);
        const additionalWage = aw.reduce((a: number, r: any) => a + Number(r.amount_paise ?? 0), 0);
        const salaries = pr.map((p: any) => Number(p.gross_paise ?? 0)).filter((n: number) => n > 0);
        const avg = salaries.length ? Math.floor(salaries.reduce((a, b) => a + b, 0) / salaries.length) : 0;
        const highest = salaries.length ? Math.max(...salaries) : 0;
        const lowest = salaries.length ? Math.min(...salaries) : 0;
        // Trend – 6 months
        const trend: Array<{ label: string; payroll: number; additional: number }> = [];
        for (let i = 5; i >= 0; i--) {
          const d = new Date(y, m - 1 - i, 1);
          const yy = d.getFullYear(), mm = d.getMonth() + 1;
          const [pp, ww] = await Promise.all([
            db.from("payroll_records").select("gross_paise").eq("period_year", yy).eq("period_month", mm),
            db.from("payroll_additional_wages").select("amount_paise").eq("period_year", yy).eq("period_month", mm),
          ]);
          trend.push({
            label: `${d.toLocaleString("en", { month: "short" })} ${String(yy).slice(2)}`,
            payroll: (pp.data ?? []).reduce((a: number, x: any) => a + Number(x.gross_paise ?? 0), 0),
            additional: (ww.data ?? []).reduce((a: number, x: any) => a + Number(x.amount_paise ?? 0), 0),
          });
        }
        return json({
          data: {
            period: { year: y, month: m },
            kpis: {
              total_employees: totalEmployees,
              weekoff_employees: uniqueWeekoffEmps,
              additional_wage_paid_paise: additionalWage,
              pending_approvals: pending,
              approved_requests: approved,
              rejected_requests: rejected,
              monthly_payroll_paise: monthlyPayroll,
              avg_salary_paise: avg,
              highest_salary_paise: highest,
              lowest_salary_paise: lowest,
            },
            trend,
          },
        });
      }
      case "payout_release": {
        if (!hasRole(auth.roles, HR_ROLES)) return json({ error: "Forbidden" }, 403);
        const { employee_id, cycle_id, amount_paise, notes } = body ?? {};
        if (!employee_id || !cycle_id || !amount_paise) return json({ error: "Missing fields" }, 400);
        const { data, error } = await db.from("bonus_payouts").insert({
          employee_id, cycle_id, amount_paise, released_by: auth.user.id, notes: notes ?? null,
        }).select("*").single();
        if (error) return json({ error: error.message }, 400);
        await db.from("notifications").insert({
          recipient_user_id: (await db.from("employees").select("user_id").eq("id", employee_id).maybeSingle()).data?.user_id,
          category: "BONUS", title: "Bonus released", body: `₹${(amount_paise / 100).toFixed(2)} bonus released.`, link: "/finance/bonus/me",
        }).select();
        await auditLog(auth.user.id, "BONUS_PAYOUT", "bonus_payouts", data.id, null, data);
        return json({ data });
      }
      default:
        return json({ error: `Unknown action: ${action}` }, 400);
    }
  } catch (e: any) {
    if (e instanceof Response) return e;
    console.error("bonus-admin", e);
    return json({ error: e?.message ?? "Internal error" }, 500);
  }
});
