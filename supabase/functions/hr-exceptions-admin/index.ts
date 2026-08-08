// HR Attendance Exceptions — scan + list + acknowledge.
// Called by cron (service-role) for scan; called by HR/MD from the UI for list + acknowledge.
import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const READ_ROLES = new Set(["MD", "HR"]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

type Flag = {
  employee_id: string;
  outlet_id: string | null;
  flag_type: "CHRONIC_LATE" | "UNAPPROVED_ABSENCE" | "OT_OVER_LIMIT" | "ABSCONDING_RISK";
  period_start: string;
  period_end: string;
  days_flagged: number;
  metric: Record<string, unknown>;
};

function ymd(d: Date): string { return d.toISOString().slice(0, 10); }
function firstOfMonth(d: Date) { return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); }
function lastOfMonth(d: Date) { return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)); }

async function loadOtLimit(admin: ReturnType<typeof createClient>): Promise<number> {
  const { data } = await admin.from("system_config").select("value")
    .eq("scope", "GLOBAL").eq("is_active", true)
    .eq("key", "attendance.ot_monthly_flag_minutes").maybeSingle();
  const raw = data?.value;
  const n = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 1200;
}

async function upsertFlag(admin: ReturnType<typeof createClient>, f: Flag): Promise<{ inserted: boolean; already_open: boolean }> {
  // Skip re-open if there's an ACKNOWLEDGED flag for the same window and metric hasn't worsened materially.
  const { data: existing } = await admin
    .from("hr_exceptions")
    .select("id, status, days_flagged, metric")
    .eq("employee_id", f.employee_id)
    .eq("flag_type", f.flag_type)
    .eq("period_start", f.period_start)
    .maybeSingle();
  if (existing) {
    if (existing.status === "ACKNOWLEDGED" && existing.days_flagged >= f.days_flagged) {
      return { inserted: false, already_open: false };
    }
    // Update metric / days but leave status alone unless RESOLVED (re-open).
    const patch: Record<string, unknown> = {
      days_flagged: f.days_flagged,
      metric: f.metric,
      period_end: f.period_end,
      outlet_id: f.outlet_id,
    };
    if (existing.status === "RESOLVED") patch.status = "OPEN";
    await admin.from("hr_exceptions").update(patch).eq("id", existing.id);
    return { inserted: false, already_open: existing.status === "OPEN" };
  }
  const { error } = await admin.from("hr_exceptions").insert({ ...f, status: "OPEN" });
  if (error) { console.warn("insert flag error", error.message); return { inserted: false, already_open: false }; }
  return { inserted: true, already_open: false };
}

async function notifyHr(admin: ReturnType<typeof createClient>, title: string, body: string, link = "/attendance") {
  const { data: hrRoles } = await admin.from("user_roles").select("user_id").in("role", ["HR", "MD"]);
  const users = new Set((hrRoles ?? []).map((r) => r.user_id as string));
  const rows = [...users].map((uid) => ({
    recipient_user_id: uid, category: "hr_attendance_exception",
    title, body, link,
  }));
  if (rows.length) await admin.from("notifications").insert(rows);
}

async function notifyManager(admin: ReturnType<typeof createClient>, employeeId: string, title: string, body: string) {
  const { data: emp } = await admin.from("employees").select("reporting_manager_id").eq("id", employeeId).maybeSingle();
  const mgrId = emp?.reporting_manager_id as string | null | undefined;
  if (!mgrId) return;
  const { data: mgr } = await admin.from("employees").select("user_id").eq("id", mgrId).maybeSingle();
  const uid = mgr?.user_id as string | null | undefined;
  if (!uid) return;
  await admin.from("notifications").insert({
    recipient_user_id: uid, category: "hr_attendance_exception",
    title, body, link: "/attendance",
  });
}

async function runScan(admin: ReturnType<typeof createClient>) {
  const otLimit = await loadOtLimit(admin);
  const today = new Date();
  const scanFrom = new Date(today); scanFrom.setUTCDate(today.getUTCDate() - 45);

  const { data: emps } = await admin
    .from("employees")
    .select("id, location_id, first_name, last_name")
    .eq("is_deleted", false)
    .eq("employment_status", "ACTIVE");
  const employees = (emps ?? []) as Array<{ id: string; location_id: string | null; first_name: string; last_name: string }>;

  const summary = { scanned: employees.length, new_flags: 0, notifications: 0 };

  for (const emp of employees) {
    const empName = `${emp.first_name} ${emp.last_name}`.trim();

    // Pull attendance for the window
    const { data: logs } = await admin
      .from("attendance_logs")
      .select("log_date, status")
      .eq("employee_id", emp.id)
      .gte("log_date", ymd(scanFrom))
      .lte("log_date", ymd(today))
      .order("log_date", { ascending: true });
    const rows = (logs ?? []) as Array<{ log_date: string; status: string }>;
    const byDate = new Map(rows.map((r) => [r.log_date, r.status]));

    // Approved leave dates for absconding calc
    const { data: leaves } = await admin
      .from("leave_requests")
      .select("start_date, end_date, status")
      .eq("employee_id", emp.id)
      .in("status", ["APPROVED", "PENDING"])
      .lte("start_date", ymd(today))
      .gte("end_date", ymd(scanFrom));
    const leaveDates = new Set<string>();
    for (const l of (leaves ?? []) as Array<{ start_date: string; end_date: string }>) {
      const s = new Date(l.start_date), e = new Date(l.end_date);
      for (let d = new Date(s); d <= e; d.setUTCDate(d.getUTCDate() + 1)) leaveDates.add(ymd(d));
    }

    // (a) CHRONIC_LATE — count LATE per calendar month within window
    const lateByMonth = new Map<string, number>();
    for (const r of rows) if (r.status === "LATE") {
      const k = r.log_date.slice(0, 7); // YYYY-MM
      lateByMonth.set(k, (lateByMonth.get(k) ?? 0) + 1);
    }
    for (const [ym, count] of lateByMonth) {
      if (count >= 3) {
        const start = `${ym}-01`;
        const end = ymd(lastOfMonth(new Date(`${ym}-01T00:00:00Z`)));
        const res = await upsertFlag(admin, {
          employee_id: emp.id, outlet_id: emp.location_id,
          flag_type: "CHRONIC_LATE", period_start: start, period_end: end,
          days_flagged: count, metric: { late_count: count, month: ym },
        });
        if (res.inserted) {
          summary.new_flags++;
          await notifyHr(admin, `Chronic late — ${empName}`, `${count} late punches in ${ym}`);
          summary.notifications++;
        }
      }
    }

    // (b) UNAPPROVED_ABSENCE — ≥2 consecutive ABSENT with no leave
    // (c) ABSCONDING_RISK — 5+ consecutive days with no punch AND no leave
    // Walk day-by-day
    let absentStreak = 0; let absentStart: string | null = null;
    let noPunchStreak = 0; let noPunchStart: string | null = null;
    for (let d = new Date(scanFrom); d <= today; d.setUTCDate(d.getUTCDate() + 1)) {
      const key = ymd(d);
      const status = byDate.get(key);
      const onLeave = leaveDates.has(key);

      // Absent streak (explicit ABSENT status, no leave)
      if (status === "ABSENT" && !onLeave) {
        if (absentStreak === 0) absentStart = key;
        absentStreak++;
      } else {
        if (absentStreak >= 2 && absentStart) {
          const res = await upsertFlag(admin, {
            employee_id: emp.id, outlet_id: emp.location_id,
            flag_type: "UNAPPROVED_ABSENCE", period_start: absentStart, period_end: ymd(new Date(d.getTime() - 86400000)),
            days_flagged: absentStreak, metric: { consecutive_days: absentStreak },
          });
          if (res.inserted) {
            summary.new_flags++;
            await notifyHr(admin, `Unapproved absence — ${empName}`, `${absentStreak} consecutive days from ${absentStart}`);
            await notifyManager(admin, emp.id, `Unapproved absence — ${empName}`, `${absentStreak} consecutive days from ${absentStart}`);
            summary.notifications += 2;
          }
        }
        absentStreak = 0; absentStart = null;
      }

      // No-punch streak: no attendance row (or ABSENT) AND no leave
      const hasPunch = status && !["ABSENT"].includes(status);
      if (!hasPunch && !onLeave) {
        if (noPunchStreak === 0) noPunchStart = key;
        noPunchStreak++;
      } else {
        if (noPunchStreak >= 5 && noPunchStart) {
          const res = await upsertFlag(admin, {
            employee_id: emp.id, outlet_id: emp.location_id,
            flag_type: "ABSCONDING_RISK", period_start: noPunchStart, period_end: ymd(new Date(d.getTime() - 86400000)),
            days_flagged: noPunchStreak, metric: { consecutive_days: noPunchStreak },
          });
          if (res.inserted) {
            summary.new_flags++;
            await notifyHr(admin, `Absconding risk — ${empName}`, `No punch or leave for ${noPunchStreak} days from ${noPunchStart}`);
            summary.notifications++;
          }
        }
        noPunchStreak = 0; noPunchStart = null;
      }
    }
    // Trailing streaks
    if (absentStreak >= 2 && absentStart) {
      const res = await upsertFlag(admin, {
        employee_id: emp.id, outlet_id: emp.location_id,
        flag_type: "UNAPPROVED_ABSENCE", period_start: absentStart, period_end: ymd(today),
        days_flagged: absentStreak, metric: { consecutive_days: absentStreak, ongoing: true },
      });
      if (res.inserted) {
        summary.new_flags++;
        await notifyHr(admin, `Unapproved absence — ${empName}`, `${absentStreak} consecutive days from ${absentStart}`);
        await notifyManager(admin, emp.id, `Unapproved absence — ${empName}`, `${absentStreak} consecutive days from ${absentStart}`);
        summary.notifications += 2;
      }
    }
    if (noPunchStreak >= 5 && noPunchStart) {
      const res = await upsertFlag(admin, {
        employee_id: emp.id, outlet_id: emp.location_id,
        flag_type: "ABSCONDING_RISK", period_start: noPunchStart, period_end: ymd(today),
        days_flagged: noPunchStreak, metric: { consecutive_days: noPunchStreak, ongoing: true },
      });
      if (res.inserted) {
        summary.new_flags++;
        await notifyHr(admin, `Absconding risk — ${empName}`, `No punch or leave for ${noPunchStreak} days from ${noPunchStart}`);
        summary.notifications++;
      }
    }

    // (d) OT_OVER_LIMIT — approved weekly-off work minutes per calendar month
    const monthStart = firstOfMonth(today);
    const { data: ots } = await admin
      .from("weekoff_work_requests")
      .select("work_date")
      .eq("employee_id", emp.id)
      .eq("status", "APPROVED")
      .gte("work_date", ymd(monthStart))
      .lte("work_date", ymd(today));
    if ((ots?.length ?? 0) > 0) {
      // Look up worked_minutes from attendance_logs for those dates
      const dates = (ots ?? []).map((r) => r.work_date as string);
      const { data: aRows } = await admin.from("attendance_logs")
        .select("worked_minutes, log_date")
        .eq("employee_id", emp.id)
        .in("log_date", dates);
      const minutes = ((aRows ?? []) as Array<{ worked_minutes: number | null }>)
        .reduce((s, r) => s + (r.worked_minutes ?? 0), 0);
      if (minutes > otLimit) {
        const res = await upsertFlag(admin, {
          employee_id: emp.id, outlet_id: emp.location_id,
          flag_type: "OT_OVER_LIMIT",
          period_start: ymd(monthStart), period_end: ymd(lastOfMonth(today)),
          days_flagged: dates.length, metric: { ot_minutes: minutes, limit: otLimit, days: dates.length },
        });
        if (res.inserted) {
          summary.new_flags++;
          await notifyHr(admin, `OT over limit — ${empName}`, `${Math.round(minutes / 60)}h approved this month (>${Math.round(otLimit / 60)}h)`, "/time/weekoff-work");
          summary.notifications++;
        }
      }
    }
  }
  return summary;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !svc) return json({ error: "Server not configured" }, 500);
  const admin = createClient(url, svc, { auth: { autoRefreshToken: false, persistSession: false } });

  const body = await req.json().catch(() => null);
  if (!isObject(body) || typeof body.action !== "string") return json({ error: "Invalid request" }, 400);

  // `scan` is invoked nightly by pg_cron/service-role and must NOT be reachable
  // by anonymous callers over the public internet. Require the service-role key
  // (or an authenticated HR/MD user) before running it.
  const authHeader = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const isServiceCall = authHeader.length > 0 && authHeader === svc;

  let userId: string | null = null;
  let roles = new Set<string>();
  if (!isServiceCall) {
    if (!authHeader) return json({ error: "Please sign in again" }, 401);
    const auth = createClient(url, anon, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: claims, error: claimsErr } = await auth.auth.getClaims(authHeader);
    userId = claims?.claims?.sub ?? null;
    if (claimsErr || !userId) return json({ error: "Please sign in again" }, 401);
    const { data: roleRows } = await admin.from("user_roles").select("role").eq("user_id", userId);
    roles = new Set((roleRows ?? []).map((r) => r.role as string));
  }
  const canRead = isServiceCall || [...roles].some((r) => READ_ROLES.has(r));
  // `scan` is a privileged, notification-generating action — only cron
  // (service-role) or an HR/MD user may trigger it.
  if (body.action === "scan" && !canRead) {
    return json({ error: "Forbidden" }, 403);
  }


  try {
    switch (body.action) {
      case "scan": {
        const result = await runScan(admin);
        return json({ data: result });
      }
      case "list": {
        if (!canRead) return json({ error: "HR/MD only" }, 403);
        const status = typeof body.status === "string" ? body.status : null;
        const flagType = typeof body.flag_type === "string" ? body.flag_type : null;
        let q = admin.from("hr_exceptions").select(
          "*, employees:employees!hr_exceptions_employee_id_fkey(id, first_name, last_name, employee_code, location_id), outlet:locations!hr_exceptions_outlet_id_fkey(id, name)"
        ).order("created_at", { ascending: false }).limit(500);
        if (status) q = q.eq("status", status);
        if (flagType) q = q.eq("flag_type", flagType);
        const { data, error } = await q;
        if (error) throw error;
        return json({ data });
      }
      case "acknowledge": {
        if (!canRead) return json({ error: "HR/MD only" }, 403);
        const id = String(body.id ?? "");
        if (!UUID_RE.test(id)) return json({ error: "id required" }, 400);
        const notes = typeof body.notes === "string" ? body.notes : null;
        const { data, error } = await admin.from("hr_exceptions").update({
          status: "ACKNOWLEDGED",
          acknowledged_by: userId,
          acknowledged_at: new Date().toISOString(),
          notes,
        }).eq("id", id).select("*").single();
        if (error) throw error;
        return json({ data });
      }
      case "resolve": {
        if (!canRead) return json({ error: "HR/MD only" }, 403);
        const id = String(body.id ?? "");
        if (!UUID_RE.test(id)) return json({ error: "id required" }, 400);
        const { data, error } = await admin.from("hr_exceptions").update({
          status: "RESOLVED",
          acknowledged_by: userId,
          acknowledged_at: new Date().toISOString(),
        }).eq("id", id).select("*").single();
        if (error) throw error;
        return json({ data });
      }
      default:
        return json({ error: `Unknown action: ${body.action}` }, 400);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unexpected error";
    console.error("[hr-exceptions-admin]", msg);
    return json({ error: msg }, 500);
  }
});
