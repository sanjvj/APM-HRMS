// Payroll processor — single endpoint, action-routed.
// All calculation logic lives here. The frontend never computes salary.
//
// Actions:
//   config           -> returns payroll system_config + components
//   calculate        -> dry-run computation for an employee/month/year
//   process          -> compute + upsert payroll_records (status PROCESSED)
//                       Also: writes welfare_fund_entries, advance_recoveries.
//   list             -> list payroll_records (scoped by role)
//   payslip          -> single payroll_records row with components breakdown
//   mark_paid        -> mark a record PAID
//   settings_get     -> fetch employee_payroll_settings
//   settings_upsert  -> admin: update PF/ESI/abscond/lock toggles
//   welfare_summary  -> totals per source / per month for welfare dashboard
import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ADMIN_ROLES = new Set(["MD", "MANAGER"]);
const READ_ALL_ROLES = new Set(["MD", "MANAGER", "HR"]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const validationError = (message: string) => json({ error: message, kind: "validation" });

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PayrollConfig {
  standard_working_days: number;
  lop_base: "GROSS" | "BASIC_HRA";
  allow_manager_view: boolean;
  daily_rate_divisor: number;
  l2_memo_fine_paise: number;
  short_work_penalty_paise: number;
}

// Outlet policy (30-day model): monthly salary covers 26 working days + 4 paid weekly offs.
// Daily rate = monthly / 30 for BOTH Resident and Non-Resident employees.
const DEFAULT_CONFIG: PayrollConfig = {
  standard_working_days: 30,
  lop_base: "GROSS",
  allow_manager_view: false,
  daily_rate_divisor: 30,
  l2_memo_fine_paise: 50000,
  short_work_penalty_paise: 10000,
};

async function loadConfig(admin: ReturnType<typeof createClient>): Promise<PayrollConfig> {
  const keys = Object.keys(DEFAULT_CONFIG).map((k) => `payroll.${k}`);
  const { data } = await admin
    .from("system_config")
    .select("key, value")
    .eq("scope", "GLOBAL")
    .eq("is_active", true)
    .in("key", keys);
  const cfg: PayrollConfig = { ...DEFAULT_CONFIG };
  for (const row of data ?? []) {
    const k = (row.key as string).replace("payroll.", "") as keyof PayrollConfig;
    const raw = row.value as unknown;
    if (k === "lop_base" && (raw === "GROSS" || raw === "BASIC_HRA")) {
      cfg.lop_base = raw;
    } else if (k === "allow_manager_view") {
      cfg.allow_manager_view = raw === true || raw === "true";
    } else {
      const n = typeof raw === "number" ? raw : Number(raw);
      if (Number.isFinite(n) && n >= 0) (cfg as Record<string, number>)[k as string] = n;
    }
  }
  return cfg;
}

interface PayrollComponent {
  code: string;
  name: string;
  type: "EARNING" | "DEDUCTION";
  calculation_type: "FIXED" | "PERCENTAGE" | "FORMULA";
  display_order: number;
  is_taxable: boolean;
  config_json: Record<string, unknown>;
}

async function loadComponents(admin: ReturnType<typeof createClient>): Promise<PayrollComponent[]> {
  const { data, error } = await admin
    .from("payroll_components")
    .select("code, name, type, calculation_type, display_order, is_taxable, config_json")
    .eq("is_active", true)
    .order("type")
    .order("display_order");
  if (error) throw error;
  return (data ?? []) as PayrollComponent[];
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

interface AttendanceSummary {
  total_days: number;
  present_days: number;
  leave_days_paid: number;
  lop_days: number;
  fines_paise: number;
  late_fines_paise: number;
  short_work_count: number;
  short_work_penalty_paise: number;
  l2_memos: number;
  l2_fines_paise: number;
  disciplinary_fines_paise: number;
  approved_weekoff_worked_days: number;
}

async function summarizeAttendance(
  admin: ReturnType<typeof createClient>,
  employeeId: string,
  year: number,
  month: number,
  cfg: PayrollConfig,
): Promise<AttendanceSummary> {
  const total = daysInMonth(year, month);
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const to = `${year}-${String(month).padStart(2, "0")}-${String(total).padStart(2, "0")}`;

  const { data: logs } = await admin
    .from("attendance_logs")
    .select("status, raw_payload")
    .eq("employee_id", employeeId)
    .gte("log_date", from)
    .lte("log_date", to);

  let present = 0, leave = 0, late_fines = 0;
  for (const r of (logs ?? []) as Array<{ status: string; raw_payload: { computed?: { fine_paise?: number } } | null }>) {
    if (r.status === "PRESENT" || r.status === "WFH" || r.status === "LATE") present += 1;
    else if (r.status === "HALF_DAY") present += 0.5;
    else if (r.status === "LEAVE" || r.status === "HOLIDAY") leave += 1;
    const f = Number(r.raw_payload?.computed?.fine_paise ?? 0);
    if (Number.isFinite(f)) late_fines += f;
  }

  // Approved unpaid leaves overlapping the month → LOP days
  const { data: leaves } = await admin
    .from("leave_requests")
    .select("leave_type, start_date, end_date, days, status")
    .eq("employee_id", employeeId)
    .eq("status", "APPROVED")
    .lte("start_date", to)
    .gte("end_date", from);

  let lop = 0;
  for (const lr of (leaves ?? []) as Array<{ leave_type: string; start_date: string; end_date: string; days: number }>) {
    if (lr.leave_type !== "UNPAID" && lr.leave_type !== "LOP") continue;
    const s = lr.start_date < from ? from : lr.start_date;
    const e = lr.end_date > to ? to : lr.end_date;
    const d = Math.max(0, (new Date(e + "T00:00:00Z").getTime() - new Date(s + "T00:00:00Z").getTime()) / 86400000 + 1);
    lop += d;
  }

  // Uncompensated late permissions → 0.5 LOP each
  const { data: perms } = await admin
    .from("late_permissions")
    .select("compensated, status")
    .eq("employee_id", employeeId)
    .gte("log_date", from)
    .lte("log_date", to);
  for (const p of (perms ?? []) as Array<{ compensated: boolean; status: string }>) {
    if (!p.compensated && p.status !== "REJECTED") lop += 0.5;
  }

  // Authoritative late fine total + short-work count from attendance_fine_state
  const { data: fs } = await admin
    .from("attendance_fine_state")
    .select("total_fine_paise, short_work_count")
    .eq("employee_id", employeeId)
    .eq("period_year", year)
    .eq("period_month", month)
    .maybeSingle();
  let short_work_count = 0;
  if (fs) {
    const t = Number(fs.total_fine_paise);
    if (Number.isFinite(t)) late_fines = t;
    const s = Number(fs.short_work_count);
    if (Number.isFinite(s)) short_work_count = s;
  }

  // Disciplinary fines for the month (all levels)
  const { data: disc } = await admin
    .from("disciplinary_logs")
    .select("level, fine_paise, incident_date, is_deleted")
    .eq("employee_id", employeeId)
    .gte("incident_date", from)
    .lte("incident_date", to);
  let disciplinary_fines = 0, l2_memos = 0, l2_fines = 0;
  for (const d of (disc ?? []) as Array<{ level: string; fine_paise: number; is_deleted: boolean }>) {
    if (d.is_deleted) continue;
    const f = Number(d.fine_paise ?? 0);
    if (Number.isFinite(f) && f > 0) disciplinary_fines += f;
    if (d.level === "L2") {
      l2_memos += 1;
      l2_fines += Number.isFinite(f) && f > 0 ? f : cfg.l2_memo_fine_paise;
    }
  }
  // If no fine_paise on L2 row, ensure default kicks in
  if (l2_memos > 0 && l2_fines === 0) l2_fines = l2_memos * cfg.l2_memo_fine_paise;

  const short_penalty = short_work_count * cfg.short_work_penalty_paise;

  // Approved weekly-off work → extra day wage
  const { data: wowr } = await admin
    .from("weekoff_work_requests")
    .select("work_date, status")
    .eq("employee_id", employeeId)
    .eq("status", "APPROVED")
    .gte("work_date", from)
    .lte("work_date", to);
  const approved_weekoff_worked_days = (wowr ?? []).length;

  return {
    total_days: total,
    present_days: present,
    leave_days_paid: leave,
    lop_days: lop,
    fines_paise: late_fines + l2_fines + short_penalty + Math.max(0, disciplinary_fines - l2_fines),
    late_fines_paise: late_fines,
    short_work_count,
    short_work_penalty_paise: short_penalty,
    l2_memos,
    l2_fines_paise: l2_fines,
    disciplinary_fines_paise: disciplinary_fines,
    approved_weekoff_worked_days,
  };
}

interface CalcLine {
  code: string;
  name: string;
  type: "EARNING" | "DEDUCTION";
  amount_paise: number;
  note?: string;
}

interface CalcResult {
  employee_id: string;
  period_year: number;
  period_month: number;
  attendance: AttendanceSummary;
  earnings: CalcLine[];
  deductions: CalcLine[];
  gross_paise: number;
  deductions_paise: number;
  net_paise: number;
  warnings: string[];
  abscond_forfeited?: boolean;
  pf_disabled?: boolean;
  esi_disabled?: boolean;
}

interface EmployeePayrollSettings {
  pf_enabled: boolean;
  esi_enabled: boolean;
  payroll_locked: boolean;
  abscond: boolean;
  lock_reason?: string | null;
}

const DEFAULT_SETTINGS: EmployeePayrollSettings = {
  pf_enabled: true, esi_enabled: true, payroll_locked: false, abscond: false,
};

async function loadSettings(
  admin: ReturnType<typeof createClient>,
  employeeId: string,
): Promise<EmployeePayrollSettings> {
  const { data } = await admin
    .from("employee_payroll_settings")
    .select("pf_enabled, esi_enabled, payroll_locked, abscond, lock_reason")
    .eq("employee_id", employeeId)
    .maybeSingle();
  if (!data) return { ...DEFAULT_SETTINGS };
  return data as EmployeePayrollSettings;
}

interface ActiveAdvance {
  id: string;
  per_month_paise: number;
  amount_paise: number;
  recovered_paise: number;
  fallback_to_attester: boolean;
  attester_employee_id: string | null;
}

async function loadActiveAdvances(
  admin: ReturnType<typeof createClient>,
  employeeId: string,
): Promise<ActiveAdvance[]> {
  const { data } = await admin
    .from("salary_advances")
    .select("id, per_month_paise, amount_paise, recovered_paise, fallback_to_attester, attester_employee_id")
    .eq("employee_id", employeeId)
    .eq("status", "approved");
  return ((data ?? []) as ActiveAdvance[]);

}

function readPercent(cfg: Record<string, unknown>, key = "percent"): number {
  const v = cfg[key];
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

function calcPayroll(args: {
  ctcPaise: number;
  attendance: AttendanceSummary;
  components: PayrollComponent[];
  cfg: PayrollConfig;
  settings: EmployeePayrollSettings;
}): { earnings: CalcLine[]; deductions: CalcLine[]; gross: number; ded: number; net: number; warnings: string[] } {
  const { ctcPaise, attendance, components, cfg, settings } = args;
  const warnings: string[] = [];
  const monthlyCtc = Math.round(ctcPaise / 12);

  // Outlet policy: daily rate = monthly / 30 for both R and NR employees.
  const standardDays = 30;
  const payableDays = Math.max(0, 30 - attendance.lop_days);
  const prorateFactor = Math.min(1, payableDays / 30);

  const earnings: CalcLine[] = [];
  const earningsByCode: Record<string, number> = {};

  for (const c of components.filter((x) => x.type === "EARNING" && x.calculation_type !== "FORMULA")) {
    let amt = 0;
    const cj = c.config_json ?? {};
    const prorate = cj.prorate !== false;
    if (c.calculation_type === "FIXED") {
      amt = Math.round(Number(cj.amount_paise ?? 0));
    } else if (c.calculation_type === "PERCENTAGE") {
      const base = String(cj.base ?? "CTC_MONTHLY");
      const pct = readPercent(cj);
      let baseAmt = 0;
      if (base === "CTC_MONTHLY") baseAmt = monthlyCtc;
      else if (base === "CTC_ANNUAL") baseAmt = ctcPaise;
      else baseAmt = earningsByCode[base] ?? 0;
      amt = Math.round((baseAmt * pct) / 100);
    }
    if (prorate) amt = Math.round(amt * prorateFactor);
    earningsByCode[c.code] = amt;
    earnings.push({ code: c.code, name: c.name, type: "EARNING", amount_paise: amt });
  }

  for (const c of components.filter((x) => x.type === "EARNING" && x.calculation_type === "FORMULA")) {
    const cj = c.config_json ?? {};
    const formula = String(cj.formula ?? "");
    let amt = 0;
    if (formula === "REMAINDER") {
      const sumSoFar = Object.values(earningsByCode).reduce((a, b) => a + b, 0);
      const target = Math.round(monthlyCtc * (cj.prorate === false ? 1 : prorateFactor));
      amt = Math.max(0, target - sumSoFar);
    } else {
      warnings.push(`Unknown earning formula: ${formula} (${c.code})`);
    }
    earningsByCode[c.code] = amt;
    earnings.push({ code: c.code, name: c.name, type: "EARNING", amount_paise: amt });
  }

  // Extra wage: approved weekly-off worked days × (monthly / 30). NEVER prorated.
  const extraDays = Math.max(0, Number(attendance.approved_weekoff_worked_days ?? 0));
  if (extraDays > 0) {
    const dailyRate = Math.round(monthlyCtc / 30);
    const extraAmt = dailyRate * extraDays;
    earningsByCode["EXTRA_WEEKOFF_WAGE"] = extraAmt;
    earnings.push({
      code: "EXTRA_WEEKOFF_WAGE",
      name: "Weekly-off worked (approved)",
      type: "EARNING",
      amount_paise: extraAmt,
      note: `${extraDays} day(s) × ₹${(dailyRate / 100).toFixed(2)}`,
    });
  }

  const gross = earnings.reduce((a, b) => a + b.amount_paise, 0);

  const deductions: CalcLine[] = [];
  for (const c of components.filter((x) => x.type === "DEDUCTION")) {
    const cj = c.config_json ?? {};
    let amt = 0;
    let note: string | undefined;

    // Per-employee toggles for PF/ESI
    if (c.code === "PF" && !settings.pf_enabled) {
      deductions.push({ code: c.code, name: c.name, type: "DEDUCTION", amount_paise: 0, note: "PF disabled for employee" });
      continue;
    }
    if (c.code === "ESI" && !settings.esi_enabled) {
      deductions.push({ code: c.code, name: c.name, type: "DEDUCTION", amount_paise: 0, note: "ESI disabled for employee" });
      continue;
    }

    if (c.calculation_type === "FIXED") {
      amt = Math.round(Number(cj.amount_paise ?? 0));
    } else if (c.calculation_type === "PERCENTAGE") {
      const base = String(cj.base ?? "GROSS");
      const pct = readPercent(cj);
      let baseAmt = 0;
      if (base === "GROSS") baseAmt = gross;
      else if (base === "CTC_MONTHLY") baseAmt = monthlyCtc;
      else baseAmt = earningsByCode[base] ?? 0;
      amt = Math.round((baseAmt * pct) / 100);
      const cap = Number(cj.cap_paise ?? 0);
      if (cap > 0 && amt > cap) { amt = cap; note = `Capped at ₹${cap / 100}`; }
      const maxGross = Number(cj.max_gross_paise ?? 0);
      if (maxGross > 0 && gross > maxGross) { amt = 0; note = `Not applicable above ₹${maxGross / 100} gross`; }
    } else if (c.calculation_type === "FORMULA") {
      const formula = String(cj.formula ?? "");
      if (formula === "LOP") {
        const baseForLop = cfg.lop_base === "BASIC_HRA"
          ? (earningsByCode["BASIC"] ?? 0) + (earningsByCode["HRA"] ?? 0)
          : gross;
        const perDay = standardDays > 0 ? baseForLop / standardDays : 0;
        amt = Math.round(perDay * attendance.lop_days);
        note = `${attendance.lop_days} day(s) × ₹${(perDay / 100).toFixed(2)}`;
      } else if (formula === "ATTENDANCE_FINES") {
        amt = attendance.fines_paise;
        const parts: string[] = [];
        if (attendance.late_fines_paise) parts.push(`Late ₹${attendance.late_fines_paise / 100}`);
        if (attendance.short_work_penalty_paise) parts.push(`Short-work ₹${attendance.short_work_penalty_paise / 100}`);
        if (attendance.l2_fines_paise) parts.push(`L2 memo ₹${attendance.l2_fines_paise / 100}`);
        if (attendance.disciplinary_fines_paise > attendance.l2_fines_paise) {
          parts.push(`Other disciplinary ₹${(attendance.disciplinary_fines_paise - attendance.l2_fines_paise) / 100}`);
        }
        note = parts.join(" + ") || "Sum of fines for the month";
      } else {
        warnings.push(`Unknown deduction formula: ${formula} (${c.code})`);
      }
    }
    deductions.push({ code: c.code, name: c.name, type: "DEDUCTION", amount_paise: amt, note });
  }

  const ded = deductions.reduce((a, b) => a + b.amount_paise, 0);
  const net = gross - ded;
  return { earnings, deductions, gross, ded, net, warnings };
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
  const { data: claims, error: claimsErr } = await authClient.auth.getClaims(token);
  const userId = claims?.claims?.sub;
  if (claimsErr || !userId) return json({ error: "Please sign in again" }, 401);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: roleRows } = await admin.from("user_roles").select("role").eq("user_id", userId);
  const roles = new Set((roleRows ?? []).map((r) => r.role as string));
  const canReadAll = [...roles].some((r) => READ_ALL_ROLES.has(r));
  const canAdmin = [...roles].some((r) => ADMIN_ROLES.has(r));
  const isManager = roles.has("MANAGER") || roles.has("LEADER");

  const { data: meEmp } = await admin
    .from("employees").select("id").or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`).maybeSingle();
  const myEmployeeId = (meEmp?.id as string | undefined) ?? null;

  const body = await req.json().catch(() => null);
  if (!isObject(body) || typeof body.action !== "string") return json({ error: "Invalid request" }, 400);

  const cfg = await loadConfig(admin);

  async function isMySubordinate(employeeId: string): Promise<boolean> {
    if (!myEmployeeId) return false;
    const { data } = await admin.rpc("get_all_subordinates", { _manager_employee_id: myEmployeeId });
    return ((data ?? []) as Array<{ employee_id: string }>).some((s) => s.employee_id === employeeId);
  }
  async function canViewEmployeePayroll(employeeId: string): Promise<boolean> {
    if (canReadAll) return true;
    if (myEmployeeId && employeeId === myEmployeeId) return true;
    if (cfg.allow_manager_view && isManager && (await isMySubordinate(employeeId))) return true;
    return false;
  }

  try {
    switch (body.action) {
      case "config": {
        const components = await loadComponents(admin);
        return json({ data: { config: cfg, components } });
      }

      case "calculate":
      case "process": {
        if (!canAdmin) return json({ error: "Only admins can run payroll" }, 403);
        const employeeId = String(body.employee_id ?? "");
        const year = Number(body.year);
        const month = Number(body.month);
        if (!UUID_RE.test(employeeId)) return validationError("employee_id is required");
        if (!Number.isInteger(year) || year < 2000 || year > 2100) return validationError("year is invalid");
        if (!Number.isInteger(month) || month < 1 || month > 12) return validationError("month must be 1-12");

        const { data: emp, error: empErr } = await admin
          .from("employees")
          .select("id, first_name, last_name, employee_code, employment_type, status, ctc_paise, is_deleted, date_of_joining")
          .eq("id", employeeId)
          .maybeSingle();
        if (empErr) throw empErr;
        if (!emp || emp.is_deleted) return validationError("Employee not found");
        if (!emp.ctc_paise || emp.ctc_paise <= 0) {
          return validationError("Employee has no CTC configured. Set CTC before running payroll.");
        }

        const settings = await loadSettings(admin, employeeId);
        const components = await loadComponents(admin);
        if (components.length === 0) return validationError("No payroll components configured");

        const attendance = await summarizeAttendance(admin, employeeId, year, month, cfg);
        const calc = calcPayroll({ ctcPaise: emp.ctc_paise, attendance, components, cfg, settings });

        const warnings = [...calc.warnings];
        let earnings = calc.earnings;
        let deductions = calc.deductions;
        let gross = calc.gross;
        let ded = calc.ded;
        let net = calc.net;
        let abscond_forfeited = false;

        // Active advance recoveries — deduct from net
        const advances = await loadActiveAdvances(admin, employeeId);
        let totalAdvanceDeduct = 0;
        const advanceLines: Array<{ id: string; amount: number; recovered_from: "IC" | "ATTESTER"; attester_id: string | null; }> = [];
        for (const a of advances) {
          const remaining = Math.max(0, Number(a.amount_paise) - Number(a.recovered_paise));
          if (remaining <= 0) continue;
          const want = Math.min(Number(a.per_month_paise) || remaining, remaining);
          if (want <= 0) continue;
          totalAdvanceDeduct += want;
          deductions.push({
            code: `ADV_${a.id.slice(0, 8)}`,
            name: "Salary advance recovery",
            type: "DEDUCTION",
            amount_paise: want,
            note: `Advance #${a.id.slice(0, 8)} · ₹${(remaining / 100).toFixed(2)} remaining`,
          });
          advanceLines.push({ id: a.id, amount: want, recovered_from: "IC", attester_id: a.attester_employee_id });
        }
        ded += totalAdvanceDeduct;
        net = gross - ded;

        // Abscond logic
        if (settings.abscond) {
          if (emp.employment_type === "NR") {
            // NR: salary forfeited entirely → moves to welfare fund
            warnings.push("NR employee absconded — salary forfeited to welfare fund");
            abscond_forfeited = true;
            // Replace deductions with full-net forfeit line
            const forfeitAmount = Math.max(0, net);
            deductions.push({
              code: "ABSCOND_FORFEIT",
              name: "Abscond forfeit",
              type: "DEDUCTION",
              amount_paise: forfeitAmount,
              note: "NR absconded — net forfeited to welfare fund",
            });
            ded += forfeitAmount;
            net = 0;
          } else {
            // R: lock payroll
            warnings.push("R employee absconded — payroll locked. Release in settings to process.");
            if (!settings.payroll_locked) {
              // proceed but flag
            } else {
              return validationError("Payroll is locked for this employee. Release the lock first.");
            }
          }
        } else if (settings.payroll_locked) {
          return validationError(`Payroll is locked: ${settings.lock_reason ?? "no reason"}`);
        }

        const result: CalcResult = {
          employee_id: employeeId,
          period_year: year,
          period_month: month,
          attendance,
          earnings,
          deductions,
          gross_paise: gross,
          deductions_paise: ded,
          net_paise: net,
          warnings,
          abscond_forfeited,
          pf_disabled: !settings.pf_enabled,
          esi_disabled: !settings.esi_enabled,
        };

        if (body.action === "calculate") {
          return json({ data: { calculation: result, employee: emp } });
        }

        const components_json = {
          earnings,
          deductions,
          attendance,
          config: cfg,
          settings,
          abscond_forfeited,
        };

        const { data: upserted, error: upErr } = await admin
          .from("payroll_records")
          .upsert({
            employee_id: employeeId,
            period_year: year,
            period_month: month,
            gross_paise: gross,
            deductions_paise: ded,
            net_paise: net,
            components: components_json,
            status: "PROCESSED",
            extra_weekoff_days: attendance.approved_weekoff_worked_days,
            extra_weekoff_paise: earnings.find((e) => e.code === "EXTRA_WEEKOFF_WAGE")?.amount_paise ?? 0,
            processed_at: new Date().toISOString(),
            created_by: userId,
          }, { onConflict: "employee_id,period_year,period_month" })
          .select("*")
          .single();
        if (upErr) throw upErr;

        const recordId = upserted!.id as string;

        // Welfare fund entries — clear & repopulate for this period for idempotency
        await admin
          .from("welfare_fund_entries")
          .delete()
          .eq("payroll_record_id", recordId);
        const welfareRows: Array<Record<string, unknown>> = [];
        if (attendance.late_fines_paise > 0) welfareRows.push({
          employee_id: employeeId, source: "LATE", amount_paise: attendance.late_fines_paise,
          period_year: year, period_month: month, payroll_record_id: recordId,
        });
        if (attendance.short_work_penalty_paise > 0) welfareRows.push({
          employee_id: employeeId, source: "SHORT_WORK", amount_paise: attendance.short_work_penalty_paise,
          period_year: year, period_month: month, payroll_record_id: recordId,
          notes: `${attendance.short_work_count} short-work day(s)`,
        });
        const otherDisc = Math.max(0, attendance.disciplinary_fines_paise);
        if (otherDisc > 0) welfareRows.push({
          employee_id: employeeId, source: "DISCIPLINARY", amount_paise: otherDisc,
          period_year: year, period_month: month, payroll_record_id: recordId,
          notes: attendance.l2_memos > 0 ? `Includes ${attendance.l2_memos} L2 memo(s)` : null,
        });
        if (abscond_forfeited && net === 0) {
          // forfeit amount = (gross - non-advance deductions)
          const forfeitLine = deductions.find((d) => d.code === "ABSCOND_FORFEIT");
          if (forfeitLine && forfeitLine.amount_paise > 0) welfareRows.push({
            employee_id: employeeId, source: "ABSCOND_FORFEIT", amount_paise: forfeitLine.amount_paise,
            period_year: year, period_month: month, payroll_record_id: recordId,
            notes: "NR abscond — net pay forfeited",
          });
        }
        if (welfareRows.length > 0) {
          await admin.from("welfare_fund_entries").insert(welfareRows);
        }

        // Advance recoveries — clear & repopulate for this record
        await admin
          .from("advance_recoveries")
          .delete()
          .eq("payroll_record_id", recordId);
        if (advanceLines.length > 0) {
          // If net would have gone negative, fall back unrecoverable portion to attester
          let shortfall = 0;
          if (calc.net - totalAdvanceDeduct < 0) {
            shortfall = Math.min(totalAdvanceDeduct, totalAdvanceDeduct - Math.max(0, calc.net));
          }
          // distribute shortfall across lines (simple proportional)
          for (const line of advanceLines) {
            let employeePart = line.amount;
            let attesterPart = 0;
            if (shortfall > 0) {
              attesterPart = Math.min(line.amount, shortfall);
              employeePart = line.amount - attesterPart;
              shortfall -= attesterPart;
            }
            const rows: Array<Record<string, unknown>> = [];
            if (employeePart > 0) rows.push({
              advance_id: line.id, employee_id: employeeId, payroll_record_id: recordId,
              period_year: year, period_month: month, amount_paise: employeePart, recovered_from: "IC",
            });
            if (attesterPart > 0 && line.attester_id) rows.push({
              advance_id: line.id, employee_id: employeeId, payroll_record_id: recordId,
              period_year: year, period_month: month, amount_paise: attesterPart, recovered_from: "ATTESTER",
            });
            if (rows.length) await admin.from("advance_recoveries").insert(rows);

            // Update advance recovered_paise + maybe mark repaid
            const { data: adv } = await admin.from("salary_advances")
              .select("amount_paise, recovered_paise, fallback_to_attester")
              .eq("id", line.id).maybeSingle();
            if (adv) {
              const newRecovered = Number(adv.recovered_paise) + employeePart + attesterPart;
              let newStatus: string | undefined;
              if (newRecovered >= Number(adv.amount_paise)) {
                newStatus = "repaid";
              }
              await admin.from("salary_advances").update({
                recovered_paise: newRecovered,
                ...(newStatus ? { status: newStatus } : {}),
              }).eq("id", line.id);
            }

          }
        }

        return json({ data: { record: upserted, calculation: result } });
      }

      case "list": {
        const year = body.year ? Number(body.year) : null;
        const month = body.month ? Number(body.month) : null;
        const employeeId = typeof body.employee_id === "string" ? body.employee_id : null;

        let q = admin
          .from("payroll_records")
          .select("id, employee_id, period_year, period_month, gross_paise, deductions_paise, net_paise, status, processed_at, paid_at, created_at, employees:employees!payroll_records_employee_id_fkey(id, first_name, last_name, employee_code)")
          .order("period_year", { ascending: false })
          .order("period_month", { ascending: false })
          .order("created_at", { ascending: false });

        if (year) q = q.eq("period_year", year);
        if (month) q = q.eq("period_month", month);

        if (employeeId) {
          if (!(await canViewEmployeePayroll(employeeId))) return json({ error: "Forbidden" }, 403);
          q = q.eq("employee_id", employeeId);
        } else if (!canReadAll) {
          if (!myEmployeeId) return json({ data: [] });
          q = q.eq("employee_id", myEmployeeId);
        }

        const { data, error } = await q;
        if (error) throw error;
        const filtered = canReadAll
          ? data
          : (data ?? []).filter((r) => ["PROCESSED", "PAID"].includes(r.status as string));
        return json({ data: filtered });
      }

      case "payslip": {
        const id = String(body.id ?? "");
        if (!UUID_RE.test(id)) return validationError("id is required");
        const { data, error } = await admin
          .from("payroll_records")
          .select("*, employees:employees!payroll_records_employee_id_fkey(id, first_name, last_name, employee_code, designation, email)")
          .eq("id", id)
          .maybeSingle();
        if (error) throw error;
        if (!data) return json({ error: "Payslip not found" }, 404);
        if (!(await canViewEmployeePayroll(data.employee_id as string))) return json({ error: "Forbidden" }, 403);
        if (!canReadAll && !["PROCESSED", "PAID"].includes(data.status as string)) {
          return json({ error: "Payslip not available yet" }, 403);
        }
        return json({ data });
      }

      case "mark_paid": {
        if (!canAdmin) return json({ error: "Only admins can mark payroll as paid" }, 403);
        const id = String(body.id ?? "");
        if (!UUID_RE.test(id)) return validationError("id is required");
        const { data, error } = await admin
          .from("payroll_records")
          .update({ status: "PAID", paid_at: new Date().toISOString() })
          .eq("id", id)
          .select("*")
          .single();
        if (error) throw error;
        return json({ data });
      }

      case "settings_get": {
        const employeeId = String(body.employee_id ?? "");
        if (!UUID_RE.test(employeeId)) return validationError("employee_id is required");
        if (!(await canViewEmployeePayroll(employeeId))) return json({ error: "Forbidden" }, 403);
        const settings = await loadSettings(admin, employeeId);
        return json({ data: settings });
      }

      case "settings_upsert": {
        if (!canAdmin) return json({ error: "Only admins can change payroll settings" }, 403);
        const employeeId = String(body.employee_id ?? "");
        if (!UUID_RE.test(employeeId)) return validationError("employee_id is required");
        const patch = (isObject(body.patch) ? body.patch : {}) as Partial<EmployeePayrollSettings & { abscond_date: string | null; lock_reason: string | null; notes: string | null }>;
        const upsertRow: Record<string, unknown> = { employee_id: employeeId, created_by: userId };
        for (const k of ["pf_enabled", "esi_enabled", "payroll_locked", "abscond"] as const) {
          if (k in patch) upsertRow[k] = Boolean((patch as Record<string, unknown>)[k]);
        }
        for (const k of ["abscond_date", "lock_reason", "notes"] as const) {
          if (k in patch) upsertRow[k] = (patch as Record<string, unknown>)[k] ?? null;
        }
        const { data, error } = await admin
          .from("employee_payroll_settings")
          .upsert(upsertRow, { onConflict: "employee_id" })
          .select("*").single();
        if (error) throw error;
        return json({ data });
      }

      case "welfare_summary": {
        const year = body.year ? Number(body.year) : null;
        const month = body.month ? Number(body.month) : null;
        let q = admin
          .from("welfare_fund_entries")
          .select("id, employee_id, source, amount_paise, period_year, period_month, notes, created_at, employees:employees!welfare_fund_entries_employee_id_fkey(id, first_name, last_name, employee_code)")
          .order("created_at", { ascending: false })
          .limit(1000);
        if (year) q = q.eq("period_year", year);
        if (month) q = q.eq("period_month", month);
        if (!canReadAll) {
          if (!myEmployeeId) return json({ data: { entries: [], totals: {}, grand_total: 0 } });
          q = q.eq("employee_id", myEmployeeId);
        }
        const { data, error } = await q;
        if (error) throw error;
        const entries = (data ?? []) as Array<{ source: string; amount_paise: number }>;
        const totals: Record<string, number> = {};
        let grand = 0;
        for (const e of entries) {
          totals[e.source] = (totals[e.source] ?? 0) + Number(e.amount_paise);
          grand += Number(e.amount_paise);
        }
        return json({ data: { entries: data ?? [], totals, grand_total: grand } });
      }

      case "welfare_payout_list": {
        if (!canReadAll) return json({ error: "Forbidden" }, 403);
        const year = body.year ? Number(body.year) : null;
        const month = body.month ? Number(body.month) : null;
        let q = admin.from("welfare_fund_payouts")
          .select("id, payout_date, beneficiary_employee_id, beneficiary_name, purpose, amount_paise, notes, created_at, employees:employees!welfare_fund_payouts_beneficiary_employee_id_fkey(id, first_name, last_name, employee_code)")
          .order("payout_date", { ascending: false }).limit(500);
        if (year) q = q.gte("payout_date", `${year}-01-01`).lte("payout_date", `${year}-12-31`);
        if (year && month) {
          const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
          q = q.gte("payout_date", `${year}-${String(month).padStart(2,"0")}-01`)
               .lte("payout_date", `${year}-${String(month).padStart(2,"0")}-${String(last).padStart(2,"0")}`);
        }
        const { data, error } = await q;
        if (error) throw error;
        const total = (data ?? []).reduce((s, r) => s + Number((r as { amount_paise: number }).amount_paise), 0);
        return json({ data: { entries: data ?? [], total } });
      }

      case "welfare_payout_create": {
        if (!canAdmin) return json({ error: "Only admins" }, 403);
        const purpose = String(body.purpose ?? "").trim();
        const amount = Number(body.amount_paise);
        const payoutDate = String(body.payout_date ?? new Date().toISOString().slice(0, 10));
        const beneficiaryName = body.beneficiary_name ? String(body.beneficiary_name).trim() : null;
        const beneficiaryEmpId = typeof body.beneficiary_employee_id === "string" && UUID_RE.test(body.beneficiary_employee_id)
          ? body.beneficiary_employee_id : null;
        const notes = body.notes ? String(body.notes) : null;
        if (purpose.length < 3) return validationError("Purpose required");
        if (!Number.isFinite(amount) || amount <= 0) return validationError("Amount required");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(payoutDate)) return validationError("Date YYYY-MM-DD");
        const { data, error } = await admin.from("welfare_fund_payouts").insert({
          payout_date: payoutDate,
          beneficiary_employee_id: beneficiaryEmpId,
          beneficiary_name: beneficiaryName,
          purpose,
          amount_paise: amount,
          notes,
          created_by: userId,
        }).select("*").single();
        if (error) throw error;
        return json({ data });
      }

      case "welfare_payout_delete": {
        if (!canAdmin) return json({ error: "Only admins" }, 403);
        const id = String(body.id ?? "");
        if (!UUID_RE.test(id)) return validationError("id required");
        const { error } = await admin.from("welfare_fund_payouts").delete().eq("id", id);
        if (error) throw error;
        return json({ data: { id } });
      }

      case "abscond_preview": {
        if (!canAdmin) return json({ error: "Only admins" }, 403);
        const employeeId = String(body.employee_id ?? "");
        if (!UUID_RE.test(employeeId)) return validationError("employee_id required");
        const { data: emp, error: empErr } = await admin
          .from("employees")
          .select("id, first_name, last_name, employee_code, employment_type, status, ctc_paise")
          .eq("id", employeeId).maybeSingle();
        if (empErr) throw empErr;
        if (!emp) return json({ error: "Employee not found" }, 404);
        // Pending = unpaid payroll_records (PROCESSED). Fallback to 1 month gross if none.
        const { data: pending } = await admin
          .from("payroll_records")
          .select("net_paise, status")
          .eq("employee_id", employeeId)
          .in("status", ["PROCESSED"]);
        const pendingPaise = (pending ?? []).reduce((s, r) => s + Number(r.net_paise || 0), 0);
        const monthlyGross = Math.round(Number(emp.ctc_paise || 0) / 12);
        return json({ data: {
          employee: emp,
          pending_paise: pendingPaise || monthlyGross,
          monthly_gross_paise: monthlyGross,
        }});
      }

      case "abscond_lock": {
        if (!canAdmin) return json({ error: "Only admins" }, 403);
        const employeeId = String(body.employee_id ?? "");
        const notes = body.notes ? String(body.notes) : null;
        if (!UUID_RE.test(employeeId)) return validationError("employee_id required");
        const { data: emp } = await admin.from("employees")
          .select("id, status, ctc_paise").eq("id", employeeId).maybeSingle();
        if (!emp) return json({ error: "Employee not found" }, 404);
        const { data: pending } = await admin
          .from("payroll_records").select("net_paise")
          .eq("employee_id", employeeId).eq("status", "PROCESSED");
        const pendingPaise = (pending ?? []).reduce((s, r) => s + Number(r.net_paise || 0), 0)
          || Math.round(Number(emp.ctc_paise || 0) / 12);
        const prior = (emp.status as string) ?? "ACTIVE";
        const { error: upErr } = await admin.from("employees")
          .update({ status: "SUSPENDED" }).eq("id", employeeId);
        if (upErr) throw upErr;
        await admin.from("employee_payroll_settings").upsert({
          employee_id: employeeId,
          abscond: true,
          abscond_date: new Date().toISOString().slice(0,10),
          payroll_locked: true,
          lock_reason: notes ?? "Salary locked (absconding)",
          created_by: userId,
        }, { onConflict: "employee_id" });
        const { data: settlement, error: sErr } = await admin.from("salary_settlements").insert({
          employee_id: employeeId,
          action_type: "LOCK",
          amount_paise: pendingPaise,
          prior_status: prior,
          new_status: "SUSPENDED",
          acted_by: userId,
          notes,
        }).select("*").single();
        if (sErr) throw sErr;
        return json({ data: settlement });
      }

      case "abscond_forfeit": {
        if (!canAdmin) return json({ error: "Only admins" }, 403);
        const employeeId = String(body.employee_id ?? "");
        const confirm = String(body.confirm ?? "");
        const notes = body.notes ? String(body.notes) : null;
        if (!UUID_RE.test(employeeId)) return validationError("employee_id required");
        if (confirm !== "FORFEIT") return validationError("Please type FORFEIT to confirm");
        const { data: emp } = await admin.from("employees")
          .select("id, status, ctc_paise").eq("id", employeeId).maybeSingle();
        if (!emp) return json({ error: "Employee not found" }, 404);
        const { data: pending } = await admin
          .from("payroll_records").select("id, net_paise")
          .eq("employee_id", employeeId).eq("status", "PROCESSED");
        const pendingPaise = (pending ?? []).reduce((s, r) => s + Number(r.net_paise || 0), 0)
          || Math.round(Number(emp.ctc_paise || 0) / 12);
        const prior = (emp.status as string) ?? "ACTIVE";
        // Zero out pending processed records
        if ((pending ?? []).length) {
          await admin.from("payroll_records").update({
            net_paise: 0,
            deductions_paise: 0,
            status: "PAID",
            paid_at: new Date().toISOString(),
          }).in("id", (pending ?? []).map((r) => (r as { id: string }).id));
        }
        await admin.from("employees")
          .update({ status: "TERMINATED" }).eq("id", employeeId);
        await admin.from("employee_payroll_settings").upsert({
          employee_id: employeeId,
          abscond: true,
          abscond_date: new Date().toISOString().slice(0,10),
          payroll_locked: true,
          lock_reason: notes ?? "Salary forfeited (absconding NR)",
          created_by: userId,
        }, { onConflict: "employee_id" });
        const { data: settlement, error: sErr } = await admin.from("salary_settlements").insert({
          employee_id: employeeId,
          action_type: "FORFEIT",
          amount_paise: pendingPaise,
          prior_status: prior,
          new_status: "TERMINATED",
          acted_by: userId,
          notes,
        }).select("*").single();
        if (sErr) throw sErr;
        return json({ data: settlement });
      }

      case "settlements_list": {
        if (!canReadAll) return json({ error: "Forbidden" }, 403);
        const { data, error } = await admin
          .from("salary_settlements")
          .select("id, employee_id, action_type, amount_paise, prior_status, new_status, acted_by, notes, created_at, employees:employees!salary_settlements_employee_id_fkey(id, first_name, last_name, employee_code, employment_type, status)")
          .order("created_at", { ascending: false })
          .limit(500);
        if (error) throw error;
        return json({ data: data ?? [] });
      }

      default:
        return json({ error: `Unknown action: ${body.action}` }, 400);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error";
    console.error("[payroll-admin]", message, err);
    return json({ error: message }, 500);
  }
});
