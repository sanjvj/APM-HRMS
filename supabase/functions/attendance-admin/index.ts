import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// HR is read-only across the entire attendance module.
// MD and MANAGER/LEADER may write (upsert / decide) — but MANAGER/LEADER only within their sub-tree.
const WRITE_ROLES = new Set(["MD", "MANAGER", "LEADER"]);
const READ_ALL_ROLES = new Set(["MD", "HR"]);
const SUBTREE_READ_ROLES = new Set(["SUPERVISOR", "MANAGER", "LEADER"]);


const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function triggerLeaderboardRecompute(employee_id: string, log_date: string) {
  // Fire-and-forget background recompute via the leaderboard edge function.
  // Uses service-role auth (treated as internal call).
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return Promise.resolve();
  const dt = new Date(log_date);
  return fetch(`${url}/functions/v1/leaderboard-admin`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, apikey: key },
    body: JSON.stringify({ action: "recompute", payload: { employee_id, year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1 } }),
  }).catch((e) => console.error("leaderboard recompute trigger failed", e));
}

interface AttendanceConfig {
  late_threshold_minutes: number;
  fine_per_absent_paise: number;
  short_buffer_minutes: number;
  min_present_minutes: number;
  fine_base_paise: number;
  fine_cap_paise: number;
  fine_max_level: number;
  short_work_buffer: number;
  short_work_penalty_points: number;
  permission_min_minutes: number;
  permission_max_minutes: number;
  monthly_level_decay: number;
  half_day_lop_late_minutes: number;
  full_day_lop_late_minutes: number;
  permission_max_minutes_per_day: number;
}

const DEFAULT_CONFIG: AttendanceConfig = {
  late_threshold_minutes: 7,
  fine_per_absent_paise: 0,
  short_buffer_minutes: 30,
  min_present_minutes: 240,
  fine_base_paise: 2000,
  fine_cap_paise: 50000,
  fine_max_level: 5,
  short_work_buffer: 3,
  short_work_penalty_points: 20,
  permission_min_minutes: 30,
  permission_max_minutes: 120,
  monthly_level_decay: 2,
  half_day_lop_late_minutes: 120,
  full_day_lop_late_minutes: 300,
  permission_max_minutes_per_day: 120,
};

async function loadConfig(admin: ReturnType<typeof createClient>): Promise<AttendanceConfig> {
  const keys = Object.keys(DEFAULT_CONFIG).map((k) => `attendance.${k}`);
  const { data } = await admin
    .from("system_config")
    .select("key, value")
    .eq("scope", "GLOBAL")
    .eq("is_active", true)
    .in("key", keys);
  const cfg: AttendanceConfig = { ...DEFAULT_CONFIG };
  for (const row of data ?? []) {
    const k = (row.key as string).replace("attendance.", "") as keyof AttendanceConfig;
    const v = typeof row.value === "number" ? row.value : Number(row.value);
    if (Number.isFinite(v) && k in cfg) cfg[k] = v;
  }
  return cfg;
}

function minutesBetween(a: Date, b: Date): number {
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 60000));
}

function toIST(date: string, time: string): Date {
  const t = time.length === 5 ? `${time}:00` : time;
  return new Date(`${date}T${t}+05:30`);
}

interface ComputeInput {
  date: string;
  punch_in: string | null;
  punch_out: string | null;
  shift?: { start_time: string; end_time: string; break_minutes: number } | null;
}

type LateBand = "NONE" | "NO_FINE" | "FINE" | "PERMISSION" | "HALF_DAY_LOP" | "FULL_DAY_LOP";

interface ComputeOutput {
  status: "PRESENT" | "ABSENT" | "LATE" | "HALF_DAY" | "LEAVE" | "HOLIDAY" | "WFH";
  late_minutes: number;
  worked_minutes: number;
  scheduled_minutes: number;
  short_work: boolean;
  needs_permission: boolean;
  late_band: LateBand;
  auto_l1: boolean;
  reason: string;
}

function computeAttendance(input: ComputeInput, cfg: AttendanceConfig): ComputeOutput {
  const { date, punch_in, punch_out, shift } = input;

  if (!punch_in && !punch_out) {
    return {
      status: "ABSENT",
      late_minutes: 0,
      worked_minutes: 0,
      scheduled_minutes: 0,
      short_work: false,
      needs_permission: false,
      late_band: "NONE",
      auto_l1: false,
      reason: "No punches recorded",
    };
  }

  const inAt = punch_in ? new Date(punch_in) : null;
  const outAt = punch_out ? new Date(punch_out) : null;
  const worked_minutes = inAt && outAt ? minutesBetween(inAt, outAt) : 0;

  let late_minutes = 0;
  let scheduled_minutes = 0;
  let status: ComputeOutput["status"] = "PRESENT";
  let short_work = false;
  let needs_permission = false;
  let late_band: LateBand = "NONE";
  let auto_l1 = false;
  const reasons: string[] = [];

  if (shift) {
    const shiftStart = toIST(date, shift.start_time);
    const shiftEnd = toIST(date, shift.end_time);
    scheduled_minutes = Math.max(0, minutesBetween(shiftStart, shiftEnd) - (shift.break_minutes ?? 0));

    if (inAt) {
      const lateBy = Math.round((inAt.getTime() - shiftStart.getTime()) / 60000);
      if (lateBy >= cfg.full_day_lop_late_minutes) {
        late_minutes = lateBy;
        status = "ABSENT";
        late_band = "FULL_DAY_LOP";
        reasons.push(`Full-day LOP — late by ${lateBy} min (>=${cfg.full_day_lop_late_minutes})`);
      } else if (lateBy >= cfg.half_day_lop_late_minutes) {
        late_minutes = lateBy;
        status = "HALF_DAY";
        late_band = "HALF_DAY_LOP";
        auto_l1 = true;
        reasons.push(`Half-day LOP + L1 — late by ${lateBy} min`);
      } else if (lateBy >= cfg.permission_min_minutes) {
        late_minutes = lateBy;
        status = "LATE";
        late_band = "PERMISSION";
        needs_permission = true;
        reasons.push(`Late by ${lateBy} min — permission required`);
      } else if (lateBy > cfg.late_threshold_minutes) {
        late_minutes = lateBy;
        status = "LATE";
        late_band = "FINE";
        reasons.push(`Late by ${lateBy} min (grace ${cfg.late_threshold_minutes}) — fine`);
      } else if (lateBy > 0) {
        late_minutes = lateBy;
        status = "LATE";
        late_band = "NO_FINE";
        reasons.push(`Late by ${lateBy} min — within grace, no fine`);
      }
    }

    if (inAt && outAt && scheduled_minutes > 0 && late_band !== "FULL_DAY_LOP" && late_band !== "HALF_DAY_LOP") {
      const shortBy = scheduled_minutes - worked_minutes;
      if (shortBy > cfg.short_buffer_minutes) {
        short_work = true;
        if (worked_minutes < cfg.min_present_minutes) {
          status = "HALF_DAY";
        }
        reasons.push(`Short by ${shortBy} min (worked ${worked_minutes}/${scheduled_minutes})`);
      }
    }
  } else if (inAt && outAt && worked_minutes < cfg.min_present_minutes) {
    status = "HALF_DAY";
    short_work = true;
    reasons.push(`Worked ${worked_minutes} min, below ${cfg.min_present_minutes}`);
  }

  if (inAt && !outAt && late_band !== "FULL_DAY_LOP") {
    status = status === "LATE" ? "LATE" : "HALF_DAY";
    reasons.push("Missing punch-out");
  }

  return {
    status,
    late_minutes,
    worked_minutes,
    scheduled_minutes,
    short_work,
    needs_permission,
    late_band,
    auto_l1,
    reason: reasons.join("; ") || "OK",
  };
}

// --- Stateful side-effects (compounding fine, permission, short-work) ---

interface SideEffectResult {
  fine_paise: number;
  fine_level: number;
  permission_id: string | null;
  short_work_count: number;
  leaderboard_penalty_points: number;
  capped: boolean;
}

async function applyMonthRollover(
  admin: ReturnType<typeof createClient>,
  employeeId: string,
  year: number,
  month: number,
  cfg: AttendanceConfig,
): Promise<{ late_count: number; current_fine_level: number; total_fine_paise: number; short_work_count: number }> {
  // Find existing row
  const { data: existing } = await admin
    .from("attendance_fine_state")
    .select("*")
    .eq("employee_id", employeeId)
    .eq("period_year", year)
    .eq("period_month", month)
    .maybeSingle();
  if (existing) {
    return {
      late_count: existing.late_count as number,
      current_fine_level: existing.current_fine_level as number,
      total_fine_paise: Number(existing.total_fine_paise),
      short_work_count: existing.short_work_count as number,
    };
  }
  // Find prior month state to inherit decayed level
  let py = year, pm = month - 1;
  if (pm === 0) { pm = 12; py -= 1; }
  const { data: prior } = await admin
    .from("attendance_fine_state")
    .select("current_fine_level")
    .eq("employee_id", employeeId)
    .eq("period_year", py)
    .eq("period_month", pm)
    .maybeSingle();
  const decayed = Math.max(0, ((prior?.current_fine_level as number) ?? 0) - cfg.monthly_level_decay);
  const { data: inserted } = await admin
    .from("attendance_fine_state")
    .insert({
      employee_id: employeeId,
      period_year: year,
      period_month: month,
      late_count: 0,
      current_fine_level: decayed,
      total_fine_paise: 0,
      short_work_count: 0,
    })
    .select("*")
    .single();
  return {
    late_count: 0,
    current_fine_level: (inserted?.current_fine_level as number) ?? decayed,
    total_fine_paise: 0,
    short_work_count: 0,
  };
}

async function applySideEffects(
  admin: ReturnType<typeof createClient>,
  employeeId: string,
  date: string,
  computed: ComputeOutput,
  cfg: AttendanceConfig,
  actorUserId: string,
): Promise<SideEffectResult> {
  const [yStr, mStr] = date.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const state = await applyMonthRollover(admin, employeeId, year, month, cfg);

  let fine_paise = 0;
  let fine_level = state.current_fine_level;
  let total_fine_paise = state.total_fine_paise;
  let late_count = state.late_count;
  let short_work_count = state.short_work_count;
  let leaderboard_penalty_points = 0;
  let capped = false;

  // Compounding late fine — only when in FINE band (7..30 min late)
  if (computed.late_band === "FINE") {
    const nextLevel = Math.min(fine_level + 1, cfg.fine_max_level);
    const fineForThis = cfg.fine_base_paise * Math.pow(2, Math.max(0, nextLevel - 1));
    const remaining = Math.max(0, cfg.fine_cap_paise - total_fine_paise);
    const apply = Math.min(fineForThis, remaining);
    if (apply < fineForThis) capped = true;
    fine_paise = apply;
    total_fine_paise += apply;
    fine_level = nextLevel;
    late_count += 1;
  } else if (computed.late_band === "NO_FINE" || computed.late_band === "PERMISSION") {
    // Track late count for visibility but no money fine
    late_count += 1;
  }

  // Permission auto-create
  let permission_id: string | null = null;
  if (computed.needs_permission) {
    const { data: existingPerm } = await admin
      .from("late_permissions")
      .select("id")
      .eq("employee_id", employeeId)
      .eq("log_date", date)
      .maybeSingle();
    if (existingPerm?.id) {
      permission_id = existingPerm.id as string;
      await admin.from("late_permissions").update({
        late_minutes: computed.late_minutes,
      }).eq("id", permission_id);
    } else {
      const { data: ins } = await admin.from("late_permissions").insert({
        employee_id: employeeId,
        log_date: date,
        late_minutes: computed.late_minutes,
        status: "PENDING",
        compensated: false,
        created_by: actorUserId,
      }).select("id").single();
      permission_id = (ins?.id as string) ?? null;
    }
  }

  // Auto L1 disciplinary on Half-Day LOP from late >2h
  if (computed.auto_l1) {
    const { data: existingDisc } = await admin
      .from("disciplinary_logs")
      .select("id")
      .eq("employee_id", employeeId)
      .eq("incident_date", date)
      .eq("level", "L1")
      .ilike("description", "Auto: late >= 2h%")
      .maybeSingle();
    if (!existingDisc?.id) {
      await admin.from("disciplinary_logs").insert({
        employee_id: employeeId,
        severity: "MINOR",
        level: "L1",
        incident_date: date,
        description: `Auto: late >= 2h (${computed.late_minutes} min) — Half-Day LOP`,
        action_taken: "Auto-issued by attendance system",
        fine_paise: 0,
        created_by: actorUserId,
      });
    }
  }

  // Short work
  if (computed.short_work) {
    short_work_count += 1;
    if (short_work_count > cfg.short_work_buffer) {
      leaderboard_penalty_points = cfg.short_work_penalty_points;
    }
  }

  // Half-day / Full-day LOP counters (for leaderboard recompute)
  const stateUpdate: Record<string, unknown> = {
    late_count,
    current_fine_level: fine_level,
    total_fine_paise,
    short_work_count,
    last_computed_date: date,
  };
  if (computed.late_band === "HALF_DAY_LOP") {
    stateUpdate.half_day_lop_count = (state as { half_day_lop_count?: number }).half_day_lop_count !== undefined
      ? ((state as { half_day_lop_count?: number }).half_day_lop_count ?? 0) + 1
      : 1;
  }
  if (computed.late_band === "FULL_DAY_LOP") {
    stateUpdate.full_day_lop_count = (state as { full_day_lop_count?: number }).full_day_lop_count !== undefined
      ? ((state as { full_day_lop_count?: number }).full_day_lop_count ?? 0) + 1
      : 1;
  }
  await admin.from("attendance_fine_state").update(stateUpdate)
    .eq("employee_id", employeeId).eq("period_year", year).eq("period_month", month);

  // Leaderboard short-work penalty kept as direct write for parity; full recompute happens via trigger below
  if (leaderboard_penalty_points > 0) {
    const { data: lb } = await admin
      .from("leaderboard_scores")
      .select("id, score, breakdown")
      .eq("employee_id", employeeId)
      .eq("period_year", year)
      .eq("period_month", month)
      .maybeSingle();
    const prevScore = lb ? Number(lb.score) : 0;
    const breakdown = (lb?.breakdown as Record<string, unknown>) ?? {};
    const prevPenalty = Number((breakdown as { short_work_penalty?: number }).short_work_penalty ?? 0);
    const newBreakdown = {
      ...breakdown,
      short_work_penalty: prevPenalty - leaderboard_penalty_points,
    };
    if (lb?.id) {
      await admin.from("leaderboard_scores").update({
        score: prevScore - leaderboard_penalty_points,
        breakdown: newBreakdown,
      }).eq("id", lb.id);
    } else {
      await admin.from("leaderboard_scores").insert({
        employee_id: employeeId,
        period_year: year,
        period_month: month,
        score: -leaderboard_penalty_points,
        breakdown: newBreakdown,
      });
    }
  }

  return {
    fine_paise,
    fine_level,
    permission_id,
    short_work_count,
    leaderboard_penalty_points,
    capped,
  };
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

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: claimsData, error: claimsError } = await authClient.auth.getClaims(token);
  const userId = claimsData?.claims?.sub;
  if (claimsError || !userId) return json({ error: "Please sign in again" }, 401);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: roleRows } = await admin.from("user_roles").select("role").eq("user_id", userId);
  const roles = new Set((roleRows ?? []).map((r) => r.role as string));
  const canReadAll = [...roles].some((r) => READ_ALL_ROLES.has(r));
  const canWrite = [...roles].some((r) => WRITE_ROLES.has(r));
  const isHrOnly = roles.has("HR") && !canWrite && !roles.has("MD");
  const hasSubtree = [...roles].some((r) => SUBTREE_READ_ROLES.has(r));


  const { data: meEmp } = await admin
    .from("employees")
    .select("id")
    .or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`)
    .maybeSingle();
  const myEmployeeId = meEmp?.id ?? null;

  const body = await req.json().catch(() => null);
  if (!isObject(body) || typeof body.action !== "string") return json({ error: "Invalid request" }, 400);

  async function canViewEmployee(employeeId: string): Promise<boolean> {
    if (canReadAll) return true;
    if (myEmployeeId && employeeId === myEmployeeId) return true;
    if (hasSubtree && myEmployeeId) {
      const { data } = await admin.rpc("get_all_subordinates", { _manager_employee_id: myEmployeeId });
      const list = (data ?? []) as Array<{ employee_id: string }>;
      return list.some((s) => s.employee_id === employeeId);
    }
    return false;
  }

  // HR is never a "manager" of attendance — they cannot record or approve.
  async function canManageEmployee(employeeId: string): Promise<boolean> {
    if (isHrOnly) return false;
    if (roles.has("MD")) return true;
    if (hasSubtree && myEmployeeId) {
      const { data } = await admin.rpc("get_all_subordinates", { _manager_employee_id: myEmployeeId });
      const list = (data ?? []) as Array<{ employee_id: string }>;
      return list.some((s) => s.employee_id === employeeId);
    }
    return false;
  }


  async function loadShiftFor(employeeId: string, date: string) {
    // Prefer manager-assigned shift for this date (via get_effective_shift RPC),
    // falling back to the employee's default shift row automatically.
    const { data: rpcData } = await admin.rpc("get_effective_shift", {
      _employee_id: employeeId,
      _on_date: date,
    });
    const row = Array.isArray(rpcData) ? rpcData[0] : rpcData;
    if (row && (row as { start_time?: string }).start_time) {
      const r = row as { start_time: string; end_time: string; break_minutes: number | null };
      return { start_time: r.start_time, end_time: r.end_time, break_minutes: r.break_minutes ?? 60 };
    }
    return null;
  }

  try {
    if (body.action === "config") {
      return json({ data: await loadConfig(admin) });
    }

    if (body.action === "list") {
      const employeeId = typeof body.employeeId === "string" ? body.employeeId : "";
      const fromDate = typeof body.fromDate === "string" ? body.fromDate : "";
      const toDate = typeof body.toDate === "string" ? body.toDate : "";
      if (!DATE_RE.test(fromDate) || !DATE_RE.test(toDate)) return json({ error: "Invalid date range" }, 400);

      let q = admin
        .from("attendance_logs")
        .select("*")
        .gte("log_date", fromDate)
        .lte("log_date", toDate)
        .order("log_date", { ascending: false })
        .limit(1000);

      if (employeeId) {
        if (!UUID_RE.test(employeeId)) return json({ error: "Invalid employee id" }, 400);
        if (!(await canViewEmployee(employeeId))) return json({ error: "Not allowed" }, 403);
        q = q.eq("employee_id", employeeId);
      } else {
        if (canReadAll) {
          // all
        } else if (hasSubtree && myEmployeeId) {

          const { data: subs } = await admin.rpc("get_all_subordinates", { _manager_employee_id: myEmployeeId });
          const ids = ((subs ?? []) as Array<{ employee_id: string }>).map((s) => s.employee_id);
          ids.push(myEmployeeId);
          q = q.in("employee_id", ids);
        } else if (myEmployeeId) {
          q = q.eq("employee_id", myEmployeeId);
        } else {
          return json({ data: [] });
        }
      }

      const { data, error } = await q;
      if (error) throw error;
      return json({ data: data ?? [] });
    }

    if (body.action === "upsert") {
      if (isHrOnly) return json({ error: "HR view is read-only. Ask the reporting manager to record attendance." }, 403);
      if (!canWrite) return json({ error: "You don't have permission to record attendance" }, 403);
      const p = isObject(body.payload) ? body.payload : null;
      if (!p) return json({ error: "Missing payload" }, 400);

      const employee_id = typeof p.employee_id === "string" ? p.employee_id : "";
      const log_date = typeof p.log_date === "string" ? p.log_date : "";
      if (!UUID_RE.test(employee_id)) return json({ error: "Invalid employee id" }, 400);
      if (!DATE_RE.test(log_date)) return json({ error: "Invalid date" }, 400);

      if (!(await canManageEmployee(employee_id))) return json({ error: "Not allowed" }, 403);

      // Onboarding gate — MD bypasses so admins can record attendance pre-activation.
      if (!roles.has("MD")) {

        const { data: onbRow } = await admin
          .from("onboarding").select("status").eq("employee_id", employee_id).maybeSingle();
        if (!onbRow || onbRow.status !== "APPROVED") {
          const { data: msgRow } = await admin
            .from("system_config").select("value").eq("scope", "GLOBAL").eq("key", "onboarding.block_message").maybeSingle();
          const msg = (msgRow?.value as string | undefined) ?? "Complete onboarding to activate your account";
          return json({ error: msg }, 403);
        }
      }

      const punch_in = typeof p.check_in === "string" && p.check_in ? p.check_in : null;
      const punch_out = typeof p.check_out === "string" && p.check_out ? p.check_out : null;

      const cfg = await loadConfig(admin);
      const shift = await loadShiftFor(employee_id, log_date);
      const computed = computeAttendance({ date: log_date, punch_in, punch_out, shift }, cfg);

      // Check if log already existed (so we don't double-count side effects)
      const { data: existing } = await admin
        .from("attendance_logs")
        .select("id, raw_payload")
        .eq("employee_id", employee_id)
        .eq("log_date", log_date)
        .maybeSingle();

      const alreadyProcessed = !!(existing?.raw_payload && (existing.raw_payload as { side_effects?: unknown }).side_effects);

      let side: SideEffectResult = {
        fine_paise: 0, fine_level: 0, permission_id: null,
        short_work_count: 0, leaderboard_penalty_points: 0, capped: false,
      };

      if (!alreadyProcessed) {
        side = await applySideEffects(admin, employee_id, log_date, computed, cfg, userId);
      } else {
        // Preserve previous side effects for display
        const prev = (existing!.raw_payload as { side_effects?: SideEffectResult }).side_effects;
        if (prev) side = prev;
      }

      const row = {
        employee_id,
        log_date,
        check_in: punch_in,
        check_out: punch_out,
        status: computed.status,
        source: "MANUAL",
        notes: typeof p.notes === "string" ? p.notes : null,
        raw_payload: {
          computed: {
            late_minutes: computed.late_minutes,
            worked_minutes: computed.worked_minutes,
            scheduled_minutes: computed.scheduled_minutes,
            fine_paise: side.fine_paise,
            short_work: computed.short_work,
            needs_permission: computed.needs_permission,
            reason: computed.reason,
          },
          side_effects: side,
          shift: shift ?? null,
          actor: userId,
        },
      };

      if (existing?.id) {
        const { data, error } = await admin
          .from("attendance_logs")
          .update(row)
          .eq("id", existing.id)
          .select("*")
          .single();
        if (error) throw error;
        void triggerLeaderboardRecompute(employee_id, log_date);
        return json({ data, computed: row.raw_payload.computed, side_effects: side });
      }

      const { data, error } = await admin.from("attendance_logs").insert(row).select("*").single();
      if (error) throw error;
      void triggerLeaderboardRecompute(employee_id, log_date);
      return json({ data, computed: row.raw_payload.computed, side_effects: side });
    }

    if (body.action === "preview") {
      const employee_id = typeof body.employeeId === "string" ? body.employeeId : "";
      const log_date = typeof body.date === "string" ? body.date : "";
      if (!UUID_RE.test(employee_id) || !DATE_RE.test(log_date)) return json({ error: "Invalid input" }, 400);
      if (!(await canViewEmployee(employee_id))) return json({ error: "Not allowed" }, 403);
      const cfg = await loadConfig(admin);
      const shift = await loadShiftFor(employee_id, log_date);
      const computed = computeAttendance(
        {
          date: log_date,
          punch_in: typeof body.check_in === "string" ? body.check_in : null,
          punch_out: typeof body.check_out === "string" ? body.check_out : null,
          shift,
        },
        cfg,
      );
      return json({ data: { computed, shift } });
    }

    // -------- Late permissions --------

    if (body.action === "permissions_list") {
      const fromDate = typeof body.fromDate === "string" ? body.fromDate : "";
      const toDate = typeof body.toDate === "string" ? body.toDate : "";
      if (!DATE_RE.test(fromDate) || !DATE_RE.test(toDate)) return json({ error: "Invalid date range" }, 400);
      let q = admin
        .from("late_permissions")
        .select("*")
        .gte("log_date", fromDate)
        .lte("log_date", toDate)
        .order("log_date", { ascending: false })
        .limit(500);

      if (canReadAll) {
        // all
      } else if (hasSubtree && myEmployeeId) {
        const { data: subs } = await admin.rpc("get_all_subordinates", { _manager_employee_id: myEmployeeId });
        const ids = ((subs ?? []) as Array<{ employee_id: string }>).map((s) => s.employee_id);
        ids.push(myEmployeeId);
        q = q.in("employee_id", ids);
      } else if (myEmployeeId) {
        q = q.eq("employee_id", myEmployeeId);
      } else {
        return json({ data: [] });
      }
      const { data, error } = await q;
      if (error) throw error;
      return json({ data: data ?? [] });
    }

    if (body.action === "permission_decide") {
      const id = typeof body.id === "string" ? body.id : "";
      const decision = body.decision === "APPROVED" || body.decision === "REJECTED" ? body.decision : null;
      if (!UUID_RE.test(id) || !decision) return json({ error: "Invalid input" }, 400);

      const { data: row } = await admin.from("late_permissions").select("*").eq("id", id).maybeSingle();
      if (!row) return json({ error: "Not found" }, 404);
      if (!(await canManageEmployee(row.employee_id as string))) return json({ error: "Not allowed" }, 403);

      const { data, error } = await admin.from("late_permissions").update({
        status: decision,
        approver_id: myEmployeeId,
        approver_comment: typeof body.comment === "string" ? body.comment : null,
      }).eq("id", id).select("*").single();
      if (error) throw error;
      return json({ data });
    }

    if (body.action === "permission_compensate") {
      const id = typeof body.id === "string" ? body.id : "";
      const compensatedOn = typeof body.compensated_on === "string" ? body.compensated_on : new Date().toISOString().slice(0, 10);
      if (!UUID_RE.test(id) || !DATE_RE.test(compensatedOn)) return json({ error: "Invalid input" }, 400);
      const { data: row } = await admin.from("late_permissions").select("*").eq("id", id).maybeSingle();
      if (!row) return json({ error: "Not found" }, 404);
      const empId = row.employee_id as string;
      const isOwn = myEmployeeId && empId === myEmployeeId;
      if (!isOwn && !(await canManageEmployee(empId))) return json({ error: "Not allowed" }, 403);
      // Same-month rule
      if (compensatedOn.slice(0, 7) !== (row.log_date as string).slice(0, 7)) {
        return json({ error: "Compensation must happen within the same month as the late arrival.", kind: "validation" });
      }
      const { data, error } = await admin.from("late_permissions").update({
        compensated: true,
        compensated_on: compensatedOn,
      }).eq("id", id).select("*").single();
      if (error) throw error;
      return json({ data });
    }

    if (body.action === "fine_state") {
      const employeeId = typeof body.employeeId === "string" ? body.employeeId : (myEmployeeId ?? "");
      const year = Number(body.year) || new Date().getFullYear();
      const month = Number(body.month) || (new Date().getMonth() + 1);
      if (!UUID_RE.test(employeeId)) return json({ error: "Invalid employee id" }, 400);
      if (!(await canViewEmployee(employeeId))) return json({ error: "Not allowed" }, 403);
      const { data } = await admin
        .from("attendance_fine_state")
        .select("*")
        .eq("employee_id", employeeId)
        .eq("period_year", year)
        .eq("period_month", month)
        .maybeSingle();
      return json({ data: data ?? null });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("attendance-admin failed", error);
    const msg = (error as { message?: string })?.message ?? "Something went wrong.";
    return json({ error: msg }, 400);
  }
});
