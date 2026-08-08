// QA harness — admin-only. Injects 3 deterministic test employees (QA001/QA002/QA003)
// with attendance, advance, exit, and disciplinary data, runs payroll simulation,
// and cleans up. Never touches non-QA rows.
import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ADMIN_ROLES = new Set(["MD", "MANAGER"]);
const QA_CODES = ["QA001", "QA002", "QA003"] as const;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}
function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

interface QaEmployeeSpec {
  code: string;
  first_name: string;
  last_name: string;
  employment_type: "R" | "NR";
  ctc_paise: number;
  presentDays: number;
  absentDays: number;
  absentAtEnd: boolean;
  withAdvancePaise?: number;
  withExit?: boolean;
  withDiscL2?: boolean;
}

const SPECS: QaEmployeeSpec[] = [
  { code: "QA001", first_name: "Aarav", last_name: "Perfect", employment_type: "R", ctc_paise: 3000000, presentDays: 30, absentDays: 0, absentAtEnd: false },
  { code: "QA002", first_name: "Bhavya", last_name: "Problem", employment_type: "R", ctc_paise: 3000000, presentDays: 25, absentDays: 5, absentAtEnd: false, withAdvancePaise: 4000000 },
  { code: "QA003", first_name: "Chandra", last_name: "Flight", employment_type: "NR", ctc_paise: 2800000, presentDays: 26, absentDays: 4, absentAtEnd: true, withExit: true, withDiscL2: true },
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: "Server not configured" }, 500);

  const authHeader = req.headers.get("authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Not authenticated" }, 401);

  const authClient = createClient(supabaseUrl, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: claims, error: claimsErr } = await authClient.auth.getClaims(token);
  const userId = claims?.claims?.sub;
  if (claimsErr || !userId) return json({ error: "Not authenticated" }, 401);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  const { data: roleRows } = await admin.from("user_roles").select("role").eq("user_id", userId);
  const roles = new Set((roleRows ?? []).map((r) => r.role as string));
  const isAdmin = [...roles].some((r) => ADMIN_ROLES.has(r));
  if (!isAdmin) return json({ error: "Admins only" }, 403);

  const body = await req.json().catch(() => null) as { action?: string } | null;
  const action = body?.action;

  try {
    if (action === "status") return json({ data: await status(admin) });
    if (action === "inject") return json({ data: await inject(admin) });
    if (action === "clear") return json({ data: await clear(admin) });
    if (action === "simulatePayroll") return json({ data: await simulate(admin, supabaseUrl, authHeader) });
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error("qa-harness error", e);
    return json({ error: (e as Error).message ?? "QA harness failed" }, 500);
  }
});

async function status(admin: ReturnType<typeof createClient>) {
  const { data: emps } = await admin.from("employees").select("id,employee_code,first_name,last_name,employment_type,ctc_paise,status").in("employee_code", QA_CODES as unknown as string[]);
  return { employees: emps ?? [] };
}

async function inject(admin: ReturnType<typeof createClient>) {
  const results: Record<string, unknown> = {};

  for (const s of SPECS) {
    // Upsert employee
    const { data: existing } = await admin.from("employees").select("id").eq("employee_code", s.code).maybeSingle();
    let empId = existing?.id as string | undefined;
    if (!empId) {
      const { data: inserted, error } = await admin.from("employees").insert({
        employee_code: s.code,
        first_name: s.first_name,
        last_name: s.last_name,
        email: null,
        date_of_joining: ymd(daysAgo(365)),
        employment_type: s.employment_type,
        ctc_paise: s.ctc_paise,
        status: "ACTIVE",
        lifecycle_stage: "ACTIVE",
        intended_role: "IC",
      }).select("id").single();
      if (error) throw error;
      empId = inserted!.id as string;
    } else {
      await admin.from("employees").update({
        first_name: s.first_name,
        last_name: s.last_name,
        employment_type: s.employment_type,
        ctc_paise: s.ctc_paise,
        status: "ACTIVE",
        is_deleted: false,
      }).eq("id", empId);
    }

    // Payroll settings (defaults)
    await admin.from("employee_payroll_settings").upsert({
      employee_id: empId,
      pf_enabled: false,
      esi_enabled: false,
      abscond: false,
      payroll_locked: false,
    }, { onConflict: "employee_id" });

    // Wipe & re-seed attendance for the last 30 days
    const start = ymd(daysAgo(29));
    const end = ymd(new Date());
    await admin.from("attendance_logs").delete().eq("employee_id", empId).gte("log_date", start).lte("log_date", end);

    const rows: Array<Record<string, unknown>> = [];
    // Decide which days are absent. If absentAtEnd, last N days are ABSENT; otherwise last N days as ABSENT too but not "consecutive at end".
    // Simplest: mark last `absentDays` days as ABSENT when absentAtEnd, else spread across last 5 slots (day 5..9 from today).
    for (let i = 29; i >= 0; i--) {
      const d = ymd(daysAgo(i));
      let status: string = "PRESENT";
      if (s.absentAtEnd) {
        if (i < s.absentDays) status = "ABSENT";
      } else {
        // Absents on i=5..(5+absentDays-1)
        if (i >= 5 && i < 5 + s.absentDays) status = "ABSENT";
      }
      rows.push({
        employee_id: empId,
        log_date: d,
        status,
        source: "MANUAL",
        notes: "QA_HARNESS",
      });
    }
    if (rows.length) {
      const { error } = await admin.from("attendance_logs").insert(rows);
      if (error) throw error;
    }

    // Salary advance
    await admin.from("salary_advances").delete().eq("employee_id", empId);
    if (s.withAdvancePaise && s.withAdvancePaise > 0) {
      const months = 4;
      await admin.from("salary_advances").insert({
        employee_id: empId,
        amount_paise: s.withAdvancePaise,
        recovery_months: months,
        per_month_paise: Math.round(s.withAdvancePaise / months),
        recovered_paise: 0,
        reason: "QA harness pending advance",
        status: "pending_nominee",
        notes: "QA_HARNESS",
      });

    }

    // Exit request
    await admin.from("exit_requests").delete().eq("employee_id", empId);
    if (s.withExit) {
      await admin.from("exit_requests").insert({
        employee_id: empId,
        exit_type: "RESIGNATION",
        status: "PENDING_HR",
        resignation_date: ymd(new Date()),
        requested_lwd: ymd(daysAgo(-30)),
        notice_days_required: 30,
        notice_days_served: 0,
        reason: "QA harness — flight risk",
        remarks: "QA_HARNESS",
      });
    }

    // Disciplinary
    await admin.from("disciplinary_logs").delete().eq("employee_id", empId);
    if (s.withDiscL2) {
      await admin.from("disciplinary_logs").insert({
        employee_id: empId,
        severity: "WRITTEN",
        level: "L2",
        incident_date: ymd(daysAgo(1)),
        description: "QA_HARNESS — 4 consecutive unapproved absences",
        action_taken: "L2 memo issued",
        fine_paise: 50000,
      });
    }

    results[s.code] = { employee_id: empId, seededAttendance: rows.length };
  }
  return { injected: results };
}

async function clear(admin: ReturnType<typeof createClient>) {
  const { data: emps } = await admin.from("employees").select("id,employee_code,user_id,code_login_user_id").in("employee_code", QA_CODES as unknown as string[]);
  const ids = (emps ?? []).map((e) => e.id as string);
  if (ids.length === 0) return { cleared: 0 };

  // Child tables — some cascade via FK, but be explicit for safety.
  await admin.from("attendance_logs").delete().in("employee_id", ids);
  await admin.from("advance_recoveries").delete().in("employee_id", ids);
  await admin.from("salary_advances").delete().in("employee_id", ids);
  await admin.from("disciplinary_logs").delete().in("employee_id", ids);
  await admin.from("welfare_fund_entries").delete().in("employee_id", ids);
  await admin.from("payroll_records").delete().in("employee_id", ids);
  await admin.from("exit_requests").delete().in("employee_id", ids);
  await admin.from("employee_payroll_settings").delete().in("employee_id", ids);
  await admin.from("employee_appraisal_state").delete().in("employee_id", ids);
  await admin.from("leaderboard_scores").delete().in("employee_id", ids);
  await admin.from("employees").delete().in("id", ids);
  return { cleared: ids.length };
}

async function simulate(admin: ReturnType<typeof createClient>, supabaseUrl: string, authHeader: string) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  const { data: emps } = await admin.from("employees").select("id,employee_code,first_name,last_name,employment_type,ctc_paise").in("employee_code", QA_CODES as unknown as string[]);
  if (!emps || emps.length === 0) return { error: "No QA employees found. Run Inject first." };

  const out: Record<string, unknown> = {};
  for (const emp of emps) {
    // Attendance summary directly from DB (for the "expected" side)
    const { data: att } = await admin.from("attendance_logs").select("status").eq("employee_id", emp.id).gte("log_date", ymd(daysAgo(29))).lte("log_date", ymd(now));
    const present = (att ?? []).filter((r) => r.status === "PRESENT" || r.status === "HALF_DAY").length;
    const absent = (att ?? []).filter((r) => r.status === "ABSENT").length;

    // Active advances
    const { data: advs } = await admin.from("salary_advances").select("amount_paise,per_month_paise,recovered_paise,status").eq("employee_id", emp.id);
    const advanceDeduction = (advs ?? []).reduce((sum, a) => {
      const remaining = Math.max(0, Number(a.amount_paise) - Number(a.recovered_paise));
      return sum + Math.min(Number(a.per_month_paise) || remaining, remaining);
    }, 0);

    // Call real payroll-admin for the calculation
    let payrollResult: unknown = null;
    let payrollError: string | null = null;
    try {
      const resp = await fetch(`${supabaseUrl}/functions/v1/payroll-admin`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": authHeader },
        body: JSON.stringify({ action: "calculate", employee_id: emp.id, year, month }),
      });
      const body = await resp.json();
      if (!resp.ok) payrollError = body?.error ?? `HTTP ${resp.status}`;
      else payrollResult = body?.data ?? body;
    } catch (e) {
      payrollError = (e as Error).message;
    }

    const monthly = Number(emp.ctc_paise) || 0;
    const dailyWage = Math.floor(monthly / 30);
    const expectedNet = Math.max(0, monthly - absent * dailyWage - advanceDeduction);

    out[emp.employee_code as string] = {
      employee_id: emp.id,
      name: `${emp.first_name} ${emp.last_name}`,
      employment_type: emp.employment_type,
      monthlyCtcPaise: monthly,
      dailyWagePaise: dailyWage,
      presentDays: present,
      absentDays: absent,
      advanceDeductionPaise: advanceDeduction,
      expectedNetPaise: expectedNet,
      payrollResult,
      payrollError,
    };
  }
  return { year, month, results: out };
}
