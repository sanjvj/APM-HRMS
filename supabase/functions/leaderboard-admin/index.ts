// Leaderboard & Disciplinary System — single endpoint, action-routed.
// All point values, fines, and milestones come from system_config so
// admins can edit them later without code changes.
import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ADMIN_ROLES = new Set(["MD", "LEADER", "MANAGER", "HR"]);
const READ_ALL_ROLES = new Set(["MD", "HR"]);
const APPROVER_ROLES = new Set(["MD", "LEADER", "MANAGER", "SUPERVISOR"]);
const HIGH_VALUE_EVENTS = new Set(["GOOGLE_REVIEW", "OUTLET_AWARD"]);
const APPRECIATION_EVENT_TYPES = new Set([
  "APPRECIATION", "SAVED_LOSS", "GOOGLE_REVIEW", "OUTLET_AWARD", "CUSTOMER_FEEDBACK", "COUPON_REDEMPTION",
]);
const PUBLIC_EVENT_TYPES = new Set([
  "APPRECIATION", "SAVED_LOSS", "GOOGLE_REVIEW", "OUTLET_AWARD", "CUSTOMER_FEEDBACK", "COUPON_REDEMPTION",
  "FULL_ATTENDANCE", "ZERO_WARNINGS", "STREAK_30", "STREAK_60", "STREAK_90",
]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const DEFAULTS: Record<string, number> = {
  "leaderboard.points.full_attendance": 50,
  "leaderboard.points.zero_warnings": 30,
  "leaderboard.points.appreciation": 75,
  "leaderboard.points.saved_loss": 100,
  "leaderboard.points.google_review": 10,
  "leaderboard.points.outlet_award": 25,
  "leaderboard.points.customer_feedback": 15,
  "leaderboard.points.coupon_redemption": 5,
  "leaderboard.points.streak_30": 50,
  "leaderboard.points.streak_60": 150,
  "leaderboard.points.streak_90": 300,
  "leaderboard.points.l1": -50,
  "leaderboard.points.l2": -150,
  "leaderboard.points.l3": -400,
  "leaderboard.points.l4": -1000,
  "leaderboard.points.short_work_per_day": -20,
  "leaderboard.points.late_no_fine": -5,
  "leaderboard.points.late_fine": -10,
  "leaderboard.points.half_day_lop": -25,
  "leaderboard.points.full_day_lop": -50,
  "leaderboard.points.permission_uncomp": -25,
  "leaderboard.points.lwi": -50,
  "leaderboard.badge.rising_star_months": 3,
  "leaderboard.badge.gold_star_per": 7,
  "disciplinary.fine.l1_paise": 0,
  "disciplinary.fine.l2_paise": 50000,
  "disciplinary.fine.l3_paise": 0,
  "disciplinary.fine.l4_paise": 0,
  "attendance.short_work_buffer": 3,
};

async function loadConfig(admin: ReturnType<typeof createClient>) {
  const keys = Object.keys(DEFAULTS);
  const { data } = await admin
    .from("system_config")
    .select("key,value")
    .eq("scope", "GLOBAL")
    .eq("is_active", true)
    .in("key", keys);
  const cfg: Record<string, number> = { ...DEFAULTS };
  for (const r of data ?? []) {
    const v = typeof r.value === "number" ? r.value : Number(r.value);
    if (Number.isFinite(v)) cfg[r.key as string] = v;
  }
  return cfg;
}

function periodRange(year: number, month: number) {
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const to = `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
  return { from, to };
}

async function visibleEmployeeIds(admin: ReturnType<typeof createClient>, userId: string, canReadAll: boolean, isManager: boolean, myId: string | null) {
  if (canReadAll) {
    const { data } = await admin.from("employees").select("id").eq("is_deleted", false);
    return new Set((data ?? []).map((r) => r.id as string));
  }
  const set = new Set<string>();
  if (myId) set.add(myId);
  if (isManager && myId) {
    const { data } = await admin.rpc("get_all_subordinates", { _manager_employee_id: myId });
    for (const r of data ?? []) set.add((r as { employee_id: string }).employee_id);
  }
  return set;
}

async function recomputeForEmployeePeriod(
  admin: ReturnType<typeof createClient>,
  cfg: Record<string, number>,
  employeeId: string,
  year: number,
  month: number,
) {
  const { from, to } = periodRange(year, month);

  // Wipe system-derived events (keep manual APPRECIATION events forever)
  await admin
    .from("score_events")
    .delete()
    .eq("employee_id", employeeId)
    .eq("period_year", year)
    .eq("period_month", month)
    .not("event_type", "in", "(APPRECIATION,SAVED_LOSS,STREAK_30,STREAK_60,STREAK_90)");

  // Attendance for the month (need id + raw_payload to read late_band)
  const { data: att } = await admin
    .from("attendance_logs")
    .select("id, log_date, status, raw_payload")
    .eq("employee_id", employeeId)
    .gte("log_date", from)
    .lte("log_date", to);

  const rows = att ?? [];
  const hasAbsent = rows.some((r) => r.status === "ABSENT");
  const hasLate = rows.some((r) => r.status === "LATE" || r.status === "HALF_DAY");
  const anyData = rows.length > 0;

  const events: Array<Record<string, unknown>> = [];
  if (anyData && !hasAbsent && !hasLate) {
    events.push({
      employee_id: employeeId, period_year: year, period_month: month,
      event_type: "FULL_ATTENDANCE", points: cfg["leaderboard.points.full_attendance"],
      source_table: "attendance_logs", occurred_on: to, reason: "Full attendance for the month",
    });
  }

  // Per-day attendance penalties driven by late_band in raw_payload.computed
  for (const r of rows) {
    const rp = (r.raw_payload as { computed?: { late_band?: string; late_minutes?: number } } | null) ?? null;
    const band = rp?.computed?.late_band;
    const status = r.status as string;
    let eventType: string | null = null;
    let points = 0;
    let reason = "";

    if (band === "NO_FINE") {
      eventType = "LATE_NO_FINE"; points = cfg["leaderboard.points.late_no_fine"];
      reason = `Late (within grace) — ${rp?.computed?.late_minutes ?? 0} min`;
    } else if (band === "FINE" || band === "PERMISSION") {
      eventType = "LATE_FINE"; points = cfg["leaderboard.points.late_fine"];
      reason = `Late (with fine) — ${rp?.computed?.late_minutes ?? 0} min`;
    } else if (band === "HALF_DAY_LOP" || (!band && status === "HALF_DAY")) {
      eventType = "HALF_DAY_LOP"; points = cfg["leaderboard.points.half_day_lop"];
      reason = "Half-day LOP";
    } else if (band === "FULL_DAY_LOP" || (!band && status === "ABSENT")) {
      eventType = "FULL_DAY_LOP"; points = cfg["leaderboard.points.full_day_lop"];
      reason = "Full-day LOP / absent";
    }

    if (eventType && points !== 0) {
      events.push({
        employee_id: employeeId, period_year: year, period_month: month,
        event_type: eventType, points,
        source_table: "attendance_logs", source_id: r.id,
        occurred_on: r.log_date, reason,
      });
    }
  }

  // Disciplinary in month
  const { data: disc } = await admin
    .from("disciplinary_logs")
    .select("id, level, incident_date")
    .eq("employee_id", employeeId)
    .eq("is_deleted", false)
    .gte("incident_date", from)
    .lte("incident_date", to);

  const discRows = disc ?? [];
  if (discRows.length === 0) {
    events.push({
      employee_id: employeeId, period_year: year, period_month: month,
      event_type: "ZERO_WARNINGS", points: cfg["leaderboard.points.zero_warnings"],
      source_table: "disciplinary_logs", occurred_on: to, reason: "No disciplinary actions",
    });
  } else {
    for (const d of discRows) {
      const lvl = String(d.level ?? "").toLowerCase();
      const points = cfg[`leaderboard.points.${lvl}`] ?? 0;
      if (points === 0) continue;
      events.push({
        employee_id: employeeId, period_year: year, period_month: month,
        event_type: `DISC_${String(d.level)}`, points,
        source_table: "disciplinary_logs", source_id: d.id,
        occurred_on: d.incident_date, reason: `Disciplinary ${d.level}`,
      });
    }
  }

  // Uncompensated permissions in this month
  const { data: perms } = await admin
    .from("late_permissions")
    .select("id, log_date, status, compensated")
    .eq("employee_id", employeeId)
    .gte("log_date", from)
    .lte("log_date", to);
  for (const p of perms ?? []) {
    if (p.status === "APPROVED" && !p.compensated) {
      events.push({
        employee_id: employeeId, period_year: year, period_month: month,
        event_type: "PERMISSION_UNCOMP",
        points: cfg["leaderboard.points.permission_uncomp"],
        source_table: "late_permissions", source_id: p.id,
        occurred_on: p.log_date, reason: "Permission not compensated within month",
      });
    }
  }

  // LWI / short-work / fine state
  const { data: fineState } = await admin
    .from("attendance_fine_state")
    .select("short_work_count, lwi_count, half_day_lop_count, full_day_lop_count")
    .eq("employee_id", employeeId)
    .eq("period_year", year)
    .eq("period_month", month)
    .maybeSingle();
  const shortCount = (fineState?.short_work_count as number | undefined) ?? 0;
  const buffer = cfg["attendance.short_work_buffer"];
  const taxable = Math.max(0, shortCount - buffer);
  if (taxable > 0) {
    events.push({
      employee_id: employeeId, period_year: year, period_month: month,
      event_type: "SHORT_WORK_PENALTY",
      points: taxable * cfg["leaderboard.points.short_work_per_day"],
      source_table: "attendance_fine_state", occurred_on: to,
      reason: `${taxable} short-work day(s) beyond buffer of ${buffer}`,
    });
  }
  const lwiCount = (fineState?.lwi_count as number | undefined) ?? 0;
  if (lwiCount > 0) {
    events.push({
      employee_id: employeeId, period_year: year, period_month: month,
      event_type: "LWI_FINE",
      points: lwiCount * cfg["leaderboard.points.lwi"],
      source_table: "attendance_fine_state", occurred_on: to,
      reason: `${lwiCount} LWI day(s) this month`,
    });
  }

  if (events.length > 0) {
    await admin.from("score_events").upsert(events, {
      onConflict: "employee_id,event_type,source_table,source_id,occurred_on",
      ignoreDuplicates: true,
    });
  }

  // Recompute streak from full attendance history (idempotent)
  await recomputeStreak(admin, cfg, employeeId);

  // Sum total for the period
  const { data: agg } = await admin
    .from("score_events")
    .select("points")
    .eq("employee_id", employeeId)
    .eq("period_year", year)
    .eq("period_month", month);
  const total = (agg ?? []).reduce((s, r) => s + Number(r.points ?? 0), 0);

  // Breakdown
  const { data: byType } = await admin
    .from("score_events")
    .select("event_type, points")
    .eq("employee_id", employeeId)
    .eq("period_year", year)
    .eq("period_month", month);
  const breakdown: Record<string, number> = {};
  for (const r of byType ?? []) {
    breakdown[r.event_type as string] = (breakdown[r.event_type as string] ?? 0) + Number(r.points ?? 0);
  }

  await admin.from("leaderboard_scores").upsert(
    { employee_id: employeeId, period_year: year, period_month: month, score: total, breakdown },
    { onConflict: "employee_id,period_year,period_month" },
  );

  // Badges (Rising Star / Gold Star)
  await recomputeBadges(admin, cfg, employeeId);

  return { total, breakdown };
}

async function recomputeBadges(
  admin: ReturnType<typeof createClient>,
  cfg: Record<string, number>,
  employeeId: string,
) {
  // -------- Rising Star: needs consecutive Top-10 months ----
  const requiredMonths = Math.max(1, cfg["leaderboard.badge.rising_star_months"] | 0);
  const { data: myScores } = await admin
    .from("leaderboard_scores")
    .select("period_year, period_month, score")
    .eq("employee_id", employeeId)
    .order("period_year", { ascending: false })
    .order("period_month", { ascending: false })
    .limit(requiredMonths);
  let qualifies = (myScores?.length ?? 0) === requiredMonths;
  if (qualifies) {
    for (const m of myScores!) {
      const { data: monthAll } = await admin
        .from("leaderboard_scores")
        .select("employee_id, score")
        .eq("period_year", m.period_year)
        .eq("period_month", m.period_month)
        .order("score", { ascending: false })
        .limit(10);
      const inTop = (monthAll ?? []).some((r) => r.employee_id === employeeId);
      if (!inTop || Number(m.score) <= 0) { qualifies = false; break; }
    }
  }
  const { data: activeRising } = await admin
    .from("employee_badges")
    .select("id")
    .eq("employee_id", employeeId)
    .eq("badge_code", "RISING_STAR")
    .is("lost_at", null)
    .maybeSingle();
  if (qualifies && !activeRising) {
    await admin.from("employee_badges").insert({
      employee_id: employeeId, badge_code: "RISING_STAR",
      meta: { months: requiredMonths },
    });
  }
  // Revoke if current month score <= 0
  const latest = myScores?.[0];
  if (latest && Number(latest.score) <= 0 && activeRising) {
    await admin.from("employee_badges").update({ lost_at: new Date().toISOString() })
      .eq("id", activeRising.id);
  }

  // -------- Gold Star: every N approved referrals ----
  const goldStep = Math.max(1, cfg["leaderboard.badge.gold_star_per"] | 0);
  const { count: refCount } = await admin
    .from("referrals")
    .select("*", { count: "exact", head: true })
    .eq("referrer_employee_id", employeeId)
    .eq("status", "APPROVED");
  const earnedCount = Math.floor((refCount ?? 0) / goldStep);
  const { data: existingGold } = await admin
    .from("employee_badges")
    .select("id")
    .eq("employee_id", employeeId)
    .eq("badge_code", "GOLD_STAR")
    .order("earned_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (earnedCount > 0 && !existingGold) {
    await admin.from("employee_badges").insert({
      employee_id: employeeId, badge_code: "GOLD_STAR",
      count: earnedCount, meta: { per: goldStep, total_referrals: refCount },
    });
  } else if (earnedCount > 0 && existingGold) {
    await admin.from("employee_badges").update({
      count: earnedCount, meta: { per: goldStep, total_referrals: refCount },
    }).eq("id", existingGold.id);
  }
}

async function recomputeStreak(
  admin: ReturnType<typeof createClient>,
  cfg: Record<string, number>,
  employeeId: string,
) {
  const { data: att } = await admin
    .from("attendance_logs")
    .select("log_date,status")
    .eq("employee_id", employeeId)
    .order("log_date", { ascending: true });

  let streak = 0;
  let lastPresent: string | null = null;
  let highestAwarded = 0;
  const milestones = [
    { d: 30, key: "STREAK_30", points: cfg["leaderboard.points.streak_30"] },
    { d: 60, key: "STREAK_60", points: cfg["leaderboard.points.streak_60"] },
    { d: 90, key: "STREAK_90", points: cfg["leaderboard.points.streak_90"] },
  ];
  const newEvents: Array<Record<string, unknown>> = [];

  for (const r of att ?? []) {
    const status = r.status as string;
    const date = r.log_date as string;
    if (status === "PRESENT" || status === "WFH" || status === "HOLIDAY" || status === "LEAVE") {
      if (status === "PRESENT" || status === "WFH") streak += 1;
      lastPresent = date;
      for (const m of milestones) {
        if (streak === m.d && m.d > highestAwarded) {
          highestAwarded = m.d;
          const dt = new Date(date);
          newEvents.push({
            employee_id: employeeId,
            period_year: dt.getUTCFullYear(),
            period_month: dt.getUTCMonth() + 1,
            event_type: m.key,
            points: m.points,
            source_table: "attendance_logs",
            occurred_on: date,
            reason: `${m.d}-day attendance streak`,
          });
        }
      }
    } else if (status === "ABSENT" || status === "HALF_DAY") {
      streak = 0;
    }
  }

  if (newEvents.length > 0) {
    await admin.from("score_events").upsert(newEvents, {
      onConflict: "employee_id,event_type,source_table,source_id,occurred_on",
      ignoreDuplicates: true,
    });
  }

  await admin.from("score_streaks").upsert(
    { employee_id: employeeId, current_streak: streak, last_present_date: lastPresent, highest_milestone: highestAwarded, updated_at: new Date().toISOString() },
    { onConflict: "employee_id" },
  );
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: "Server not configured" }, 500);

  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Please sign in again" }, 401);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  // Internal service-role call (from other edge functions / triggers)
  const isInternal = token === serviceKey;
  let userId = "";
  let canAdmin = false;
  let canReadAll = false;
  let canApprove = false;
  let isManager = false;
  let myEmployeeId: string | null = null;
  let roleSet: Set<string> = new Set();

  if (isInternal) {
    canAdmin = true; canReadAll = true; canApprove = true;
    roleSet = new Set(["MD"]);
  } else {
    const authClient = createClient(supabaseUrl, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: claims, error: ce } = await authClient.auth.getClaims(token);
    userId = claims?.claims?.sub ?? "";
    if (ce || !userId) return json({ error: "Please sign in again" }, 401);
    const { data: roleRows } = await admin.from("user_roles").select("role").eq("user_id", userId);
    roleSet = new Set((roleRows ?? []).map((r) => r.role as string));
    canAdmin = [...roleSet].some((r) => ADMIN_ROLES.has(r));
    canReadAll = [...roleSet].some((r) => READ_ALL_ROLES.has(r));
    canApprove = [...roleSet].some((r) => APPROVER_ROLES.has(r));
    isManager = roleSet.has("MANAGER") || roleSet.has("LEADER") || roleSet.has("SUPERVISOR");

    const { data: meEmp } = await admin
      .from("employees").select("id")
      .or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`)
      .maybeSingle();
    myEmployeeId = (meEmp?.id as string | undefined) ?? null;
  }

  const permittedLevels = (): string[] => {
    if (roleSet.has("MD")) return ["L1", "L2", "L3", "L4"];
    if (roleSet.has("LEADER")) return ["L1", "L2", "L3"];
    if (roleSet.has("MANAGER")) return ["L1", "L2"];
    if (roleSet.has("SUPERVISOR")) return ["L1"];
    return [];
  };

  let body: Record<string, unknown> = {};
  try { body = (await req.json()) ?? {}; } catch { body = {}; }
  const action = String(body.action ?? "");
  const payload = isObject(body.payload) ? body.payload : {};

  const cfg = await loadConfig(admin);

  const canSeeEmployee = async (empId: string) => {
    if (canReadAll) return true;
    if (myEmployeeId === empId) return true;
    if (isManager && myEmployeeId) {
      const { data } = await admin.rpc("manages_employee_recursive", { _manager_user: userId, _employee_id: empId });
      return !!data;
    }
    return false;
  };

  try {
    switch (action) {
      case "get_config":
        return json({ data: cfg });

      case "leaderboard": {
        const year = Number(payload.year ?? new Date().getFullYear());
        const month = payload.month ? Number(payload.month) : null;
        const visible = await visibleEmployeeIds(admin, userId, canReadAll, isManager, myEmployeeId);
        if (visible.size === 0) return json({ data: [] });
        let q = admin.from("leaderboard_scores")
          .select("employee_id, period_year, period_month, score, breakdown")
          .eq("period_year", year)
          .in("employee_id", [...visible]);
        if (month) q = q.eq("period_month", month);
        const { data, error } = await q;
        if (error) throw error;
        // Aggregate by employee for yearly view
        const byEmp = new Map<string, { score: number; breakdown: Record<string, number> }>();
        for (const r of data ?? []) {
          const cur = byEmp.get(r.employee_id as string) ?? { score: 0, breakdown: {} };
          cur.score += Number(r.score ?? 0);
          for (const [k, v] of Object.entries((r.breakdown ?? {}) as Record<string, number>)) {
            cur.breakdown[k] = (cur.breakdown[k] ?? 0) + Number(v);
          }
          byEmp.set(r.employee_id as string, cur);
        }
        const empIds = [...byEmp.keys()];
        const { data: emps } = await admin
          .from("employees")
          .select("id, first_name, last_name, employee_code")
          .in("id", empIds);
        const out = (emps ?? []).map((e) => ({
          employee_id: e.id, first_name: e.first_name, last_name: e.last_name, employee_code: e.employee_code,
          score: byEmp.get(e.id as string)?.score ?? 0,
          breakdown: byEmp.get(e.id as string)?.breakdown ?? {},
        })).sort((a, b) => b.score - a.score);
        return json({ data: out });
      }

      case "events": {
        const empId = String(payload.employee_id ?? myEmployeeId ?? "");
        if (!UUID_RE.test(empId)) return json({ error: "employee_id required" }, 400);
        if (!(await canSeeEmployee(empId))) return json({ error: "Forbidden" }, 403);
        const year = Number(payload.year ?? new Date().getFullYear());
        const month = payload.month ? Number(payload.month) : null;
        let q = admin.from("score_events").select("*").eq("employee_id", empId).eq("period_year", year)
          .order("occurred_on", { ascending: false });
        if (month) q = q.eq("period_month", month);
        const { data, error } = await q;
        if (error) throw error;
        const { data: streak } = await admin.from("score_streaks").select("*").eq("employee_id", empId).maybeSingle();
        return json({ data: { events: data ?? [], streak } });
      }

      case "badges": {
        const empId = payload.employee_id ? String(payload.employee_id) : null;
        if (empId) {
          if (!(await canSeeEmployee(empId))) return json({ error: "Forbidden" }, 403);
          const { data } = await admin.from("employee_badges").select("*")
            .eq("employee_id", empId).order("earned_at", { ascending: false });
          return json({ data: data ?? [] });
        }
        const visible = await visibleEmployeeIds(admin, userId, canReadAll, isManager, myEmployeeId);
        if (visible.size === 0) return json({ data: [] });
        const { data } = await admin.from("employee_badges").select("*")
          .in("employee_id", [...visible]).order("earned_at", { ascending: false });
        return json({ data: data ?? [] });
      }

      case "recompute": {
        if (!canAdmin) return json({ error: "Forbidden" }, 403);
        const year = Number(payload.year ?? new Date().getFullYear());
        const month = Number(payload.month ?? new Date().getMonth() + 1);
        let employeeIds: string[];
        if (payload.employee_id) {
          if (!UUID_RE.test(String(payload.employee_id))) return json({ error: "Invalid employee_id" }, 400);
          employeeIds = [String(payload.employee_id)];
        } else {
          const { data } = await admin.from("employees").select("id").eq("is_deleted", false);
          employeeIds = (data ?? []).map((r) => r.id as string);
        }
        for (const id of employeeIds) {
          await recomputeForEmployeePeriod(admin, cfg, id, year, month);
        }
        return json({ data: { recomputed: employeeIds.length, year, month } });
      }

      case "list_permitted_levels": {
        return json({ data: { levels: permittedLevels(), canLog: permittedLevels().length > 0 } });
      }

      case "create_disciplinary": {
        const allowed = permittedLevels();
        if (allowed.length === 0) return json({ error: "You do not have permission to log disciplinary cases" }, 403);
        const empId = String(payload.employee_id ?? "");
        const level = String(payload.level ?? "");
        const incident_date = String(payload.incident_date ?? "");
        const description = String(payload.description ?? "").trim();
        const recommended_by = payload.recommended_by ? String(payload.recommended_by) : null;
        if (!UUID_RE.test(empId)) return json({ error: "employee_id required" }, 400);
        if (!["L1", "L2", "L3", "L4"].includes(level)) return json({ error: "level must be L1/L2/L3/L4" }, 400);
        if (!allowed.includes(level)) return json({ error: `Your role cannot log ${level}` }, 403);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(incident_date)) return json({ error: "incident_date YYYY-MM-DD" }, 400);
        if ((level === "L3" || level === "L4")) {
          if (description.length < 200) return json({ error: `${level} requires a written justification of at least 200 characters` }, 400);
          if (!recommended_by || !UUID_RE.test(recommended_by)) return json({ error: `${level} requires a "Recommended by" employee` }, 400);
        } else if (description.length < 3) {
          return json({ error: "description required" }, 400);
        }
        // MD can log for anyone; others must have empId in their subtree.
        if (!roleSet.has("MD")) {
          if (!(await canSeeEmployee(empId))) return json({ error: "Employee is not in your reporting sub-tree" }, 403);
        }
        const fine_paise = cfg[`disciplinary.fine.${level.toLowerCase()}_paise`] ?? 0;
        const severityMap: Record<string, string> = { L1: "VERBAL", L2: "WRITTEN", L3: "SUSPENSION", L4: "TERMINATION" };
        const { data: row, error } = await admin.from("disciplinary_logs").insert({
          employee_id: empId,
          level,
          severity: severityMap[level],
          incident_date,
          description,
          action_taken: payload.action_taken ? String(payload.action_taken) : null,
          fine_paise,
          issued_by: myEmployeeId,
          created_by: userId,
          recommended_by,
        }).select("*").maybeSingle();
        if (error) throw error;
        const dt = new Date(incident_date);
        await recomputeForEmployeePeriod(admin, cfg, empId, dt.getUTCFullYear(), dt.getUTCMonth() + 1);
        // Re-read to get trigger-updated fnf_settlement_id / hr_notified_at
        const { data: fresh } = await admin.from("disciplinary_logs").select("*").eq("id", row?.id).maybeSingle();
        return json({ data: fresh ?? row });
      }

      case "list_disciplinary": {
        // IC never sees any case list.
        const isIC = !roleSet.has("MD") && !roleSet.has("HR") && !roleSet.has("LEADER")
          && !roleSet.has("MANAGER") && !roleSet.has("SUPERVISOR");
        if (isIC) return json({ data: [] });

        const empId = payload.employee_id ? String(payload.employee_id) : null;
        let q = admin.from("disciplinary_logs").select("*").eq("is_deleted", false).order("incident_date", { ascending: false });

        if (empId) {
          if (!(await canSeeEmployee(empId))) return json({ error: "Forbidden" }, 403);
          q = q.eq("employee_id", empId);
        } else if (!canReadAll) {
          // Build subtree-scoped visibility with level filter for MANAGER/SUPERVISOR
          const visible = await visibleEmployeeIds(admin, userId, false, isManager, myEmployeeId);
          if (visible.size === 0) return json({ data: [] });
          q = q.in("employee_id", [...visible]);
          if (!roleSet.has("LEADER")) {
            if (roleSet.has("MANAGER")) {
              q = q.in("level", ["L1", "L2"]);
            } else if (roleSet.has("SUPERVISOR")) {
              q = q.eq("level", "L1").eq("created_by", userId);
            }
          }
        }
        const { data, error } = await q;
        if (error) throw error;
        return json({ data });
      }

      case "nominate_appreciation": {
        if (!canApprove) return json({ error: "Only Supervisors and above can nominate" }, 403);
        const empId = String(payload.employee_id ?? "");
        const reason = String(payload.reason ?? "").trim();
        const event_type = String(payload.event_type ?? payload.category ?? "APPRECIATION").toUpperCase();
        if (!UUID_RE.test(empId)) return json({ error: "employee_id required" }, 400);
        if (reason.length < 5) return json({ error: "Please describe the reason (min 5 characters)" }, 400);
        if (!APPRECIATION_EVENT_TYPES.has(event_type)) return json({ error: "event_type invalid" }, 400);
        // Must be a direct report / in subtree
        if (!roleSet.has("MD") && !(await canSeeEmployee(empId))) {
          return json({ error: "Employee is not in your team" }, 403);
        }
        const pointsKey: Record<string, string> = {
          APPRECIATION: "leaderboard.points.appreciation",
          SAVED_LOSS: "leaderboard.points.saved_loss",
          GOOGLE_REVIEW: "leaderboard.points.google_review",
          OUTLET_AWARD: "leaderboard.points.outlet_award",
          CUSTOMER_FEEDBACK: "leaderboard.points.customer_feedback",
          COUPON_REDEMPTION: "leaderboard.points.coupon_redemption",
        };
        const points = cfg[pointsKey[event_type]] ?? 0;
        const requires_dual_approval = HIGH_VALUE_EVENTS.has(event_type);
        const { data: row, error } = await admin.from("appreciations").insert({
          employee_id: empId,
          category: event_type,
          event_type,
          points,
          reason,
          requires_dual_approval,
          nominator_id: myEmployeeId,
          created_by: userId,
        }).select("*").maybeSingle();
        if (error) throw error;
        return json({ data: row });
      }

      case "list_appreciations": {
        const status = payload.status ? String(payload.status) : null;
        let q = admin.from("appreciations").select("*").order("created_at", { ascending: false });
        if (status) q = q.eq("status", status);
        if (!canReadAll) {
          const visible = await visibleEmployeeIds(admin, userId, canReadAll, isManager, myEmployeeId);
          if (visible.size === 0) return json({ data: [] });
          q = q.in("employee_id", [...visible]);
        }
        const { data, error } = await q;
        if (error) throw error;
        return json({ data });
      }

      case "list_public_appreciations": {
        // Org-wide, all authenticated users — only APPROVED
        const { data, error } = await admin
          .from("appreciations").select("*")
          .eq("status", "APPROVED")
          .order("created_at", { ascending: false })
          .limit(200);
        if (error) throw error;
        return json({ data: data ?? [] });
      }

      case "approve_appreciation": {
        if (!canApprove) return json({ error: "Forbidden" }, 403);
        const id = String(payload.id ?? "");
        if (!UUID_RE.test(id)) return json({ error: "id required" }, 400);
        const { data: row, error } = await admin.from("appreciations").select("*").eq("id", id).maybeSingle();
        if (error || !row) return json({ error: "Not found" }, 404);
        if (row.status !== "PENDING") return json({ error: "Already decided" }, 400);
        if (row.nominator_id && row.nominator_id === myEmployeeId) {
          return json({ error: "Nominator cannot approve their own nomination" }, 400);
        }
        const requiresDual = !!row.requires_dual_approval || HIGH_VALUE_EVENTS.has(String(row.event_type ?? row.category ?? ""));
        const updates: Record<string, unknown> = {};
        const now = new Date().toISOString();

        if (!requiresDual) {
          // Single-approver path
          updates.approver1_user_id = userId;
          updates.approver1_at = now;
          updates.status = "APPROVED";
        } else {
          // Dual approval: first any approver, second must be nominator's reporting manager (or MD)
          if (!row.approver1_user_id) {
            updates.approver1_user_id = userId;
            updates.approver1_at = now;
          } else if (row.approver1_user_id === userId) {
            return json({ error: "Already approved by you — nominator's manager must co-approve" }, 400);
          } else {
            // Verify actor is nominator's reporting manager or MD
            let allowed = roleSet.has("MD");
            if (!allowed && row.nominator_id) {
              const { data: nom } = await admin.from("employees").select("reporting_manager_id").eq("id", row.nominator_id).maybeSingle();
              const nomMgrEmp = nom?.reporting_manager_id as string | undefined;
              if (nomMgrEmp) {
                const { data: mgrEmp } = await admin.from("employees").select("user_id").eq("id", nomMgrEmp).maybeSingle();
                allowed = (mgrEmp?.user_id as string | undefined) === userId;
              }
            }
            if (!allowed) return json({ error: "This event requires the nominator's own Manager (or MD) to co-approve" }, 403);
            updates.approver2_user_id = userId;
            updates.approver2_at = now;
            updates.manager_approval_user_id = userId;
            updates.manager_approval_at = now;
            updates.status = "APPROVED";
          }
        }

        const { data: updated, error: ue } = await admin.from("appreciations").update(updates).eq("id", id).select("*").maybeSingle();
        if (ue) throw ue;
        if (updated?.status === "APPROVED") {
          const today = new Date(); const y = today.getUTCFullYear(); const m = today.getUTCMonth() + 1;
          const eventType = String(updated.event_type ?? updated.category ?? "APPRECIATION");
          await admin.from("score_events").upsert({
            employee_id: updated.employee_id,
            period_year: y, period_month: m,
            event_type: eventType,
            points: updated.points,
            source_table: "appreciations", source_id: updated.id,
            occurred_on: today.toISOString().slice(0, 10),
            reason: updated.reason,
            visibility: "public",
          }, { onConflict: "employee_id,event_type,source_table,source_id,occurred_on", ignoreDuplicates: true });
          await recomputeForEmployeePeriod(admin, cfg, updated.employee_id, y, m);
        }
        return json({ data: updated });
      }

      case "get_disciplinary": {
        const id = String(payload.id ?? "");
        if (!UUID_RE.test(id)) return json({ error: "id required" }, 400);
        const { data: row, error } = await admin
          .from("disciplinary_logs").select("*").eq("id", id).maybeSingle();
        if (error) throw error;
        if (!row) return json({ error: "Not found" }, 404);
        if (!(await canSeeEmployee(row.employee_id as string))) return json({ error: "Forbidden" }, 403);
        const { data: emp } = await admin
          .from("employees").select("id, first_name, last_name, employee_code, designation")
          .eq("id", row.employee_id).maybeSingle();
        return json({ data: { row, employee: emp ?? null } });
      }

      case "get_appreciation": {
        const id = String(payload.id ?? "");
        if (!UUID_RE.test(id)) return json({ error: "id required" }, 400);
        const { data: row, error } = await admin
          .from("appreciations").select("*").eq("id", id).maybeSingle();
        if (error) throw error;
        if (!row) return json({ error: "Not found" }, 404);
        const isNominator = !!myEmployeeId && row.nominator_id === myEmployeeId;
        if (!isNominator && !(await canSeeEmployee(row.employee_id as string))) {
          return json({ error: "Forbidden" }, 403);
        }
        const empIds = [row.employee_id, row.nominator_id].filter(Boolean) as string[];
        const { data: emps } = empIds.length
          ? await admin.from("employees").select("id, first_name, last_name, employee_code, designation").in("id", empIds)
          : { data: [] as Array<Record<string, unknown>> };
        const byId = new Map((emps ?? []).map((e) => [e.id as string, e]));
        return json({
          data: {
            row,
            employee: byId.get(row.employee_id as string) ?? null,
            nominator: row.nominator_id ? byId.get(row.nominator_id as string) ?? null : null,
          },
        });
      }

      case "reject_appreciation": {
        if (!canApprove) return json({ error: "Forbidden" }, 403);
        const id = String(payload.id ?? "");
        const reason = String(payload.reason ?? "").trim();
        const { data, error } = await admin.from("appreciations").update({
          status: "REJECTED", rejected_reason: reason || null,
        }).eq("id", id).eq("status", "PENDING").select("*").maybeSingle();
        if (error) throw error;
        return json({ data });
      }

      case "mark_disciplinary_paid": {
        if (!canAdmin) return json({ error: "Only admins" }, 403);
        const id = String(payload.id ?? "");
        const paid = payload.paid !== false;
        const notes = payload.notes ? String(payload.notes) : null;
        if (!UUID_RE.test(id)) return json({ error: "id required" }, 400);
        const { data: row, error: fe } = await admin.from("disciplinary_logs")
          .select("id, employee_id, fine_paise, level, incident_date, fine_paid").eq("id", id).maybeSingle();
        if (fe) throw fe;
        if (!row) return json({ error: "Not found" }, 404);
        const fine = Number(row.fine_paise ?? 0);
        if (fine <= 0) return json({ error: "This entry has no fine to collect" }, 400);

        if (paid) {
          const { data: updated, error: ue } = await admin.from("disciplinary_logs").update({
            fine_paid: true,
            fine_paid_at: new Date().toISOString(),
            fine_paid_by: userId,
            fine_payment_notes: notes,
          }).eq("id", id).select("*").maybeSingle();
          if (ue) throw ue;
          const incident = new Date(String(row.incident_date));
          const y = incident.getUTCFullYear(); const m = incident.getUTCMonth() + 1;
          // Insert welfare fund entry (idempotent by reference_id)
          const { data: existing } = await admin.from("welfare_fund_entries")
            .select("id").eq("reference_table", "disciplinary_logs").eq("reference_id", id).maybeSingle();
          if (!existing) {
            await admin.from("welfare_fund_entries").insert({
              employee_id: row.employee_id,
              source: "DISCIPLINARY",
              amount_paise: fine,
              period_year: y,
              period_month: m,
              reference_id: id,
              reference_table: "disciplinary_logs",
              notes: `${row.level} fine paid${notes ? ` — ${notes}` : ""}`,
            });
          }
          return json({ data: updated });
        } else {
          const { data: updated, error: ue } = await admin.from("disciplinary_logs").update({
            fine_paid: false, fine_paid_at: null, fine_paid_by: null, fine_payment_notes: null,
          }).eq("id", id).select("*").maybeSingle();
          if (ue) throw ue;
          await admin.from("welfare_fund_entries").delete()
            .eq("reference_table", "disciplinary_logs").eq("reference_id", id);
          return json({ data: updated });
        }
      }


      default:
        return json({ error: `Unknown action ${action}` }, 400);
    }
  } catch (e) {
    console.error("leaderboard-admin error", e);
    return json({ error: e instanceof Error ? e.message : "Server error" }, 500);
  }
});
