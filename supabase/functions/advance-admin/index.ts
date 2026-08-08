// Salary advance flow — Employee → Nominee (guarantor) → HR (final sanction).
// Actions:
//   request          -> employee creates a request (status pending_nominee)
//   list             -> list advances scoped by tab / role
//   get              -> single advance with relations
//   nominee_decision -> nominee approves (-> pending_hr) or rejects
//   hr_decision      -> HR sanctions (-> approved, disbursed) or rejects
//   cancel           -> requester cancels while still pending_nominee (goes to rejected)
import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const HR_ROLES = new Set(["MD", "HR"]);
const MD_ROLES = new Set(["MD"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
const validationError = (m: string) => json({ error: m, kind: "validation" });
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

async function loadConfig(admin: ReturnType<typeof createClient>) {
  const { data } = await admin.from("system_config").select("key, value").eq("scope", "GLOBAL").eq("is_active", true)
    .in("key", ["advance.default_recovery_months", "advance.max_amount_paise"]);
  let recovery = 3, maxAmt = 5000000;
  for (const r of data ?? []) {
    const v = r.value as unknown; const n = typeof v === "number" ? v : Number(v);
    if (Number.isFinite(n)) {
      if (r.key === "advance.default_recovery_months") recovery = n;
      if (r.key === "advance.max_amount_paise") maxAmt = n;
    }
  }
  return { defaultRecoveryMonths: recovery, maxAmountPaise: maxAmt };
}

const SELECT_COLS =
  "id, employee_id, amount_paise, reason, attester_employee_id, nominee_id, recovery_months, repayment_months, per_month_paise, monthly_deduction_amount, recovered_paise, fallback_to_attester, status, attester_approved_at, admin_approved_by, admin_approved_at, rejected_reason, disbursed_at, notes, created_at, updated_at, " +
  "employees:employees!salary_advances_employee_id_fkey(id, first_name, last_name, employee_code), " +
  "nominee:employees!salary_advances_attester_employee_id_fkey(id, first_name, last_name, employee_code)";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !svc) return json({ error: "Server not configured" }, 500);

  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Please sign in again" }, 401);

  const auth = createClient(url, anon, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: claims, error: claimsErr } = await auth.auth.getClaims(token);
  const userId = claims?.claims?.sub;
  if (claimsErr || !userId) return json({ error: "Please sign in again" }, 401);

  const admin = createClient(url, svc, { auth: { autoRefreshToken: false, persistSession: false } });

  const { data: roleRows } = await admin.from("user_roles").select("role").eq("user_id", userId);
  const roles = new Set((roleRows ?? []).map((r) => r.role as string));
  const isHR = [...roles].some((r) => HR_ROLES.has(r));
  const isMD = [...roles].some((r) => MD_ROLES.has(r));

  const { data: meEmp } = await admin.from("employees").select("id").or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`).maybeSingle();
  const myEmployeeId = (meEmp?.id as string | undefined) ?? null;

  const body = await req.json().catch(() => null);
  if (!isObject(body) || typeof body.action !== "string") return json({ error: "Invalid request" }, 400);

  const cfg = await loadConfig(admin);

  try {
    switch (body.action) {
      case "request": {
        if (!myEmployeeId) return json({ error: "No employee profile" }, 403);
        const amount = Number(body.amount_paise);
        const reason = String(body.reason ?? "").trim();
        const nomineeId = String(body.nominee_id ?? body.attester_employee_id ?? "");
        const months = Number(body.repayment_months ?? body.recovery_months ?? cfg.defaultRecoveryMonths);
        const fallback = body.fallback_to_attester !== false;
        if (!Number.isFinite(amount) || amount <= 0) return validationError("Amount is required");
        if (amount > cfg.maxAmountPaise) return validationError(`Amount exceeds max allowed (₹${cfg.maxAmountPaise / 100})`);
        if (reason.length < 3) return validationError("Reason is required");
        if (!UUID_RE.test(nomineeId)) return validationError("Pick a nominee (guarantor)");
        if (nomineeId === myEmployeeId) return validationError("Nominee must be a different employee");
        if (!Number.isInteger(months) || months < 1 || months > 4) return validationError("Repayment months must be between 1 and 4");

        // Rule: max advance = 50% of monthly salary (ctc_paise / 12)
        const { data: emp } = await admin.from("employees").select("ctc_paise").eq("id", myEmployeeId).maybeSingle();
        const ctc = Number(emp?.ctc_paise ?? 0);
        if (!ctc || ctc <= 0) return validationError("Your salary is not set. Please contact HR before requesting an advance.");
        const monthly = Math.floor(ctc / 12);
        const maxAdvance = Math.floor(monthly / 2);
        if (amount > maxAdvance) {
          return validationError(`Advance cannot exceed 50% of your monthly salary (max ₹${(maxAdvance / 100).toLocaleString("en-IN")})`);
        }

        // Rule: only one open advance at a time (any pending_* or approved status)
        const { data: existing } = await admin.from("salary_advances")
          .select("id, status")
          .eq("employee_id", myEmployeeId)
          .in("status", ["pending_nominee", "pending_hr", "approved"])
          .limit(1);
        if (existing && existing.length > 0) {
          return validationError("You already have an active advance. Only one advance can be open at a time.");
        }

        const perMonth = Math.ceil(amount / months);
        const { data, error } = await admin.from("salary_advances").insert({
          employee_id: myEmployeeId,
          amount_paise: amount,
          reason,
          attester_employee_id: nomineeId, // physical column feeds nominee_id alias
          recovery_months: months,
          per_month_paise: perMonth,
          fallback_to_attester: fallback,
          status: "pending_nominee",
          created_by: userId,
        }).select(SELECT_COLS).single();
        if (error) throw error;
        return json({ data });
      }

      case "list": {
        // tab: "mine" | "nominee" | "hr_queue" | "all_md" | undefined
        const tab = typeof body.tab === "string" ? body.tab : null;
        const status = typeof body.status === "string" ? body.status : null;
        const employeeId = typeof body.employee_id === "string" ? body.employee_id : null;

        let q = admin.from("salary_advances").select(SELECT_COLS).order("created_at", { ascending: false }).limit(500);

        if (tab === "all_md") {
          if (!isMD) return json({ error: "MD only" }, 403);
        } else if (tab === "hr_queue") {
          if (!isHR) return json({ error: "HR only" }, 403);
          q = q.eq("status", "pending_hr");
        } else if (tab === "nominee") {
          if (!myEmployeeId) return json({ data: [] });
          q = q.eq("attester_employee_id", myEmployeeId);
        } else if (tab === "mine") {
          if (!myEmployeeId) return json({ data: [] });
          q = q.eq("employee_id", myEmployeeId);
        } else if (employeeId) {
          // Only HR/MD may query an arbitrary employee; others are limited to
          // advances they requested or are the nominee (guarantor) for.
          if (!isHR && !isMD) {
            if (!myEmployeeId) return json({ error: "Forbidden" }, 403);
            q = q.eq("employee_id", employeeId)
              .or(`employee_id.eq.${myEmployeeId},attester_employee_id.eq.${myEmployeeId}`);
          } else {
            q = q.eq("employee_id", employeeId);
          }
        } else if (!isHR && !isMD) {
          if (!myEmployeeId) return json({ data: [] });
          q = q.or(`employee_id.eq.${myEmployeeId},attester_employee_id.eq.${myEmployeeId}`);
        }
        if (status) q = q.eq("status", status);

        const { data, error } = await q;
        if (error) throw error;
        return json({ data });
      }

      case "get": {
        const id = String(body.id ?? "");
        if (!UUID_RE.test(id)) return validationError("id is required");
        const { data, error } = await admin.from("salary_advances").select(SELECT_COLS).eq("id", id).maybeSingle();
        if (error) throw error;
        if (!data) return json({ error: "Not found" }, 404);
        const owns = data.employee_id === myEmployeeId || data.attester_employee_id === myEmployeeId;
        if (!owns && !isHR && !isMD) return json({ error: "Forbidden" }, 403);
        return json({ data });
      }

      // Nominee signs / declines. Bypasses managers entirely.
      case "nominee_decision":
      case "attest": {
        const id = String(body.id ?? "");
        const approve = body.approve !== false;
        const reason = typeof body.reason === "string" ? body.reason : null;
        if (!UUID_RE.test(id)) return validationError("id is required");
        const { data: row } = await admin.from("salary_advances").select("id, status, attester_employee_id").eq("id", id).maybeSingle();
        if (!row) return json({ error: "Not found" }, 404);
        if (!myEmployeeId || row.attester_employee_id !== myEmployeeId) return json({ error: "You are not the nominee" }, 403);
        if (row.status !== "pending_nominee") return validationError(`Cannot act from status ${row.status}`);

        const patch: Record<string, unknown> = approve
          ? { status: "pending_hr", attester_approved_at: new Date().toISOString() }
          : { status: "rejected", rejected_reason: reason ?? "Declined by nominee" };
        const { data, error } = await admin.from("salary_advances").update(patch).eq("id", id).select(SELECT_COLS).single();
        if (error) throw error;
        return json({ data });
      }

      // HR final sanction. Managers no longer approve.
      case "hr_decision":
      case "approve": {
        if (!isHR) return json({ error: "Only HR/MD can sanction advances" }, 403);
        const id = String(body.id ?? "");
        const approve = body.approve !== false && body.action !== "reject";
        const reason = typeof body.reason === "string" ? body.reason : null;
        if (!UUID_RE.test(id)) return validationError("id is required");
        const { data: row } = await admin.from("salary_advances").select("id, status, amount_paise, recovery_months").eq("id", id).maybeSingle();
        if (!row) return json({ error: "Not found" }, 404);
        if (row.status !== "pending_hr") return validationError(`HR can only sanction pending_hr requests (currently ${row.status})`);

        if (!approve) {
          const { data, error } = await admin.from("salary_advances").update({
            status: "rejected", rejected_reason: reason ?? "Rejected by HR",
          }).eq("id", id).select(SELECT_COLS).single();
          if (error) throw error;
          return json({ data });
        }

        const months = Number(row.recovery_months) || cfg.defaultRecoveryMonths;
        const perMonth = Math.ceil(Number(row.amount_paise) / months);
        const now = new Date().toISOString();
        const { data, error } = await admin.from("salary_advances").update({
          status: "approved",
          per_month_paise: perMonth,
          admin_approved_by: userId,
          admin_approved_at: now,
          disbursed_at: now,
        }).eq("id", id).select(SELECT_COLS).single();
        if (error) throw error;
        return json({ data });
      }

      case "reject": {
        // HR-side reject shortcut (kept for older callers).
        if (!isHR) return json({ error: "Only HR/MD can reject" }, 403);
        const id = String(body.id ?? "");
        const reason = typeof body.reason === "string" ? body.reason : "Rejected";
        if (!UUID_RE.test(id)) return validationError("id is required");
        const { data: row } = await admin.from("salary_advances").select("status").eq("id", id).maybeSingle();
        if (!row) return json({ error: "Not found" }, 404);
        if (!["pending_nominee", "pending_hr"].includes(row.status)) {
          return validationError(`Cannot reject from status ${row.status}`);
        }
        const { data, error } = await admin.from("salary_advances").update({
          status: "rejected", rejected_reason: reason,
        }).eq("id", id).select(SELECT_COLS).single();
        if (error) throw error;
        return json({ data });
      }

      case "cancel": {
        const id = String(body.id ?? "");
        if (!UUID_RE.test(id)) return validationError("id is required");
        const { data: row } = await admin.from("salary_advances").select("status, employee_id").eq("id", id).maybeSingle();
        if (!row) return json({ error: "Not found" }, 404);
        const owns = row.employee_id === myEmployeeId;
        if (!owns && !isHR && !isMD) return json({ error: "Forbidden" }, 403);
        if (row.status !== "pending_nominee") {
          return validationError("Can only cancel before the nominee has signed");
        }
        const { data, error } = await admin.from("salary_advances").update({
          status: "rejected", rejected_reason: "Cancelled by requester",
        }).eq("id", id).select(SELECT_COLS).single();
        if (error) throw error;
        return json({ data });
      }

      default:
        return json({ error: `Unknown action: ${body.action}` }, 400);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error";
    console.error("[advance-admin]", message, err);
    return json({ error: message }, 500);
  }
});
