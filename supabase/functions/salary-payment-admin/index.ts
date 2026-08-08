// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const VAULT_KEY = Deno.env.get("CREDENTIAL_VAULT_KEY") ?? "";

const admin = () => createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const asUser = (jwt: string) =>
  createClient(SUPABASE_URL, SERVICE_KEY, { global: { headers: { Authorization: `Bearer ${jwt}` } }, auth: { persistSession: false } });

const HR_ROLES = ["MD", "MANAGER"];
const READ_ROLES = ["MD", "MANAGER", "HR"];

async function requireAuth(req: Request) {
  const authz = req.headers.get("Authorization") ?? "";
  const jwt = authz.replace(/^Bearer\s+/i, "");
  if (!jwt) throw json({ error: "Unauthorized" }, 401);
  const client = asUser(jwt);
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw json({ error: "Unauthorized" }, 401);
  const { data: roles } = await admin().from("user_roles").select("role").eq("user_id", data.user.id);
  const roleNames = (roles ?? []).map((r) => r.role);
  return { user: data.user, roles: roleNames, jwt };
}

function json(body: any, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

function mask(acct?: string | null) {
  if (!acct) return null;
  if (acct.length <= 4) return `••${acct}`;
  return `••••${acct.slice(-4)}`;
}

async function decryptAcct(enc?: string | null) {
  if (!enc || !VAULT_KEY) return null;
  const { data, error } = await admin().rpc("vault_decrypt", { _cipher: enc, _key: VAULT_KEY });
  if (error) return null;
  return data as string | null;
}

async function encryptAcct(plain?: string | null) {
  if (!plain || !VAULT_KEY) return null;
  const { data, error } = await admin().rpc("vault_encrypt", { _plain: plain, _key: VAULT_KEY });
  if (error) return null;
  return data as string | null;
}

const UpdateSchema = z.object({
  employee_id: z.string().uuid(),
  payment_mode: z.enum(["BANK", "CASH", "BOTH"]),
  bank_name: z.string().max(120).optional().nullable(),
  account_holder_name: z.string().max(120).optional().nullable(),
  account_number: z.string().min(4).max(40).optional().nullable(),
  ifsc_code: z.string().max(20).optional().nullable(),
  bank_branch: z.string().max(120).optional().nullable(),
  bank_amount_paise: z.number().int().min(0).optional().default(0),
  cash_amount_paise: z.number().int().min(0).optional().default(0),
  effective_from: z.string().optional().nullable(),
  reason: z.string().max(500).optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const url = new URL(req.url);
    const action = url.searchParams.get("action") ?? "";
    const ctx = await requireAuth(req);
    const isHR = ctx.roles.some((r) => HR_ROLES.includes(r));
    const canRead = ctx.roles.some((r) => READ_ROLES.includes(r));
    const db = admin();

    if (action === "getConfig") {
      const employee_id = url.searchParams.get("employee_id") ?? "";
      if (!employee_id) return json({ error: "employee_id required" }, 400);
      const { data: empRow } = await db.from("employees").select("id, user_id, first_name, last_name, employee_code").eq("id", employee_id).maybeSingle();
      const emp = empRow ? { ...empRow, full_name: [empRow.first_name, empRow.last_name].filter(Boolean).join(" ") } : null;
      const isSelf = emp?.user_id === ctx.user.id;
      if (!isSelf && !canRead) return json({ error: "Forbidden" }, 403);

      const { data: cfg } = await db.from("employee_payroll_settings").select("*").eq("employee_id", employee_id).maybeSingle();
      const { data: latest } = await db
        .from("payroll_records")
        .select("net_paise, gross_paise, period_year, period_month, status")
        .eq("employee_id", employee_id)
        .order("period_year", { ascending: false })
        .order("period_month", { ascending: false })
        .limit(1)
        .maybeSingle();

      let account_number: string | null = null;
      if (isHR && cfg?.account_number_enc) account_number = await decryptAcct(cfg.account_number_enc);

      return json({
        employee: emp,
        config: cfg ?? null,
        latest_payroll: latest ?? null,
        account_number_masked: mask(await decryptAcct(cfg?.account_number_enc)),
        account_number: isHR ? account_number : null,
      });
    }

    if (action === "updateConfig") {
      if (!isHR) return json({ error: "Forbidden" }, 403);
      const parsed = UpdateSchema.safeParse(await req.json());
      if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
      const p = parsed.data;

      const patch: Record<string, any> = {
        payment_mode: p.payment_mode,
        bank_name: p.bank_name ?? null,
        account_holder_name: p.account_holder_name ?? null,
        ifsc_code: p.ifsc_code ?? null,
        bank_branch: p.bank_branch ?? null,
        bank_amount_paise: p.payment_mode === "BOTH" ? p.bank_amount_paise ?? 0 : 0,
        cash_amount_paise: p.payment_mode === "BOTH" ? p.cash_amount_paise ?? 0 : 0,
        payment_mode_effective_from: p.effective_from ?? null,
        payment_mode_notes: p.notes ?? null,
      };
      if (p.account_number !== undefined) {
        patch.account_number_enc = p.account_number ? await encryptAcct(p.account_number) : null;
      }

      const { data: existing } = await db.from("employee_payroll_settings").select("id").eq("employee_id", p.employee_id).maybeSingle();
      let saveErr: any = null;
      if (existing) {
        const { error } = await db.from("employee_payroll_settings").update(patch).eq("id", existing.id);
        saveErr = error;
      } else {
        const { error } = await db.from("employee_payroll_settings").insert({ employee_id: p.employee_id, ...patch });
        saveErr = error;
      }
      if (saveErr) return json({ error: saveErr.message }, 400);

      // Enrich audit rows with reason/ip/ua for the most recent entries this second
      const ip = req.headers.get("x-forwarded-for") ?? null;
      const ua = req.headers.get("user-agent") ?? null;
      if (p.reason || ip || ua) {
        await db
          .from("salary_payment_audit")
          .update({ reason: p.reason ?? null, ip, user_agent: ua })
          .eq("employee_id", p.employee_id)
          .is("reason", null)
          .gte("created_at", new Date(Date.now() - 5000).toISOString());
      }
      return json({ ok: true });
    }

    if (action === "listHistory") {
      const employee_id = url.searchParams.get("employee_id");
      let selfEmployeeId: string | null = null;
      if (!canRead) {
        const { data: me } = await db.from("employees").select("id").eq("user_id", ctx.user.id).maybeSingle();
        selfEmployeeId = me?.id ?? null;
        if (!selfEmployeeId || !employee_id || employee_id !== selfEmployeeId) {
          return json({ error: "Forbidden" }, 403);
        }
      }
      const q = db.from("salary_payment_history").select("*").order("period_year", { ascending: false }).order("period_month", { ascending: false }).limit(120);
      if (employee_id) q.eq("employee_id", employee_id);
      const { data, error } = await q;
      if (error) return json({ error: error.message }, 400);
      return json({ items: data ?? [] });
    }

    if (action === "listChangeRequests") {
      if (!canRead) return json({ error: "Forbidden" }, 403);
      const { data: raw, error } = await db
        .from("salary_payment_change_requests")
        .select("*, employees:employee_id(first_name, last_name, employee_code)")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) return json({ error: error.message }, 400);
      const data = (raw ?? []).map((r: any) => ({
        ...r,
        employees: r.employees
          ? { ...r.employees, full_name: [r.employees.first_name, r.employees.last_name].filter(Boolean).join(" ") }
          : null,
      }));
      return json({ items: data ?? [] });
    }

    if (action === "reviewChange") {
      if (!isHR) return json({ error: "Forbidden" }, 403);
      const { id, decision, notes } = await req.json();
      if (!id || !["APPROVED", "REJECTED"].includes(decision)) return json({ error: "invalid" }, 400);
      const { error } = await db.from("salary_payment_change_requests")
        .update({ status: decision, reviewed_by: ctx.user.id, review_notes: notes ?? null })
        .eq("id", id);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (action === "dashboard") {
      const scope = url.searchParams.get("scope") ?? "hr";
      if (scope === "employee") {
        const empId = url.searchParams.get("employee_id");
        if (!empId) return json({ error: "employee_id required" }, 400);
        if (!canRead) {
          const { data: me } = await db.from("employees").select("id").eq("user_id", ctx.user.id).maybeSingle();
          if (!me?.id || me.id !== empId) return json({ error: "Forbidden" }, 403);
        }
        const { data: history } = await db
          .from("salary_payment_history")
          .select("*").eq("employee_id", empId)
          .order("period_year", { ascending: false }).order("period_month", { ascending: false })
          .limit(24);
        const { data: cfg } = await db.from("employee_payroll_settings").select("payment_mode,bank_amount_paise,cash_amount_paise,bank_name").eq("employee_id", empId).maybeSingle();
        return json({ history: history ?? [], config: cfg });
      }
      if (!canRead) return json({ error: "Forbidden" }, 403);

      const { data: settings } = await db
        .from("employee_payroll_settings")
        .select("employee_id, payment_mode, bank_amount_paise, cash_amount_paise, employees:employee_id(location_id, designation, business_function_id, is_deleted, business_functions:business_function_id(name))");
      const rows = (settings ?? []).filter((r: any) => !r.employees?.is_deleted);

      const modeCounts = rows.reduce<Record<string, number>>((a, r: any) => { a[r.payment_mode] = (a[r.payment_mode] ?? 0) + 1; return a; }, {});
      const byDept: Record<string, Record<string, number>> = {};
      for (const r of rows as any[]) {
        const d = r.employees?.business_functions?.name ?? r.employees?.designation ?? "—";
        byDept[d] = byDept[d] ?? { BANK: 0, CASH: 0, BOTH: 0 };
        byDept[d][r.payment_mode] = (byDept[d][r.payment_mode] ?? 0) + 1;
      }

      const { data: latest } = await db
        .from("salary_payment_history")
        .select("bank_paise, cash_paise, mode, status, period_year, period_month, created_at")
        .order("created_at", { ascending: false })
        .limit(500);
      const totalBank = (latest ?? []).reduce((a, r) => a + Number(r.bank_paise), 0);
      const totalCash = (latest ?? []).reduce((a, r) => a + Number(r.cash_paise), 0);
      const trend: Record<string, { bank: number; cash: number }> = {};
      for (const r of latest ?? []) {
        const k = `${r.period_year}-${String(r.period_month).padStart(2, "0")}`;
        trend[k] = trend[k] ?? { bank: 0, cash: 0 };
        trend[k].bank += Number(r.bank_paise);
        trend[k].cash += Number(r.cash_paise);
      }
      return json({
        modeCounts,
        byDept,
        totals: { bank_paise: totalBank, cash_paise: totalCash, count: rows.length },
        trend: Object.entries(trend).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({ period: k, ...v })),
      });
    }

    if (action === "report") {
      if (!canRead) return json({ error: "Forbidden" }, 403);
      const type = url.searchParams.get("type") ?? "mode";
      if (type === "audit") {
        const { data } = await db.from("salary_payment_audit").select("*").order("created_at", { ascending: false }).limit(2000);
        return json({ items: data ?? [] });
      }
      const { data: raw } = await db
        .from("salary_payment_history")
        .select("*, employees:employee_id(first_name, last_name, employee_code, business_functions:business_function_id(name))")
        .order("period_year", { ascending: false })
        .order("period_month", { ascending: false })
        .limit(2000);
      const items = (raw ?? []).map((r: any) => ({
        ...r,
        employees: r.employees
          ? {
              ...r.employees,
              full_name: [r.employees.first_name, r.employees.last_name].filter(Boolean).join(" "),
              department: r.employees.business_functions?.name ?? null,
            }
          : null,
      }));
      return json({ items });
    }

    return json({ error: "unknown action" }, 400);
  } catch (e: any) {
    if (e instanceof Response) return e;
    return json({ error: e?.message ?? "Server error" }, 500);
  }
});
