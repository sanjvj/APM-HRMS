// Duty-roster deadline settlement.
// Runs on a schedule (hourly) or can be triggered manually by MD/HR.
// For every roster period whose level deadline + grace window has elapsed, it
// writes the on-time / late points into the append-only points_ledger, applies
// streak bonuses, and notifies the level above when someone missed a deadline.
import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

type Level = "LEADER" | "MANAGER" | "SUPERVISOR" | "INDIVIDUAL";

const LEVELS: { level: Level; deadlineCol: string; roles: string[] }[] = [
  { level: "LEADER", deadlineCol: "leader_deadline", roles: ["LEADER"] },
  { level: "MANAGER", deadlineCol: "manager_deadline", roles: ["MANAGER"] },
  { level: "SUPERVISOR", deadlineCol: "supervisor_deadline", roles: ["SUPERVISOR"] },
  { level: "INDIVIDUAL", deadlineCol: "individual_deadline", roles: ["SUPERVISOR", "IC"] },
];

interface Cfg {
  points_ontime: number;
  points_late: number;
  streak_months: number;
  streak_bonus: number;
}

const DEFAULT_CFG: Cfg = { points_ontime: 10, points_late: -15, streak_months: 3, streak_bonus: 5 };

function monthISO(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}
function addMonths(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return monthISO(d);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json({ error: "Server not configured" }, 500);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Config
  const { data: cfgRow } = await admin
    .from("system_config")
    .select("value")
    .eq("scope", "GLOBAL")
    .eq("key", "roster.deadlines")
    .maybeSingle();
  const cfg: Cfg = { ...DEFAULT_CFG, ...((cfgRow?.value ?? {}) as Partial<Cfg>) };

  // Make sure this month's and next month's periods exist.
  const thisMonth = monthISO(new Date());
  for (const m of [thisMonth, addMonths(thisMonth, 1)]) {
    await admin.rpc("get_or_create_roster_period", { p_month: m });
  }

  const now = Date.now();
  const { data: periods, error: perErr } = await admin
    .from("roster_periods")
    .select("*")
    .lte("month", addMonths(thisMonth, 1));
  if (perErr) return json({ error: perErr.message }, 500);

  const settled: Record<string, number> = {};
  const notified: string[] = [];

  for (const period of periods ?? []) {
    const graceMs = (period.grace_hours ?? 6) * 3600_000;
    const already: string[] = period.settled_levels ?? [];
    const newlySettled: string[] = [];

    for (const { level, deadlineCol, roles } of LEVELS) {
      if (already.includes(level)) continue;
      const deadline = new Date(period[deadlineCol] as string).getTime();
      if (now < deadline + graceMs) continue;

      const { data: people } = await admin
        .from("employees")
        .select("id, user_id, first_name, last_name, employee_code, reporting_manager_id, intended_role")
        .in("intended_role", roles)
        .eq("is_deleted", false)
        .eq("status", "ACTIVE");

      for (const emp of people ?? []) {
        const { data: pending } = await admin.rpc("roster_pending_for", {
          p_employee: emp.id,
          p_month: period.month,
        });
        const p = (pending ?? {}) as Record<string, unknown>;

        let applicable: boolean;
        let complete: boolean;
        if (level === "INDIVIDUAL") {
          applicable = Boolean(p.needs_leaves);
          complete = Boolean(p.leaves_submitted);
        } else {
          applicable = Number(p.total_reports ?? 0) > 0;
          complete = Number(p.missing_reports ?? 0) === 0;
        }
        if (!applicable) continue;

        const source = `ROSTER_${level}_${complete ? "ONTIME" : "LATE"}`;
        const delta = complete ? cfg.points_ontime : cfg.points_late;
        const reason = complete
          ? `Duty roster completed on time (${level.toLowerCase()} level)`
          : `Duty roster deadline missed (${level.toLowerCase()} level)`;

        const { error: insErr } = await admin.from("points_ledger").insert({
          employee_id: emp.id,
          period_month: period.month,
          delta,
          reason,
          source,
        });
        if (insErr && insErr.code !== "23505") continue;
        if (!insErr) settled[source] = (settled[source] ?? 0) + 1;

        if (complete) {
          // Streak bonus: N consecutive on-time months at this level.
          const months: string[] = [];
          for (let i = 1; i < cfg.streak_months; i++) months.push(addMonths(period.month, -i));
          if (months.length > 0) {
            const { count } = await admin
              .from("points_ledger")
              .select("id", { count: "exact", head: true })
              .eq("employee_id", emp.id)
              .eq("source", `ROSTER_${level}_ONTIME`)
              .in("period_month", months);
            if ((count ?? 0) >= months.length) {
              await admin.from("points_ledger").insert({
                employee_id: emp.id,
                period_month: period.month,
                delta: cfg.streak_bonus,
                reason: `${cfg.streak_months}-month on-time roster streak`,
                source: "ROSTER_STREAK",
              });
            }
          }
        } else if (emp.reporting_manager_id) {
          // Escalate: notify the person one level above so the gap gets covered.
          const { data: boss } = await admin
            .from("employees")
            .select("user_id")
            .eq("id", emp.reporting_manager_id)
            .maybeSingle();
          if (boss?.user_id) {
            await admin.from("notifications").insert({
              recipient_user_id: boss.user_id,
              category: "DUTY_ROSTER",
              title: "Roster deadline missed",
              body: `${emp.first_name ?? ""} ${emp.last_name ?? ""} (${emp.employee_code}) missed the ${period.month} duty roster deadline. ${
                level === "INDIVIDUAL"
                  ? "Leave days were not submitted."
                  : `${p.missing_reports} team member(s) still have no shift timings.`
              }`,
              link: "/duty-roster",
            });
            notified.push(emp.id);
          }
        }
      }

      newlySettled.push(level);
    }

    if (newlySettled.length > 0) {
      await admin
        .from("roster_periods")
        .update({ settled_levels: [...already, ...newlySettled] })
        .eq("id", period.id);
    }
  }

  return json({ data: { settled, escalations: notified.length } });
});
