// Leave Management — single endpoint, action-routed.
// All validation lives here so the frontend can never bypass rules.
//
// Actions:
//   config              -> returns leave config + computed eligibility for caller
//   list                -> list leave requests (scoped by role)
//   apply               -> employee creates a request (with full validation)
//   decide              -> manager/admin approves or rejects
//   cancel              -> employee cancels own pending request
//   balance             -> returns leave balances for a given employee
//   eligibility         -> returns eligibility breakdown for an employee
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

// Business-rule rejections are expected user feedback, not function failures.
// Returning 200 keeps the preview/runtime from treating validation as a crash;
// the client still throws data.error and shows it in the form toast.
const validationError = (message: string) => json({ error: message, kind: "validation" });
const conflictError = (message: string) => json({ error: message, kind: "conflict" });

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface LeaveConfig {
  max_past_days: number;
  default_annual_quota: number;
  nr_tier_180_days: number;
  nr_tier_300_days: number;
  sick_treated_as_unpaid: boolean;
  manager_only_approval: boolean;
  inactive_statuses: string[];
  // NR engine
  nr_breathing_180_days: number;
  nr_breathing_300_days: number;
  nr_bonus_days: number;
  nr_bonus_milestones_180: number[];
  nr_bonus_milestones_300: number[];
  nr_working_days_lookback: number;
}

const DEFAULT_CONFIG: LeaveConfig = {
  max_past_days: 7,
  default_annual_quota: 12,
  nr_tier_180_days: 26,
  nr_tier_300_days: 52,
  sick_treated_as_unpaid: true,
  manager_only_approval: true,
  inactive_statuses: ["TERMINATED", "EXITED", "SUSPENDED", "ABSCONDED"],
  nr_breathing_180_days: 5,
  nr_breathing_300_days: 8,
  nr_bonus_days: 6,
  nr_bonus_milestones_180: [30],
  nr_bonus_milestones_300: [30, 60],
  nr_working_days_lookback: 540,
};

const NUMERIC_KEYS = new Set([
  "max_past_days", "default_annual_quota", "nr_tier_180_days", "nr_tier_300_days",
  "nr_breathing_180_days", "nr_breathing_300_days", "nr_bonus_days", "nr_working_days_lookback",
]);
const BOOL_KEYS = new Set(["sick_treated_as_unpaid", "manager_only_approval"]);
const ARR_NUM_KEYS = new Set(["nr_bonus_milestones_180", "nr_bonus_milestones_300"]);

async function loadConfig(admin: ReturnType<typeof createClient>): Promise<LeaveConfig> {
  const keys = Object.keys(DEFAULT_CONFIG).map((k) => `leave.${k}`);
  const { data } = await admin
    .from("system_config")
    .select("key, value")
    .eq("scope", "GLOBAL")
    .eq("is_active", true)
    .in("key", keys);
  const cfg: LeaveConfig = { ...DEFAULT_CONFIG };
  for (const row of data ?? []) {
    const k = (row.key as string).replace("leave.", "");
    const raw = row.value as unknown;
    if (NUMERIC_KEYS.has(k)) {
      const v = typeof raw === "number" ? raw : Number(raw);
      if (Number.isFinite(v)) (cfg as Record<string, unknown>)[k] = v;
    } else if (BOOL_KEYS.has(k)) {
      (cfg as Record<string, unknown>)[k] = raw === true || raw === "true";
    } else if (ARR_NUM_KEYS.has(k) && Array.isArray(raw)) {
      (cfg as Record<string, unknown>)[k] = (raw as unknown[]).map((x) => Number(x)).filter((n) => Number.isFinite(n));
    } else if (k === "inactive_statuses" && Array.isArray(raw)) {
      cfg.inactive_statuses = (raw as unknown[]).filter((x) => typeof x === "string") as string[];
    }
  }
  return cfg;
}

interface LeavePolicy {
  leave_type: string;
  eligibility_days: number;
  rules_json: Record<string, unknown>;
}

async function loadActivePolicies(admin: ReturnType<typeof createClient>): Promise<LeavePolicy[]> {
  const today = todayIST();
  const { data } = await admin
    .from("leave_policies")
    .select("leave_type, eligibility_days, rules_json, effective_from, effective_to")
    .eq("is_active", true)
    .lte("effective_from", today);
  return ((data ?? []) as Array<LeavePolicy & { effective_to: string | null }>)
    .filter((p) => !p.effective_to || p.effective_to >= today)
    .map((p) => ({
      leave_type: p.leave_type,
      eligibility_days: Number(p.eligibility_days ?? 0),
      rules_json: (p.rules_json ?? {}) as Record<string, unknown>,
    }));
}

function policyFor(policies: LeavePolicy[], leaveType: string): LeavePolicy | null {
  return policies.find((p) => p.leave_type === leaveType) ?? null;
}

/** Inclusive day count between two YYYY-MM-DD strings (calendar days). */
function daysInclusive(start: string, end: string): number {
  const s = new Date(`${start}T00:00:00Z`).getTime();
  const e = new Date(`${end}T00:00:00Z`).getTime();
  return Math.round((e - s) / 86400000) + 1;
}

function todayIST(): string {
  // YYYY-MM-DD in IST
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

function tenureDays(joinDate: string | null): number {
  if (!joinDate) return 0;
  const j = new Date(`${joinDate}T00:00:00Z`).getTime();
  const t = new Date(`${todayIST()}T00:00:00Z`).getTime();
  return Math.max(0, Math.floor((t - j) / 86400000));
}

interface Eligibility {
  tenure_days: number;
  employment_type: string;
  /** Maximum total days the employee may consume across leave_balances this year. */
  total_eligible_days: number;
  /** Tier label for UI ("180+", "300+", "default"). */
  tier: string;
  reason: string;
}

function computeEligibility(emp: { date_of_joining: string | null; employment_type: string }, cfg: LeaveConfig): Eligibility {
  const tenure = tenureDays(emp.date_of_joining);
  const isNR = emp.employment_type === "NR";

  if (isNR) {
    if (tenure >= 300) {
      return {
        tenure_days: tenure, employment_type: emp.employment_type,
        total_eligible_days: cfg.nr_tier_300_days, tier: "NR 300+",
        reason: `NR with ${tenure} days tenure (≥300) — eligible for ${cfg.nr_tier_300_days} days`,
      };
    }
    if (tenure >= 180) {
      return {
        tenure_days: tenure, employment_type: emp.employment_type,
        total_eligible_days: cfg.nr_tier_180_days, tier: "NR 180+",
        reason: `NR with ${tenure} days tenure (≥180) — eligible for ${cfg.nr_tier_180_days} days`,
      };
    }
    return {
      tenure_days: tenure, employment_type: emp.employment_type,
      total_eligible_days: 0, tier: "NR <180",
      reason: `NR with only ${tenure} days tenure — not eligible for paid leave yet (180+ required)`,
    };
  }

  return {
    tenure_days: tenure, employment_type: emp.employment_type,
    total_eligible_days: cfg.default_annual_quota, tier: "default",
    reason: `Regular employee — default quota ${cfg.default_annual_quota} days`,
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
  const canAdmin = [...roles].some((r) => ADMIN_ROLES.has(r));
  const isManager = roles.has("MANAGER") || roles.has("LEADER");

  const { data: meEmp } = await admin
    .from("employees")
    .select("id, date_of_joining, employment_type, email")
    .or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`)
    .maybeSingle();
  const myEmployeeId = (meEmp?.id as string | undefined) ?? null;

  const body = await req.json().catch(() => null);
  if (!isObject(body) || typeof body.action !== "string") return json({ error: "Invalid request" }, 400);

  // ---- helpers ----
  async function isMySubordinate(employeeId: string): Promise<boolean> {
    if (!myEmployeeId) return false;
    const { data } = await admin.rpc("get_all_subordinates", { _manager_employee_id: myEmployeeId });
    return ((data ?? []) as Array<{ employee_id: string }>).some((s) => s.employee_id === employeeId);
  }

  async function canViewEmployeeLeaves(employeeId: string): Promise<boolean> {
    if (canReadAll) return true;
    if (myEmployeeId && employeeId === myEmployeeId) return true;
    if (isManager && (await isMySubordinate(employeeId))) return true;
    return false;
  }

  async function canDecideForEmployee(employeeId: string): Promise<boolean> {
    if (canAdmin) return true;
    if (isManager && (await isMySubordinate(employeeId))) return true;
    return false;
  }

  async function loadEmployee(employeeId: string) {
    const { data, error } = await admin
      .from("employees")
      .select("id, first_name, last_name, employee_code, email, date_of_joining, employment_type, reporting_manager_id, is_deleted, status, employee_segment, policy_type, religion, probation_end_date")
      .eq("id", employeeId)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  /**
   * Total days already consumed by an employee across non-rejected requests
   * for a given leave_type and year. Used as a fallback when no leave_balances
   * row exists yet.
   */
  async function consumedDaysThisYear(employeeId: string, leaveType: string, year: number): Promise<number> {
    const { data } = await admin
      .from("leave_requests")
      .select("days, start_date, status")
      .eq("employee_id", employeeId)
      .eq("leave_type", leaveType)
      .in("status", ["APPROVED", "PENDING"]);
    let total = 0;
    for (const r of data ?? []) {
      const y = Number((r.start_date as string).slice(0, 4));
      if (y === year) total += Number(r.days ?? 0);
    }
    return total;
  }

  async function findOverlappingRequest(
    employeeId: string,
    start: string,
    end: string,
    excludeId?: string,
  ): Promise<{ id: string; start_date: string; end_date: string; status: string } | null> {
    let q = admin
      .from("leave_requests")
      .select("id, start_date, end_date, status")
      .eq("employee_id", employeeId)
      .in("status", ["PENDING", "APPROVED"])
      .lte("start_date", end)
      .gte("end_date", start);
    if (excludeId) q = q.neq("id", excludeId);
    const { data } = await q.limit(1);
    return ((data?.[0] as { id: string; start_date: string; end_date: string; status: string } | undefined) ?? null);
  }

  try {
    // ---- config ----
    if (body.action === "config") {
      const cfg = await loadConfig(admin);
      const eligibility = meEmp
        ? computeEligibility(
            { date_of_joining: meEmp.date_of_joining as string | null, employment_type: meEmp.employment_type as string },
            cfg,
          )
        : null;
      return json({ data: { config: cfg, eligibility } });
    }

    // ---- eligibility for any employee (scoped) ----
    if (body.action === "eligibility") {
      const employeeId = typeof body.employeeId === "string" ? body.employeeId : "";
      if (!UUID_RE.test(employeeId)) return json({ error: "Invalid employee id" }, 400);
      if (!(await canViewEmployeeLeaves(employeeId))) return json({ error: "Not allowed" }, 403);
      const emp = await loadEmployee(employeeId);
      if (!emp) return json({ error: "Employee not found" }, 404);
      const cfg = await loadConfig(admin);
      const eligibility = computeEligibility(
        { date_of_joining: emp.date_of_joining as string | null, employment_type: emp.employment_type as string },
        cfg,
      );
      return json({ data: eligibility });
    }

    // ---- list ----
    if (body.action === "list") {
      // Optional filters
      const employeeId = typeof body.employeeId === "string" ? body.employeeId : "";
      const status = typeof body.status === "string" ? body.status : "";
      // scopes: self | queue | team | all | override | auto
      const scope = typeof body.scope === "string" ? body.scope : "auto";
      const fromDate = typeof body.fromDate === "string" ? body.fromDate : "";
      const toDate = typeof body.toDate === "string" ? body.toDate : "";
      const isMD = roles.has("MD");
      const isHR = roles.has("HR");

      let q = admin.from("leave_requests").select("*").order("created_at", { ascending: false }).limit(500);
      let readOnly = false;

      if (employeeId) {
        if (!UUID_RE.test(employeeId)) return json({ error: "Invalid employee id" }, 400);
        if (!(await canViewEmployeeLeaves(employeeId))) return json({ error: "Not allowed" }, 403);
        q = q.eq("employee_id", employeeId);
      } else {
        // Resolve effective scope
        let effectiveScope = scope;
        if (effectiveScope === "auto") {
          if (isMD) effectiveScope = "queue";
          else if (isManager || roles.has("SUPERVISOR")) effectiveScope = "queue";
          else if (isHR) effectiveScope = "all";
          else effectiveScope = "self";
        }

        if (effectiveScope === "self") {
          if (!myEmployeeId) return json({ data: [] });
          q = q.eq("employee_id", myEmployeeId);
        } else if (effectiveScope === "queue") {
          if (!myEmployeeId) return json({ data: [] });
          q = q.or(`approver_id.eq.${myEmployeeId},escalated_to_id.eq.${myEmployeeId}`);
        } else if (effectiveScope === "team") {
          if (!myEmployeeId) return json({ error: "Not allowed" }, 403);
          const { data: subs } = await admin.rpc("get_all_subordinates", { _manager_employee_id: myEmployeeId });
          const ids = ((subs ?? []) as Array<{ employee_id: string }>).map((s) => s.employee_id);
          if (ids.length === 0) return json({ data: [] });
          q = q.in("employee_id", ids);
        } else if (effectiveScope === "override") {
          if (!isMD) return json({ error: "Only MD can access override queue" }, 403);
          q = q.eq("status", "PENDING");
        } else if (effectiveScope === "all") {
          if (!isMD && !isHR) return json({ error: "Not allowed" }, 403);
          if (isHR && !isMD) readOnly = true;
          // no extra filter
        } else {
          return json({ error: "Invalid scope" }, 400);
        }
      }

      if (status && status !== "ALL") q = q.eq("status", status);
      if (fromDate && DATE_RE.test(fromDate)) q = q.gte("start_date", fromDate);
      if (toDate && DATE_RE.test(toDate)) q = q.lte("end_date", toDate);

      const { data, error } = await q;
      if (error) throw error;

      // Coverage impact: >2 approved leaves overlapping in same outlet/location.
      let coverageMap = new Map<string, boolean>();
      if ((data ?? []).length > 0) {
        const empIds = Array.from(new Set((data ?? []).map((r) => r.employee_id as string)));
        const { data: empLocs } = await admin
          .from("employees").select("id, location_id").in("id", empIds);
        const locByEmp = new Map((empLocs ?? []).map((e) => [e.id as string, e.location_id as string | null]));
        for (const r of data ?? []) {
          const loc = locByEmp.get(r.employee_id as string);
          if (!loc) continue;
          const { data: overlaps } = await admin
            .from("leave_requests")
            .select("id, employee_id, employees!inner(location_id)")
            .eq("status", "APPROVED")
            .lte("start_date", r.end_date)
            .gte("end_date", r.start_date)
            .neq("id", r.id);
          const sameLoc = (overlaps ?? []).filter(
            (o: { employees?: { location_id?: string | null } }) => o.employees?.location_id === loc,
          );
          if (sameLoc.length > 2) coverageMap.set(r.id as string, true);
        }
      }

      const enriched = (data ?? []).map((r) => ({
        ...r,
        coverage_flag: coverageMap.get(r.id as string) ?? false,
      }));

      return json({ data: enriched, read_only: readOnly });
    }



    // ---- balance ----
    if (body.action === "balance") {
      const employeeId = typeof body.employeeId === "string" ? body.employeeId : myEmployeeId ?? "";
      if (!UUID_RE.test(employeeId)) return json({ error: "Invalid employee id" }, 400);
      if (!(await canViewEmployeeLeaves(employeeId))) return json({ error: "Not allowed" }, 403);
      const year = Number(body.year) || new Date().getFullYear();
      const { data, error } = await admin
        .from("leave_balances")
        .select("*")
        .eq("employee_id", employeeId)
        .eq("year", year);
      if (error) throw error;
      return json({ data: data ?? [] });
    }

    // ---- apply ----
    if (body.action === "apply") {
      const p = isObject(body.payload) ? body.payload : null;
      if (!p) return json({ error: "Missing payload" }, 400);

      // Employees apply for themselves; admins may apply on behalf of anyone.
      const targetEmployeeId =
        typeof p.employee_id === "string" && p.employee_id ? p.employee_id : myEmployeeId ?? "";
      if (!UUID_RE.test(targetEmployeeId)) return json({ error: "Invalid employee id" }, 400);

      if (targetEmployeeId !== myEmployeeId && !canAdmin) {
        return json({ error: "You can only apply leave for yourself" }, 403);
      }

      let leave_type = typeof p.leave_type === "string" ? p.leave_type : "";
      const start_date = typeof p.start_date === "string" ? p.start_date : "";
      const end_date = typeof p.end_date === "string" ? p.end_date : "";
      const reason = typeof p.reason === "string" ? p.reason.trim() : "";
      let autoConverted = false;
      let conversionNote: string | null = null;

      if (!leave_type) return validationError("Select a leave type");
      if (!DATE_RE.test(start_date) || !DATE_RE.test(end_date)) return validationError("Pick valid dates");
      if (end_date < start_date) return validationError("End date must be on or after start date");
      if (reason.length > 1000) return validationError("Reason is too long (max 1000 chars)");

      const days = daysInclusive(start_date, end_date);
      if (days <= 0 || days > 366) return validationError("Invalid leave duration");

      // ---------- NEW POLICY TYPES ----------
      const NEW_TYPES = new Set(["WEEK_OFF","FESTIVAL","CREDIT_27","HOME_LEAVE","FLEX_OFF","DIWALI","LWI"]);
      if (NEW_TYPES.has(leave_type)) {
        if (leave_type === "LWI") {
          return validationError("LWI is system-flagged and cannot be applied manually.");
        }
        const emp = await loadEmployee(targetEmployeeId);
        if (!emp || emp.is_deleted) return json({ error: "Employee not found" }, 404);
        const segment = (emp.employee_segment as string) ?? "OPERATIONS";
        const isOps = segment === "OPERATIONS";
        const isNR = emp.employment_type === "NR";

        // Segment gating
        if ((leave_type === "WEEK_OFF" || leave_type === "CREDIT_27") && !isOps) {
          return validationError(`${leave_type} is only available for Operations employees.`);
        }
        if (leave_type === "HOME_LEAVE" && !(isOps && isNR)) {
          return validationError("Home Leave is only available for Operations Non-Resident employees.");
        }
        if ((leave_type === "FLEX_OFF" || leave_type === "DIWALI") && isOps) {
          return validationError(`${leave_type} is only available for Corporate employees.`);
        }

        // Overlap check
        const overlap = await findOverlappingRequest(targetEmployeeId, start_date, end_date);
        if (overlap) {
          return conflictError(`Overlaps an existing ${overlap.status.toLowerCase()} leave (${overlap.start_date} → ${overlap.end_date}).`);
        }

        let status = "PENDING";
        let approver_id: string | null = null;
        let approved_at: string | null = null;
        let approver_comment: string | null = null;
        const metadata: Record<string, unknown> = {};
        let secondary_approver_id: string | null = null;

        if (leave_type === "WEEK_OFF") {
          // Mon-Fri only; reject weekends/holidays
          const startDow = new Date(`${start_date}T00:00:00Z`).getUTCDay();
          const endDow = new Date(`${end_date}T00:00:00Z`).getUTCDay();
          if (startDow === 0 || startDow === 6 || endDow === 0 || endDow === 6) {
            return validationError("Week-off can only be taken on Monday–Friday. Weekends are LOP.");
          }
          // Holiday check
          const { data: hol } = await admin.from("public_holidays")
            .select("holiday_date").gte("holiday_date", start_date).lte("holiday_date", end_date).limit(1);
          if (hol && hol.length > 0) {
            return validationError("Public holiday in range — week-off cannot be applied on holidays (always LOP).");
          }
          // Balance check
          const y = Number(start_date.slice(0, 4));
          const m = Number(start_date.slice(5, 7));
          const { data: bal } = await admin.rpc("weekoff_balance", { _emp: targetEmployeeId, _year: y, _month: m });
          const balance = Number(bal ?? 0);
          if (days > balance) {
            return validationError(`Insufficient week-off balance for this month (have ${balance}, need ${days}). Earn 1 per 6 days worked, max 4/month.`);
          }
          metadata.weekoff_balance_before = balance;
        }

        if (leave_type === "FESTIVAL") {
          if (!emp.religion) {
            return validationError("Please set your religion in profile before applying festival leave.");
          }
          const festivalName = typeof p.festival_name === "string" ? p.festival_name.trim() : "";
          if (!festivalName) return validationError("Pick a festival from the list.");
          const { data: fest } = await admin.from("festival_catalog")
            .select("id, name, religion, festival_date")
            .eq("name", festivalName).eq("religion", emp.religion).eq("festival_date", start_date).maybeSingle();
          if (!fest) {
            return validationError("This festival is not in the catalog for your religion on this date.");
          }
          metadata.festival_id = fest.id;
          metadata.festival_name = fest.name;
          status = "APPROVED";
          approved_at = new Date().toISOString();
          approver_comment = "Auto-approved: religion match";
        }

        let consumeCreditId: string | null = null;
        if (leave_type === "CREDIT_27") {
          const y = Number(start_date.slice(0, 4));
          const m = Number(start_date.slice(5, 7));
          const { data: credit } = await admin.from("credit_27_ledger")
            .select("id, expires_at")
            .eq("employee_id", targetEmployeeId)
            .is("used_at", null)
            .gte("expires_at", start_date)
            .order("expires_at", { ascending: true })
            .limit(1).maybeSingle();
          if (!credit) return validationError("No 27th-day credit available for this month.");
          // must be used same month as earned-for-next (we just trust expires_at)
          if (days > 1) return validationError("27th-day credit can only be used for 1 day.");
          consumeCreditId = credit.id as string;
          metadata.credit_27_ledger_id = credit.id;
          void y; void m;
        }

        if (leave_type === "HOME_LEAVE") {
          // Wire to NR cycle: classify days vs entitlement / breathing / unapproved
          const { data: cyc } = await admin.from("nr_leave_cycles")
            .select("*")
            .eq("employee_id", targetEmployeeId)
            .in("state", ["ELIGIBLE","ENTITLEMENT_LEAVE"])
            .order("tier", { ascending: false })
            .limit(1).maybeSingle();
          if (!cyc) {
            return validationError("No eligible Home Leave cycle. You need 180+ worked days. Ask HR to recompute eligibility.");
          }
          const entitled = Number(cyc.entitlement_days);
          const breathing = Number(cyc.breathing_days);
          metadata.nr_cycle_id = cyc.id;
          metadata.tier = cyc.tier;
          metadata.classification = {
            entitled_days: Math.min(days, entitled),
            breathing_days: Math.max(0, Math.min(days - entitled, breathing)),
            unapproved_days: Math.max(0, days - entitled - breathing),
          };
          // Dual approval: manager + HR. Both must approve later.
          metadata.requires_secondary = true;
        }

        if (leave_type === "FLEX_OFF") {
          const y = Number(start_date.slice(0, 4));
          const m = Number(start_date.slice(5, 7));
          const { data: worked } = await admin.rpc("worked_days_in_month", { _emp: targetEmployeeId, _year: y, _month: m });
          metadata.worked_days_in_month = Number(worked ?? 0);
          metadata.required_minimum = 23;
        }

        if (leave_type === "DIWALI") {
          const { data: diw } = await admin.from("public_holidays")
            .select("holiday_date,name").ilike("name", "%diwali%")
            .gte("holiday_date", start_date).lte("holiday_date", end_date).limit(1);
          metadata.is_diwali_window = (diw && diw.length > 0);
          if (!metadata.is_diwali_window) {
            return validationError("Date does not fall within the Diwali public holiday window.");
          }
        }

        const insertRow: Record<string, unknown> = {
          employee_id: targetEmployeeId,
          leave_type,
          start_date, end_date, days,
          reason: reason || null,
          status, approver_id, approved_at, approver_comment,
          secondary_approver_id,
          metadata,
          created_by: userId,
        };

        const { data: created, error: insErr } = await admin
          .from("leave_requests").insert(insertRow).select("*").single();
        if (insErr) throw insErr;

        if (consumeCreditId) {
          await admin.from("credit_27_ledger")
            .update({ used_at: new Date().toISOString(), used_request_id: created.id })
            .eq("id", consumeCreditId);
        }
        if (status === "APPROVED") {
          await admin.rpc("mark_leave_attendance", {
            _employee_id: targetEmployeeId,
            _start_date: start_date,
            _end_date: end_date,
          });
        }

        await admin.from("audit_logs").insert({
          actor_user_id: userId, action: "leave.apply", entity: "leave_requests",
          entity_id: created.id,
          after: { employee_id: targetEmployeeId, leave_type, start_date, end_date, days, auto_status: status },
        });

        return json({ data: created, autoConverted: false, conversionNote: null });
      }
      // ---------- END NEW POLICY TYPES ----------


      const cfg = await loadConfig(admin);
      const policies = await loadActivePolicies(admin);

      // Past-date guardrail
      const today = todayIST();
      if (start_date < today) {
        const diff = daysInclusive(start_date, today) - 1;
        if (diff > cfg.max_past_days) {
          return validationError(`Start date is too far in the past (max ${cfg.max_past_days} days back)`);
        }
      }

      const emp = await loadEmployee(targetEmployeeId);
      if (!emp || emp.is_deleted) return json({ error: "Employee not found" }, 404);
      if (cfg.inactive_statuses.includes(String(emp.status))) {
        return validationError(`This employee is ${String(emp.status).toLowerCase()} and cannot apply for leave`);
      }

      // Onboarding gate — no bypass.
      const { data: onbRow } = await admin
        .from("onboarding").select("status").eq("employee_id", targetEmployeeId).maybeSingle();
      if (!onbRow || onbRow.status !== "APPROVED") {
        const { data: msgRow } = await admin
          .from("system_config").select("value").eq("scope", "GLOBAL").eq("key", "onboarding.block_message").maybeSingle();
        const msg = (msgRow?.value as string | undefined) ?? "Complete onboarding to activate your account";
        return validationError(msg);
      }

      // Business rule: illness = leave without pay → SICK auto-converts to UNPAID.
      if (leave_type === "SICK" && cfg.sick_treated_as_unpaid) {
        leave_type = "UNPAID";
        autoConverted = true;
        conversionNote = "Sick leave is treated as Unpaid (LOP) per company policy.";
      }

      // Overlap check (PENDING or APPROVED)
      const overlap = await findOverlappingRequest(targetEmployeeId, start_date, end_date);
      if (overlap) {
        return conflictError(`Overlaps an existing ${overlap.status.toLowerCase()} leave (${overlap.start_date} → ${overlap.end_date})`);
      }

      // Joining-date eligibility: must have joined on/before start_date.
      if (!emp.date_of_joining || (emp.date_of_joining as string) > start_date) {
        return validationError(`Cannot apply for leave before joining date (${emp.date_of_joining ?? "not set"})`);
      }

      // Per-policy minimum tenure on the leave start date (from leave_policies.eligibility_days).
      const policy = policyFor(policies, leave_type);
      if (policy && policy.eligibility_days > 0) {
        const tenureOnStart = Math.floor(
          (new Date(`${start_date}T00:00:00Z`).getTime() -
            new Date(`${emp.date_of_joining}T00:00:00Z`).getTime()) / 86400000,
        );
        if (tenureOnStart < policy.eligibility_days) {
          return validationError(`${leave_type} requires ${policy.eligibility_days} days of tenure on the start date (have ${tenureOnStart}).`);
        }
      }

      // Eligibility & balance check (skip for UNPAID — always allowed, by design).
      if (leave_type !== "UNPAID") {
        const eligibility = computeEligibility(
          { date_of_joining: emp.date_of_joining as string | null, employment_type: emp.employment_type as string },
          cfg,
        );
        if (eligibility.total_eligible_days <= 0) {
          return validationError(`Not eligible for paid leave yet. ${eligibility.reason}. Apply as UNPAID instead.`);
        }

        const year = Number(start_date.slice(0, 4));

        // Prefer leave_balances row if present, else fall back to eligibility quota / policy.
        const { data: balRow } = await admin
          .from("leave_balances")
          .select("allocated, used")
          .eq("employee_id", targetEmployeeId)
          .eq("leave_type", leave_type)
          .eq("year", year)
          .maybeSingle();

        const policyAlloc = policy && policy.eligibility_days >= 0
          ? Number((policy.rules_json?.annual_quota as number | undefined) ?? eligibility.total_eligible_days)
          : eligibility.total_eligible_days;
        const allocated = balRow ? Number(balRow.allocated) : policyAlloc;
        const usedFromBalance = balRow ? Number(balRow.used) : 0;
        const consumedFromRequests = balRow ? 0 : await consumedDaysThisYear(targetEmployeeId, leave_type, year);
        const consumed = usedFromBalance + consumedFromRequests;
        const remaining = allocated - consumed;

        if (days > remaining) {
          return validationError(`Insufficient ${leave_type} balance. Requested ${days}, remaining ${Math.max(0, remaining)} of ${allocated}.`);
        }
      }

      const insertRow = {
        employee_id: targetEmployeeId,
        leave_type,
        start_date,
        end_date,
        days,
        reason: conversionNote
          ? (reason ? `${reason}\n\n[${conversionNote}]` : conversionNote)
          : (reason || null),
        status: "PENDING",
        created_by: userId,
      };

      const { data: created, error: insertErr } = await admin
        .from("leave_requests")
        .insert(insertRow)
        .select("*")
        .single();
      if (insertErr) throw insertErr;

      await admin.from("audit_logs").insert({
        actor_user_id: userId,
        action: "leave.apply",
        entity: "leave_requests",
        entity_id: created.id,
        after: { employee_id: targetEmployeeId, leave_type, start_date, end_date, days, autoConverted },
      });

      return json({ data: created, autoConverted, conversionNote });
    }

    // ---- decide ----
    if (body.action === "decide") {
      const id = typeof body.id === "string" ? body.id : "";
      const decision = typeof body.decision === "string" ? body.decision : "";
      const comment = typeof body.comment === "string" ? body.comment.trim().slice(0, 1000) : "";
      const override = body.override === true;
      if (!UUID_RE.test(id)) return json({ error: "Invalid request id" }, 400);
      if (decision !== "APPROVED" && decision !== "REJECTED") {
        return json({ error: "Decision must be APPROVED or REJECTED" }, 400);
      }

      const { data: lr, error: getErr } = await admin
        .from("leave_requests").select("*").eq("id", id).maybeSingle();
      if (getErr) throw getErr;
      if (!lr) return json({ error: "Leave request not found" }, 404);
      if (lr.status !== "PENDING") {
        return json({ error: `Only pending requests can be decided (current: ${lr.status})` }, 409);
      }

      // No self-approval — even admins/MD cannot decide on their own request.
      if (myEmployeeId && lr.employee_id === myEmployeeId) {
        return json({ error: "You cannot approve or reject your own leave request" }, 403);
      }

      // HR is never an approver.
      if (roles.has("HR") && !roles.has("MD") && !isManager && !roles.has("SUPERVISOR")) {
        return json({ error: "HR receives notifications only; leave approval is not permitted" }, 403);
      }

      const isMD = roles.has("MD");
      const isAssignedApprover = !!myEmployeeId && (
        lr.approver_id === myEmployeeId || lr.escalated_to_id === myEmployeeId
      );

      if (!isAssignedApprover) {
        if (!(isMD && override)) {
          return json({
            error: "Only the assigned reporting manager may decide this leave. MDs can use Override Approve.",
          }, 403);
        }
      }

      const updateRow: Record<string, unknown> = {
        status: decision,
        approver_id: myEmployeeId ?? lr.approver_id,
        approver_comment: comment || null,
        approved_at: new Date().toISOString(),
      };
      if (isMD && override && !isAssignedApprover) {
        updateRow.escalation_level = 2;
        updateRow.escalated_to_id = myEmployeeId;
      }

      const { data: updated, error: upErr } = await admin
        .from("leave_requests")
        .update(updateRow)
        .eq("id", id)
        .eq("status", "PENDING")
        .select("*")
        .single();
      if (upErr) throw upErr;


      let attendanceUpdated = 0;
      if (decision === "APPROVED") {
        // Bump used in leave_balances if a row exists
        const year = Number((updated.start_date as string).slice(0, 4));
        const { data: balRow } = await admin
          .from("leave_balances")
          .select("id, used")
          .eq("employee_id", updated.employee_id)
          .eq("leave_type", updated.leave_type)
          .eq("year", year)
          .maybeSingle();
        if (balRow) {
          await admin
            .from("leave_balances")
            .update({ used: Number(balRow.used) + Number(updated.days) })
            .eq("id", balRow.id);
        }

        // Attendance integration: mark each day as LEAVE
        const { data: marked, error: markErr } = await admin.rpc("mark_leave_attendance", {
          _employee_id: updated.employee_id,
          _start_date: updated.start_date,
          _end_date: updated.end_date,
        });
        if (markErr) {
          console.error("mark_leave_attendance failed", markErr);
        } else {
          attendanceUpdated = Number(marked ?? 0);
        }
      }

      await admin.from("audit_logs").insert({
        actor_user_id: userId,
        action: `leave.${decision.toLowerCase()}`,
        entity: "leave_requests",
        entity_id: id,
        before: { status: "PENDING" },
        after: { status: decision, comment: comment || null, attendance_days_updated: attendanceUpdated },
      });

      return json({ data: updated, attendanceUpdated });
    }

    // ---- cancel ----
    if (body.action === "cancel") {
      const id = typeof body.id === "string" ? body.id : "";
      if (!UUID_RE.test(id)) return json({ error: "Invalid request id" }, 400);

      const { data: lr } = await admin.from("leave_requests").select("*").eq("id", id).maybeSingle();
      if (!lr) return json({ error: "Leave request not found" }, 404);

      const isOwner = myEmployeeId && lr.employee_id === myEmployeeId;
      if (!(isOwner || canAdmin)) return json({ error: "You cannot cancel this leave" }, 403);
      if (lr.status !== "PENDING") {
        return json({ error: `Only pending requests can be cancelled (current: ${lr.status})` }, 409);
      }

      const { data: updated, error } = await admin
        .from("leave_requests")
        .update({ status: "CANCELLED" })
        .eq("id", id)
        .eq("status", "PENDING")
        .select("*")
        .single();
      if (error) throw error;

      await admin.from("audit_logs").insert({
        actor_user_id: userId, action: "leave.cancel", entity: "leave_requests",
        entity_id: id, before: { status: "PENDING" }, after: { status: "CANCELLED" },
      });

      return json({ data: updated });
    }

    // ---- appeal ----
    if (body.action === "appeal") {
      const id = typeof body.id === "string" ? body.id : "";
      const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 1000) : "";
      if (!UUID_RE.test(id)) return json({ error: "Invalid request id" }, 400);

      const { data: lr } = await admin.from("leave_requests").select("*").eq("id", id).maybeSingle();
      if (!lr) return json({ error: "Leave request not found" }, 404);
      if (!myEmployeeId || lr.employee_id !== myEmployeeId) {
        return json({ error: "Only the leave owner may appeal" }, 403);
      }
      if (lr.status !== "REJECTED") {
        return json({ error: "Only rejected leaves can be appealed" }, 409);
      }
      if ((lr.escalation_level ?? 0) >= 1) {
        return json({ error: "This leave has already been appealed once" }, 409);
      }
      if (lr.appeal_deadline && new Date(lr.appeal_deadline as string).getTime() < Date.now()) {
        return json({ error: "Appeal window (3 days) has expired" }, 409);
      }

      // Next tier = manager of the current approver, else MD (null → MD override queue).
      let nextTier: string | null = null;
      if (lr.approver_id) {
        const { data: mgr } = await admin
          .from("employees").select("reporting_manager_id").eq("id", lr.approver_id).maybeSingle();
        nextTier = (mgr?.reporting_manager_id as string | null) ?? null;
      }

      const { data: updated, error: upErr } = await admin
        .from("leave_requests")
        .update({
          status: "PENDING",
          escalation_level: 1,
          escalated_to_id: nextTier,
          appealed_at: new Date().toISOString(),
          appeal_reason: reason || null,
          approved_at: null,
          approver_comment: null,
          appeal_deadline: null,
        })
        .eq("id", id)
        .eq("status", "REJECTED")
        .select("*")
        .single();
      if (upErr) throw upErr;

      await admin.from("audit_logs").insert({
        actor_user_id: userId, action: "leave.appeal", entity: "leave_requests",
        entity_id: id, after: { escalated_to_id: nextTier, reason },
      });

      return json({ data: updated, escalated_to_md: !nextTier });
    }


    // Working-day count: PRESENT/LATE/HALF_DAY count toward worked days.
    // Breathing days and unapproved days are explicitly excluded — they NEVER mix
    // with worked days or with entitlement leave.
    if (body.action === "nr_eligibility_recompute") {
      const employeeId = typeof body.employeeId === "string" ? body.employeeId : "";
      if (!UUID_RE.test(employeeId)) return json({ error: "Invalid employee id" }, 400);
      if (!(await canViewEmployeeLeaves(employeeId))) return json({ error: "Not allowed" }, 403);
      const emp = await loadEmployee(employeeId);
      if (!emp) return json({ error: "Employee not found" }, 404);
      const cfg = await loadConfig(admin);
      const result = await recomputeNrEligibility(admin, emp, cfg);
      return json({ data: result });
    }

    if (body.action === "nr_cycles_list") {
      const employeeId = typeof body.employeeId === "string" ? body.employeeId : "";
      let q = admin.from("nr_leave_cycles").select("*").order("eligibility_date", { ascending: false }).limit(500);
      if (employeeId) {
        if (!UUID_RE.test(employeeId)) return json({ error: "Invalid employee id" }, 400);
        if (!(await canViewEmployeeLeaves(employeeId))) return json({ error: "Not allowed" }, 403);
        q = q.eq("employee_id", employeeId);
      } else if (!canReadAll) {
        if (isManager && myEmployeeId) {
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

    if (body.action === "nr_bonuses_list") {
      const employeeId = typeof body.employeeId === "string" ? body.employeeId : "";
      let q = admin.from("nr_return_bonuses").select("*").order("due_date", { ascending: false }).limit(500);
      if (employeeId) {
        if (!UUID_RE.test(employeeId)) return json({ error: "Invalid employee id" }, 400);
        if (!(await canViewEmployeeLeaves(employeeId))) return json({ error: "Not allowed" }, 403);
        q = q.eq("employee_id", employeeId);
      } else if (!canReadAll) {
        if (isManager && myEmployeeId) {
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

    if (body.action === "nr_start_leave") {
      // Manager/admin marks the planned entitlement-leave window for an NR cycle.
      if (!canAdmin && !isManager) return json({ error: "Not allowed" }, 403);
      const cycleId = typeof body.cycleId === "string" ? body.cycleId : "";
      const startDate = typeof body.startDate === "string" ? body.startDate : "";
      if (!UUID_RE.test(cycleId) || !DATE_RE.test(startDate)) return json({ error: "Invalid input" }, 400);
      const { data: cyc } = await admin.from("nr_leave_cycles").select("*").eq("id", cycleId).maybeSingle();
      if (!cyc) return json({ error: "Cycle not found" }, 404);
      if (!(await canDecideForEmployee(cyc.employee_id as string))) return json({ error: "Not allowed" }, 403);
      if (cyc.state !== "ELIGIBLE") {
        return validationError(`Cycle is in state ${cyc.state}; only ELIGIBLE cycles can start entitlement leave.`);
      }
      const entDays = Number(cyc.entitlement_days);
      const breath = Number(cyc.breathing_days);
      const start = new Date(`${startDate}T00:00:00Z`);
      const end = new Date(start.getTime() + (entDays - 1) * 86400000);
      const expReturn = new Date(end.getTime() + breath * 86400000);
      const { data, error } = await admin.from("nr_leave_cycles").update({
        leave_start_date: startDate,
        leave_end_date: end.toISOString().slice(0, 10),
        expected_return_date: expReturn.toISOString().slice(0, 10),
        state: "ENTITLEMENT_LEAVE",
      }).eq("id", cycleId).select("*").single();
      if (error) throw error;
      return json({ data });
    }

    if (body.action === "nr_record_return") {
      // Manager/admin records actual return date.
      if (!canAdmin && !isManager) return json({ error: "Not allowed" }, 403);
      const cycleId = typeof body.cycleId === "string" ? body.cycleId : "";
      const returnDate = typeof body.returnDate === "string" ? body.returnDate : "";
      if (!UUID_RE.test(cycleId) || !DATE_RE.test(returnDate)) return json({ error: "Invalid input" }, 400);
      const { data: cyc } = await admin.from("nr_leave_cycles").select("*").eq("id", cycleId).maybeSingle();
      if (!cyc) return json({ error: "Cycle not found" }, 404);
      if (!(await canDecideForEmployee(cyc.employee_id as string))) return json({ error: "Not allowed" }, 403);
      if (!cyc.leave_end_date) return validationError("Set leave start first.");
      const cfg = await loadConfig(admin);
      const result = await applyReturn(admin, cyc as NrCycle, returnDate, cfg);
      return json({ data: result });
    }

    if (body.action === "nr_mark_abscond") {
      if (!canAdmin) return json({ error: "Not allowed" }, 403);
      const cycleId = typeof body.cycleId === "string" ? body.cycleId : "";
      if (!UUID_RE.test(cycleId)) return json({ error: "Invalid input" }, 400);
      const { data: cyc } = await admin.from("nr_leave_cycles").select("*").eq("id", cycleId).maybeSingle();
      if (!cyc) return json({ error: "Cycle not found" }, 404);
      const { data: updated, error } = await admin.from("nr_leave_cycles").update({
        state: "ABSCONDED",
        appraisal_delayed: true,
      }).eq("id", cycleId).select("*").single();
      if (error) throw error;
      // Cancel pending bonuses
      await admin.from("nr_return_bonuses")
        .update({ status: "CANCELLED", cancelled_reason: "Employee absconded" })
        .eq("cycle_id", cycleId)
        .eq("status", "PENDING");
      return json({ data: updated });
    }

    if (body.action === "nr_pay_bonus") {
      if (!canAdmin) return json({ error: "Not allowed" }, 403);
      const id = typeof body.id === "string" ? body.id : "";
      if (!UUID_RE.test(id)) return json({ error: "Invalid id" }, 400);
      const { data: bonus } = await admin.from("nr_return_bonuses").select("*, nr_leave_cycles!inner(state)").eq("id", id).maybeSingle();
      if (!bonus) return json({ error: "Bonus not found" }, 404);
      if (bonus.status !== "PENDING") return validationError(`Bonus already ${bonus.status}`);
      // Re-check employee active status and cycle not absconded
      const emp = await loadEmployee(bonus.employee_id as string);
      const cfg = await loadConfig(admin);
      const cycleState = (bonus.nr_leave_cycles as { state: string } | null)?.state;
      if (!emp || cfg.inactive_statuses.includes(String(emp.status)) || cycleState === "ABSCONDED") {
        await admin.from("nr_return_bonuses").update({ status: "CANCELLED", cancelled_reason: "Employee inactive or absconded" }).eq("id", id);
        return validationError("Employee is no longer active — bonus cancelled.");
      }
      const { data, error } = await admin.from("nr_return_bonuses").update({
        status: "PAID",
        paid_at: new Date().toISOString(),
      }).eq("id", id).select("*").single();
      if (error) throw error;
      return json({ data });
    }

    // ---------- POLICY FOR ME ----------
    if (body.action === "policy_for_me") {
      if (!meEmp) return json({ data: null });
      const emp = await loadEmployee(meEmp.id as string);
      if (!emp) return json({ data: null });
      const segment = (emp.employee_segment as string) ?? "OPERATIONS";
      const isOps = segment === "OPERATIONS";
      const isNR = emp.employment_type === "NR";
      const probation = await admin.rpc("is_in_probation", { _emp: emp.id });
      const inProbation = !!probation.data;

      const allowed: string[] = [];
      if (isOps) {
        allowed.push("WEEK_OFF", "FESTIVAL", "CREDIT_27", "PERMISSION");
        if (!inProbation) allowed.push("SICK");
        if (isNR) allowed.push("HOME_LEAVE");
      } else {
        allowed.push("FLEX_OFF", "DIWALI", "FESTIVAL", "PERMISSION");
      }
      // Always allow UNPAID as fallback
      allowed.push("UNPAID");

      const now = new Date();
      const y = now.getFullYear(); const m = now.getMonth() + 1;
      const [weekoffBal, hasCredit27, worked] = await Promise.all([
        admin.rpc("weekoff_balance", { _emp: emp.id, _year: y, _month: m }),
        admin.rpc("has_credit_27", { _emp: emp.id, _target_year: y, _target_month: m }),
        admin.rpc("worked_days_in_month", { _emp: emp.id, _year: y, _month: m }),
      ]);

      let festivals: Array<{ id: string; name: string; festival_date: string }> = [];
      if (emp.religion) {
        const { data: fests } = await admin.from("festival_catalog")
          .select("id, name, festival_date")
          .eq("religion", emp.religion)
          .gte("festival_date", new Date(Date.now() - 30 * 86400000).toISOString().slice(0,10))
          .order("festival_date", { ascending: true })
          .limit(50);
        festivals = (fests ?? []) as typeof festivals;
      }

      const { data: holidays } = await admin.from("public_holidays")
        .select("holiday_date, name, applies_to")
        .gte("holiday_date", new Date().toISOString().slice(0,10))
        .order("holiday_date", { ascending: true })
        .limit(50);

      return json({ data: {
        employee_id: emp.id,
        segment, policy_type: emp.policy_type, employment_type: emp.employment_type,
        religion: emp.religion, in_probation: inProbation,
        probation_end_date: emp.probation_end_date,
        allowed_leave_types: allowed,
        balances: {
          weekoff_this_month: Number(weekoffBal.data ?? 0),
          has_credit_27: !!hasCredit27.data,
          worked_days_this_month: Number(worked.data ?? 0),
        },
        festivals, holidays: holidays ?? [],
      }});
    }

    if (body.action === "festivals_list") {
      const religion = typeof body.religion === "string" ? body.religion : "";
      let q = admin.from("festival_catalog").select("*").order("festival_date", { ascending: true }).limit(200);
      if (religion) q = q.eq("religion", religion);
      const { data, error } = await q;
      if (error) throw error;
      return json({ data: data ?? [] });
    }

    if (body.action === "holidays_list") {
      const { data, error } = await admin.from("public_holidays")
        .select("*").order("holiday_date", { ascending: true }).limit(500);
      if (error) throw error;
      return json({ data: data ?? [] });
    }

    // ---------- PERMISSIONS (early-exit) ----------
    if (body.action === "permission_apply") {
      const p = isObject(body.payload) ? body.payload : null;
      if (!p) return json({ error: "Missing payload" }, 400);
      const targetId = typeof p.employee_id === "string" && p.employee_id ? p.employee_id : myEmployeeId ?? "";
      if (!UUID_RE.test(targetId)) return json({ error: "Invalid employee id" }, 400);
      if (targetId !== myEmployeeId && !canAdmin) return json({ error: "Forbidden" }, 403);

      const request_date = typeof p.request_date === "string" ? p.request_date : "";
      const exit_time = typeof p.exit_time === "string" ? p.exit_time : "";
      const hours = Number(p.hours);
      const planned_comp_date = typeof p.planned_comp_date === "string" ? p.planned_comp_date : null;
      const reason = typeof p.reason === "string" ? p.reason.trim().slice(0, 500) : "";

      if (!DATE_RE.test(request_date)) return validationError("Pick a valid date");
      if (!/^\d{2}:\d{2}(:\d{2})?$/.test(exit_time)) return validationError("Pick a valid exit time");
      if (!Number.isFinite(hours) || hours <= 0 || hours > 8) return validationError("Hours must be between 0 and 8");

      // Sum existing permissions same day to check >2h auto-convert
      const { data: sameDay } = await admin.from("permission_requests")
        .select("hours").eq("employee_id", targetId).eq("request_date", request_date)
        .in("status", ["PENDING","APPROVED"]);
      const dayTotal = (sameDay ?? []).reduce((s, r) => s + Number(r.hours), 0) + hours;
      const autoConverted = dayTotal > 2;

      const { data: created, error } = await admin.from("permission_requests").insert({
        employee_id: targetId, request_date, exit_time, hours,
        planned_comp_date, reason: reason || null,
        status: "PENDING", auto_converted: autoConverted, created_by: userId,
      }).select("*").single();
      if (error) throw error;

      if (autoConverted) {
        // Also create a half-day UNPAID leave row for the same day.
        await admin.from("leave_requests").insert({
          employee_id: targetId, leave_type: "UNPAID",
          start_date: request_date, end_date: request_date, days: 0.5,
          reason: `[Auto] Permission > 2h converted to half-day LOP`,
          status: "PENDING", metadata: { from_permission_id: created.id },
          created_by: userId,
        });
      }
      return json({ data: created, autoConverted, dayTotalHours: dayTotal });
    }

    if (body.action === "permission_list") {
      const employeeId = typeof body.employeeId === "string" ? body.employeeId : "";
      let q = admin.from("permission_requests").select("*").order("request_date", { ascending: false }).limit(200);
      if (employeeId) {
        if (!UUID_RE.test(employeeId)) return json({ error: "Invalid employee id" }, 400);
        if (!(await canViewEmployeeLeaves(employeeId))) return json({ error: "Not allowed" }, 403);
        q = q.eq("employee_id", employeeId);
      } else if (!canReadAll) {
        if (isManager && myEmployeeId) {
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

    if (body.action === "permission_decide") {
      const id = typeof body.id === "string" ? body.id : "";
      const decision = typeof body.decision === "string" ? body.decision : "";
      const comment = typeof body.comment === "string" ? body.comment.trim().slice(0, 500) : "";
      if (!UUID_RE.test(id)) return json({ error: "Invalid id" }, 400);
      if (decision !== "APPROVED" && decision !== "REJECTED") return json({ error: "Bad decision" }, 400);
      const { data: pr } = await admin.from("permission_requests").select("*").eq("id", id).maybeSingle();
      if (!pr) return json({ error: "Not found" }, 404);
      if (!(await canDecideForEmployee(pr.employee_id as string))) return json({ error: "Forbidden" }, 403);
      const { data, error } = await admin.from("permission_requests").update({
        status: decision, approver_id: myEmployeeId, approver_comment: comment || null,
        approved_at: new Date().toISOString(),
      }).eq("id", id).select("*").single();
      if (error) throw error;
      return json({ data });
    }

    // ---------- HOLIDAY / FESTIVAL ADMIN CRUD ----------
    if (body.action === "holiday_upsert") {
      if (!canAdmin) return json({ error: "Forbidden" }, 403);
      const p = isObject(body.payload) ? body.payload : null;
      if (!p) return json({ error: "Missing payload" }, 400);
      const holiday_date = typeof p.holiday_date === "string" ? p.holiday_date : "";
      const name = typeof p.name === "string" ? p.name.trim() : "";
      const applies_to = typeof p.applies_to === "string" ? p.applies_to : "ALL";
      if (!DATE_RE.test(holiday_date) || !name) return validationError("date and name required");
      const { data, error } = await admin.from("public_holidays")
        .upsert({ holiday_date, name, applies_to, created_by: userId }, { onConflict: "holiday_date,name" })
        .select("*").single();
      if (error) throw error;
      return json({ data });
    }
    if (body.action === "holiday_delete") {
      if (!canAdmin) return json({ error: "Forbidden" }, 403);
      const id = typeof body.id === "string" ? body.id : "";
      if (!UUID_RE.test(id)) return json({ error: "Invalid id" }, 400);
      await admin.from("public_holidays").delete().eq("id", id);
      return json({ data: { ok: true } });
    }
    if (body.action === "festival_upsert") {
      if (!canAdmin) return json({ error: "Forbidden" }, 403);
      const p = isObject(body.payload) ? body.payload : null;
      if (!p) return json({ error: "Missing payload" }, 400);
      const name = typeof p.name === "string" ? p.name.trim() : "";
      const religion = typeof p.religion === "string" ? p.religion : "";
      const festival_date = typeof p.festival_date === "string" ? p.festival_date : "";
      if (!name || !religion || !DATE_RE.test(festival_date)) return validationError("name, religion, date required");
      const { data, error } = await admin.from("festival_catalog")
        .upsert({ name, religion, festival_date, created_by: userId }, { onConflict: "name,religion,festival_date" })
        .select("*").single();
      if (error) throw error;
      return json({ data });
    }
    if (body.action === "festival_delete") {
      if (!canAdmin) return json({ error: "Forbidden" }, 403);
      const id = typeof body.id === "string" ? body.id : "";
      if (!UUID_RE.test(id)) return json({ error: "Invalid id" }, 400);
      await admin.from("festival_catalog").delete().eq("id", id);
      return json({ data: { ok: true } });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("leave-admin failed", error);
    const msg = (error as { message?: string })?.message ?? "Something went wrong.";
    return json({ error: msg }, 400);
  }
});

// ============== NR ENGINE HELPERS ==============

interface NrCycle {
  id: string;
  employee_id: string;
  tier: number;
  eligibility_date: string;
  entitlement_days: number;
  breathing_days: number;
  leave_start_date: string | null;
  leave_end_date: string | null;
  expected_return_date: string | null;
  actual_return_date: string | null;
  breathing_used: number;
  state: string;
  appraisal_delayed: boolean;
}

function addDays(date: string, days: number): string {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + days * 86400000).toISOString().slice(0, 10);
}

function diffDays(a: string, b: string): number {
  return Math.round((new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86400000);
}

async function countWorkedDays(
  admin: ReturnType<typeof createClient>,
  employeeId: string,
  fromDate: string,
  toDate: string,
): Promise<number> {
  // PRESENT, LATE, HALF_DAY count as worked. LEAVE / HOLIDAY / ABSENT do not.
  // Breathing/unapproved days never appear here because they're tracked
  // separately in nr_leave_cycles.
  const { data } = await admin
    .from("attendance_logs")
    .select("status")
    .eq("employee_id", employeeId)
    .gte("log_date", fromDate)
    .lte("log_date", toDate);
  let worked = 0;
  for (const r of (data ?? []) as Array<{ status: string }>) {
    if (r.status === "PRESENT" || r.status === "LATE" || r.status === "WFH") worked += 1;
    else if (r.status === "HALF_DAY") worked += 0.5;
  }
  return worked;
}

async function recomputeNrEligibility(
  admin: ReturnType<typeof createClient>,
  emp: { id: string; date_of_joining: string | null; employment_type: string },
  cfg: LeaveConfig,
): Promise<{ employment_type: string; worked_days: number; tiers: Array<{ tier: number; reached: boolean; cycle_id: string | null }>}> {
  if (emp.employment_type !== "NR" || !emp.date_of_joining) {
    return { employment_type: emp.employment_type, worked_days: 0, tiers: [] };
  }
  const today = todayIST();
  const lookbackStart = addDays(today, -cfg.nr_working_days_lookback);
  const from = emp.date_of_joining > lookbackStart ? emp.date_of_joining : lookbackStart;
  const worked = await countWorkedDays(admin, emp.id, from, today);

  const tiersOut: Array<{ tier: number; reached: boolean; cycle_id: string | null }> = [];
  const tiers: Array<{ tier: 180 | 300; entitlement: number; breathing: number }> = [
    { tier: 180, entitlement: cfg.nr_tier_180_days, breathing: cfg.nr_breathing_180_days },
    { tier: 300, entitlement: cfg.nr_tier_300_days, breathing: cfg.nr_breathing_300_days },
  ];

  for (const t of tiers) {
    const reached = worked >= t.tier;
    let cycleId: string | null = null;
    if (reached) {
      const { data: existing } = await admin
        .from("nr_leave_cycles")
        .select("id")
        .eq("employee_id", emp.id)
        .eq("tier", t.tier)
        .maybeSingle();
      if (existing) {
        cycleId = existing.id as string;
      } else {
        const { data: ins } = await admin.from("nr_leave_cycles").insert({
          employee_id: emp.id,
          tier: t.tier,
          eligibility_date: today,
          entitlement_days: t.entitlement,
          breathing_days: t.breathing,
          state: "ELIGIBLE",
        }).select("id").single();
        cycleId = (ins?.id as string) ?? null;
      }
    }
    tiersOut.push({ tier: t.tier, reached, cycle_id: cycleId });
  }
  return { employment_type: emp.employment_type, worked_days: worked, tiers: tiersOut };
}

async function applyReturn(
  admin: ReturnType<typeof createClient>,
  cyc: NrCycle,
  returnDate: string,
  cfg: LeaveConfig,
): Promise<NrCycle> {
  const leaveEnd = cyc.leave_end_date!;
  const expected = cyc.expected_return_date!;
  let state: NrCycle["state"];
  let breathingUsed = 0;
  let appraisalDelayed = cyc.appraisal_delayed;

  if (returnDate <= leaveEnd) {
    // Returned within entitlement window — no breathing used
    state = "RETURNED";
  } else if (returnDate <= expected) {
    // Within breathing — counted SEPARATELY from leave and from worked days
    state = "RETURNED";
    breathingUsed = diffDays(leaveEnd, returnDate);
  } else {
    // Late beyond breathing → unapproved
    state = "UNAPPROVED";
    breathingUsed = cyc.breathing_days;
    appraisalDelayed = true;
  }

  const { data: updated, error } = await admin.from("nr_leave_cycles").update({
    actual_return_date: returnDate,
    breathing_used: breathingUsed,
    state,
    appraisal_delayed: appraisalDelayed,
  }).eq("id", cyc.id).select("*").single();
  if (error) throw error;

  if (state === "UNAPPROVED") {
    // Apply LOP: insert an UNPAID leave_request for the late period (post-breathing → return).
    const lopStart = addDays(expected, 1);
    if (lopStart <= returnDate) {
      const days = diffDays(lopStart, returnDate) + 1;
      await admin.from("leave_requests").insert({
        employee_id: cyc.employee_id,
        leave_type: "UNPAID",
        start_date: lopStart,
        end_date: returnDate,
        days,
        reason: `[NR] Late return beyond breathing period (cycle ${cyc.tier}d) — auto LOP.`,
        status: "APPROVED",
        approved_at: new Date().toISOString(),
      });
      await admin.rpc("mark_leave_attendance", {
        _employee_id: cyc.employee_id,
        _start_date: lopStart,
        _end_date: returnDate,
      });
    }
    // No bonuses scheduled for UNAPPROVED returns.
  } else {
    // Schedule bonuses for the matching tier
    const milestones = cyc.tier === 300 ? cfg.nr_bonus_milestones_300 : cfg.nr_bonus_milestones_180;
    for (const ms of milestones) {
      const due = addDays(returnDate, ms);
      await admin.from("nr_return_bonuses").insert({
        cycle_id: cyc.id,
        employee_id: cyc.employee_id,
        milestone_days: ms,
        bonus_days: cfg.nr_bonus_days,
        due_date: due,
        status: "PENDING",
      });
    }
  }

  return updated as NrCycle;
}
