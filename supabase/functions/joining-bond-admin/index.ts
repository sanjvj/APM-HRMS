// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BUCKET = "hr-letters";

const admin = () => createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const asUser = (jwt: string) =>
  createClient(SUPABASE_URL, SERVICE_KEY, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false },
  });

const HR_ROLES = ["MD", "MANAGER"];
const READ_ROLES = ["MD", "MANAGER", "HR"];

function json(body: any, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function requireAuth(req: Request) {
  const authz = req.headers.get("Authorization") ?? "";
  const jwt = authz.replace(/^Bearer\s+/i, "");
  if (!jwt) throw json({ error: "Unauthorized" }, 401);
  const client = asUser(jwt);
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw json({ error: "Unauthorized" }, 401);
  const { data: roles } = await admin().from("user_roles").select("role").eq("user_id", data.user.id);
  const roleNames = (roles ?? []).map((r) => r.role as string);
  return { user: data.user, roles: roleNames, jwt };
}

async function currentEmployeeId(userId: string): Promise<string | null> {
  const { data } = await admin()
    .from("employees")
    .select("id")
    .or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`)
    .maybeSingle();
  return data?.id ?? null;
}

const DEFAULT_REFUND = [
  "Completion of contractual service period",
  "Proper resignation with notice period served",
  "Termination by employer without misconduct",
  "Return of all company assets in good condition",
];
const DEFAULT_RELEASE = ["Full completion of notice period", "No pending disciplinary case", "Clearance from all departments"];
const DEFAULT_FORFEIT = [
  "Resignation without serving notice period",
  "Termination for proven misconduct",
  "Absconding from duty",
  "Leaving during probation without notice",
  "Non-return of company assets",
];

async function nextAgreementNumber(): Promise<string> {
  const { data } = await admin().rpc("nextval" as any, {} as any).select().maybeSingle();
  // Fallback: use sequence via SQL
  const { data: s } = await admin().rpc("sql_next_val" as any, {} as any).select().maybeSingle().then(
    () => ({ data: null }),
    () => ({ data: null }),
  );
  void data; void s;
  // Query the sequence directly using a raw SQL RPC alternative:
  const { data: row } = await admin()
    .from("joining_bonds")
    .select("agreement_number")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const year = new Date().getFullYear();
  let next = 1;
  if (row?.agreement_number) {
    const m = String(row.agreement_number).match(/^JB-(\d{4})-(\d+)$/);
    if (m && Number(m[1]) === year) next = Number(m[2]) + 1;
  }
  return `JB-${year}-${String(next).padStart(6, "0")}`;
}

async function nextLetterNumber(prefix = "JBA"): Promise<string> {
  const year = new Date().getFullYear();
  const { data: row } = await admin()
    .from("hr_letters")
    .select("letter_number")
    .like("letter_number", `${prefix}-${year}-%`)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  let next = 1;
  if (row?.letter_number) {
    const m = String(row.letter_number).match(/^[A-Z]+-\d{4}-(\d+)$/);
    if (m) next = Number(m[1]) + 1;
  }
  return `${prefix}-${year}-${String(next).padStart(6, "0")}`;
}

function paiseFmt(p: number) {
  return `₹${(p / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function escHtml(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildAgreementHtml(bond: any, emp: any) {
  const daily = paiseFmt(bond.daily_rate_paise);
  const amount = paiseFmt(bond.bond_amount_paise);
  const salary = paiseFmt(bond.monthly_salary_paise);
  const today = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });
  const refunds = (bond.refund_conditions as string[]).map((c) => `<li>${escHtml(c)}</li>`).join("");
  const forfeits = (bond.forfeiture_conditions as string[]).map((c) => `<li>${escHtml(c)}</li>`).join("");
  const first = escHtml(emp.first_name ?? "");
  const last = escHtml(emp.last_name ?? "");
  const code = escHtml(emp.employee_code ?? "");
  const agreementNo = escHtml(bond.agreement_number);
  const policy = escHtml(bond.policy_type ?? "-");
  const empType = escHtml(bond.employee_type ?? "-");
  const startDate = escHtml(bond.start_date);
  const endDate = escHtml(bond.end_date ?? "-");
  const days = escHtml(bond.multiplier_days);
  const factor = escHtml(bond.multiplier_factor);
  const bondId = escHtml(bond.id);
  return `<!doctype html><html><head><meta charset="utf-8"/><title>Joining Bond Agreement</title>
  <style>body{font-family:Georgia,serif;padding:48px;color:#1a1a1a;line-height:1.55}
  h1{font-size:22px;text-align:center;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:6px}
  h2{font-size:14px;text-align:center;font-weight:normal;color:#666;margin-top:0;margin-bottom:32px}
  .row{display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px}
  table{width:100%;border-collapse:collapse;margin:16px 0}
  td,th{border:1px solid #ccc;padding:8px 10px;font-size:13px;text-align:left}
  th{background:#f7f2e7}
  .sign{margin-top:64px;display:flex;justify-content:space-between}
  .sign div{width:40%;text-align:center;border-top:1px solid #333;padding-top:6px;font-size:12px}
  .cond{font-size:13px;padding-left:20px}
  .no{color:#8a1a1a;font-weight:bold}
  .footer{margin-top:40px;font-size:11px;color:#666;text-align:center;border-top:1px solid #eee;padding-top:10px}</style></head>
  <body>
  
  <h1>Joining Bond Agreement</h1>
  <h2>Annapoorna Mithai — Agreement No. ${agreementNo}</h2>
  <div class="row"><span><b>Date:</b> ${today}</span><span><b>Employee ID:</b> ${code}</span></div>
  <p>This Joining Bond Agreement ("Agreement") is executed between <b>Annapoorna Mithai</b> ("Company")
  and <b>${first} ${last}</b> ("Employee") on the date above.</p>
  <table>
    <tr><th>Employee Name</th><td>${first} ${last}</td>
        <th>Employee ID</th><td>${code}</td></tr>
    <tr><th>Policy Type</th><td>${policy}</td>
        <th>Employee Type</th><td>${empType}</td></tr>
    <tr><th>Monthly Salary</th><td>${salary}</td>
        <th>Daily Rate (÷30)</th><td>${daily}</td></tr>
    <tr><th>Formula</th><td colspan="3">(Monthly Salary ÷ 30) × ${days} × ${factor} = <b>${amount}</b></td></tr>
    <tr><th>Joining Bond Amount</th><td colspan="3"><b>${amount}</b></td></tr>
    <tr><th>Start Date</th><td>${startDate}</td>
        <th>End Date</th><td>${endDate}</td></tr>
  </table>
  <p><b>Nature of Bond.</b> The Joining Bond is a <u>refundable contractual security deposit</u> held against the Employee's
  contractual obligations. It is <b>not</b> a wage or salary deduction and is not adjusted against any earned wages.</p>
  <p><b>Refund / Release Conditions.</b> The full Joining Bond amount will be refunded on satisfaction of any of the following:</p>
  <ul class="cond">${refunds}</ul>
  <p><b>Forfeiture Conditions.</b> The Joining Bond will stand forfeited in the following situations:</p>
  <ul class="cond">${forfeits}</ul>
  <p>All earned wages of the Employee, if any, will always be paid on the next salary cycle and will never be
  withheld or adjusted on account of this Joining Bond.</p>
  <div class="sign">
    <div>Employee Signature<br/>${first} ${last}</div>
    <div>Witness Signature<br/>_________________</div>
    <div>For Annapoorna Mithai<br/>Authorised Signatory</div>
  </div>
  <div class="footer">Verification: /verify/letter/${bondId}</div>
  </body></html>`;
}

async function logEvent(bondId: string, employeeId: string, event: string, actor: string | null, extra: Record<string, any> = {}) {
  await admin().from("joining_bond_events").insert({
    bond_id: bondId,
    employee_id: employeeId,
    event_type: event,
    actor,
    old_status: extra.old_status ?? null,
    new_status: extra.new_status ?? null,
    reason: extra.reason ?? null,
    payload: extra.payload ?? {},
  });
}

const CreateBondSchema = z.object({
  employee_id: z.string().uuid(),
  monthly_salary_paise: z.number().int().positive(),
  policy_type: z.string().max(80).optional().nullable(),
  employee_type: z.string().max(40).optional().nullable(),
  start_date: z.string().optional(),
  end_date: z.string().optional().nullable(),
  multiplier_days: z.number().int().positive().max(60).optional(),
  multiplier_factor: z.number().int().positive().max(12).optional(),
  notes: z.string().max(1000).optional().nullable(),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const action: string = body.action ?? new URL(req.url).searchParams.get("action") ?? "";
    const ctx = await requireAuth(req);
    const isHR = ctx.roles.some((r) => HR_ROLES.includes(r));
    const canRead = ctx.roles.some((r) => READ_ROLES.includes(r));
    const db = admin();
    const meEmp = await currentEmployeeId(ctx.user.id);

    if (action === "bond_get") {
      // Employees can fetch their own bond. Readers (MD/MANAGER/HR) can fetch
      // any employee's bond by passing employee_id (used on the profile page).
      const requested: string | undefined = body.employee_id ?? undefined;
      let target: string | null = meEmp;
      if (requested && requested !== meEmp) {
        if (!canRead) return json({ error: "Forbidden" }, 403);
        target = requested;
      }
      if (!target) return json({ error: "Forbidden" }, 403);
      const { data: bond } = await db
        .from("joining_bonds")
        .select("*")
        .eq("employee_id", target)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      let events: any[] = [];
      let letters: any[] = [];
      if (bond) {
        const [{ data: e }, { data: l }] = await Promise.all([
          db.from("joining_bond_events").select("*").eq("bond_id", bond.id).order("created_at", { ascending: false }),
          db.from("hr_letters").select("*").eq("linked_bond_id", bond.id).order("created_at", { ascending: false }),
        ]);
        events = e ?? [];
        letters = l ?? [];
      }
      return json({ data: { bond, events, letters } });
    }

    if (action === "bond_list") {
      if (!canRead) return json({ error: "Forbidden" }, 403);
      const filters = body.filters ?? {};
      let q = db.from("joining_bonds").select("*, employees!inner(id,first_name,last_name,employee_code,employment_type,date_of_joining,business_function_id,location_id)");
      if (filters.status) q = q.eq("status", filters.status);
      if (filters.agreement_status) q = q.eq("agreement_status", filters.agreement_status);
      if (filters.policy_type) q = q.eq("policy_type", filters.policy_type);
      if (filters.employee_type) q = q.eq("employee_type", filters.employee_type);
      if (filters.min_amount) q = q.gte("bond_amount_paise", filters.min_amount);
      if (filters.max_amount) q = q.lte("bond_amount_paise", filters.max_amount);
      const { data, error } = await q.order("created_at", { ascending: false }).limit(500);
      if (error) return json({ error: error.message }, 400);
      return json({ data });
    }

    if (action === "bond_create") {
      if (!isHR) return json({ error: "Forbidden" }, 403);
      const parsed = CreateBondSchema.safeParse(body.payload ?? body);
      if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
      const p = parsed.data;
      const days = p.multiplier_days ?? 4;
      const factor = p.multiplier_factor ?? 2;
      const daily = Math.floor(p.monthly_salary_paise / 30);
      const amount = daily * days * factor;
      const { data: existing } = await db.from("joining_bonds").select("id").eq("employee_id", p.employee_id).eq("status", "ACTIVE").maybeSingle();
      if (existing) return json({ error: "Employee already has an active Joining Bond" }, 400);
      const number = await nextAgreementNumber();
      const { data: bond, error } = await db.from("joining_bonds").insert({
        employee_id: p.employee_id,
        agreement_number: number,
        monthly_salary_paise: p.monthly_salary_paise,
        daily_rate_paise: daily,
        multiplier_days: days,
        multiplier_factor: factor,
        bond_amount_paise: amount,
        policy_type: p.policy_type ?? null,
        employee_type: p.employee_type ?? null,
        start_date: p.start_date ?? new Date().toISOString().slice(0, 10),
        end_date: p.end_date ?? null,
        refund_conditions: DEFAULT_REFUND,
        release_conditions: DEFAULT_RELEASE,
        forfeiture_conditions: DEFAULT_FORFEIT,
        notes: p.notes ?? null,
        created_by: ctx.user.id,
      }).select("*").single();
      if (error) return json({ error: error.message }, 400);
      await logEvent(bond.id, bond.employee_id, "CREATED", ctx.user.id, { new_status: "ACTIVE", payload: { amount, daily, days, factor } });
      return json({ data: bond });
    }

    if (action === "bond_amend") {
      if (!isHR) return json({ error: "Forbidden" }, 403);
      const { bond_id, monthly_salary_paise, reason } = body;
      if (!bond_id || !monthly_salary_paise || !reason) return json({ error: "bond_id, monthly_salary_paise, reason required" }, 400);
      const { data: b } = await db.from("joining_bonds").select("*").eq("id", bond_id).single();
      if (!b) return json({ error: "Not found" }, 404);
      const daily = Math.floor(monthly_salary_paise / 30);
      const amount = daily * b.multiplier_days * b.multiplier_factor;
      const { data: bond, error } = await db.from("joining_bonds").update({
        monthly_salary_paise, daily_rate_paise: daily, bond_amount_paise: amount,
      }).eq("id", bond_id).select("*").single();
      if (error) return json({ error: error.message }, 400);
      await logEvent(bond.id, bond.employee_id, "AMENDED", ctx.user.id, { reason, payload: { from: b.bond_amount_paise, to: amount } });
      return json({ data: bond });
    }

    if (action === "agreement_generate") {
      if (!isHR) return json({ error: "Forbidden" }, 403);
      const { bond_id } = body;
      const { data: bond } = await db.from("joining_bonds").select("*").eq("id", bond_id).single();
      if (!bond) return json({ error: "Not found" }, 404);
      const { data: emp } = await db.from("employees").select("id,first_name,last_name,employee_code").eq("id", bond.employee_id).single();
      const html = buildAgreementHtml(bond, emp);
      const letterNumber = await nextLetterNumber("JBA");
      const path = `${bond.employee_id}/${letterNumber}.html`;
      const { error: upErr } = await db.storage.from(BUCKET).upload(path, new Blob([html], { type: "text/html" }), { upsert: true, contentType: "text/html" });
      if (upErr) return json({ error: upErr.message }, 400);
      const qrToken = crypto.randomUUID();
      const { data: letter } = await db.from("hr_letters").insert({
        employee_id: bond.employee_id,
        letter_type: "JOINING_BOND_AGREEMENT",
        letter_number: letterNumber,
        title: `Joining Bond Agreement — ${bond.agreement_number}`,
        body_html: html,
        pdf_path: path,
        status: "GENERATED",
        qr_token: qrToken,
        linked_bond_id: bond.id,
        generated_by: ctx.user.id,
        metadata: { bond_amount_paise: bond.bond_amount_paise },
      }).select("*").single();
      await db.from("joining_bonds").update({ agreement_status: "GENERATED" }).eq("id", bond.id);
      await logEvent(bond.id, bond.employee_id, "AGREEMENT_GENERATED", ctx.user.id, { new_status: "GENERATED", payload: { letter_id: letter?.id } });
      return json({ data: { letter, html } });
    }

    if (action === "agreement_mark_printed") {
      if (!isHR) return json({ error: "Forbidden" }, 403);
      const { bond_id } = body;
      await db.from("joining_bonds").update({ agreement_status: "PRINTED" }).eq("id", bond_id);
      const { data: bond } = await db.from("joining_bonds").select("employee_id").eq("id", bond_id).single();
      if (bond) await logEvent(bond_id, bond.employee_id, "PRINTED", ctx.user.id, { new_status: "PRINTED" });
      return json({ ok: true });
    }

    if (action === "agreement_upload_signed") {
      if (!isHR) return json({ error: "Forbidden" }, 403);
      const { bond_id, file_b64, mime_type, original_name, witness_name, signed_date } = body;
      if (!bond_id || !file_b64) return json({ error: "bond_id and file_b64 required" }, 400);
      const { data: bond } = await db.from("joining_bonds").select("*").eq("id", bond_id).single();
      if (!bond) return json({ error: "Not found" }, 404);
      const ext = (original_name ?? "signed.pdf").split(".").pop() ?? "pdf";
      const path = `${bond.employee_id}/signed-${bond.agreement_number}.${ext}`;
      const bytes = Uint8Array.from(atob(file_b64), (c) => c.charCodeAt(0));
      const { error: upErr } = await db.storage.from(BUCKET).upload(path, bytes, { upsert: true, contentType: mime_type ?? "application/pdf" });
      if (upErr) return json({ error: upErr.message }, 400);
      await db.from("joining_bonds").update({
        signed_doc_path: path,
        signed_date: signed_date ?? new Date().toISOString().slice(0, 10),
        witness_name: witness_name ?? null,
        agreement_status: "UPLOADED",
      }).eq("id", bond_id);
      await db.from("hr_letters").update({ signed_path: path, signed_at: new Date().toISOString(), status: "UPLOADED" })
        .eq("linked_bond_id", bond_id);
      await logEvent(bond_id, bond.employee_id, "UPLOADED", ctx.user.id, { new_status: "UPLOADED", payload: { path, witness_name } });
      return json({ ok: true });
    }

    if (action === "agreement_verify") {
      if (!isHR) return json({ error: "Forbidden" }, 403);
      const { bond_id } = body;
      const { data: bond } = await db.from("joining_bonds").select("employee_id").eq("id", bond_id).single();
      if (!bond) return json({ error: "Not found" }, 404);
      await db.from("joining_bonds").update({ agreement_status: "VERIFIED" }).eq("id", bond_id);
      await db.from("hr_letters").update({ status: "VERIFIED", verified_at: new Date().toISOString(), verified_by: ctx.user.id })
        .eq("linked_bond_id", bond_id);
      await logEvent(bond_id, bond.employee_id, "VERIFIED", ctx.user.id, { new_status: "VERIFIED" });
      return json({ ok: true });
    }

    if (action === "signed_url") {
      const { path } = body;
      if (!path || typeof path !== "string") return json({ error: "path required" }, 400);
      // Ownership check: the storage layout is `${employee_id}/...`. Resolve the
      // owning employee for that path and confirm the caller is either that
      // employee or has HR/MD/MANAGER read privileges. Never issue a signed URL
      // for arbitrary paths.
      const ownerFromPath = path.split("/")[0];
      let owningEmployeeId: string | null = null;
      if (ownerFromPath && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ownerFromPath)) {
        owningEmployeeId = ownerFromPath;
      }
      // Cross-check against hr_letters for pdf_path or signed_path.
      const { data: letterRow } = await db.from("hr_letters")
        .select("employee_id")
        .or(`pdf_path.eq.${path},signed_path.eq.${path}`)
        .maybeSingle();
      if (letterRow?.employee_id) owningEmployeeId = letterRow.employee_id;
      if (!owningEmployeeId) return json({ error: "Forbidden" }, 403);
      if (owningEmployeeId !== meEmp && !canRead) return json({ error: "Forbidden" }, 403);
      const { data, error } = await db.storage.from(BUCKET).createSignedUrl(path, 300);
      if (error) return json({ error: error.message }, 400);
      return json({ data });
    }

    if (action === "bond_release") {
      if (!isHR) return json({ error: "Forbidden" }, 403);
      const { bond_id, reason } = body;
      const { data: b } = await db.from("joining_bonds").select("*").eq("id", bond_id).single();
      if (!b) return json({ error: "Not found" }, 404);
      const { data: bond, error } = await db.from("joining_bonds").update({
        status: "RELEASED", released_at: new Date().toISOString(), released_by: ctx.user.id,
        release_reason: reason ?? null, refund_amount_paise: b.bond_amount_paise,
      }).eq("id", bond_id).select("*").single();
      if (error) return json({ error: error.message }, 400);
      await logEvent(bond.id, bond.employee_id, "RELEASED", ctx.user.id, { old_status: "ACTIVE", new_status: "RELEASED", reason });
      return json({ data: bond });
    }

    if (action === "bond_forfeit") {
      if (!isHR) return json({ error: "Forbidden" }, 403);
      const { bond_id, reason } = body;
      if (!reason) return json({ error: "reason required" }, 400);
      const { data: bond, error } = await db.from("joining_bonds").update({
        status: "FORFEITED", forfeited_at: new Date().toISOString(), forfeited_by: ctx.user.id,
        forfeit_reason: reason, refund_amount_paise: 0,
      }).eq("id", bond_id).select("*").single();
      if (error) return json({ error: error.message }, 400);
      await logEvent(bond.id, bond.employee_id, "FORFEITED", ctx.user.id, { old_status: "ACTIVE", new_status: "FORFEITED", reason });
      return json({ data: bond });
    }

    if (action === "bond_refund_paid") {
      if (!isHR) return json({ error: "Forbidden" }, 403);
      const { bond_id, amount_paise } = body;
      const { data: b } = await db.from("joining_bonds").select("*").eq("id", bond_id).single();
      if (!b) return json({ error: "Not found" }, 404);
      const amount = amount_paise ?? b.refund_amount_paise;
      await db.from("joining_bonds").update({
        refund_paid_at: new Date().toISOString(), refund_paid_by: ctx.user.id, refund_amount_paise: amount,
      }).eq("id", bond_id);
      await logEvent(bond_id, b.employee_id, "REFUNDED", ctx.user.id, { payload: { amount } });
      return json({ ok: true });
    }

    if (action === "dashboard_stats") {
      if (!canRead) return json({ error: "Forbidden" }, 403);
      const { data: bonds } = await db.from("joining_bonds").select("status,bond_amount_paise,agreement_status,employee_type,policy_type,created_at,refund_amount_paise,refund_paid_at,employees!inner(business_function_id,location_id)");
      const list = bonds ?? [];
      const sum = (pred: (b: any) => boolean, key = "bond_amount_paise") => list.filter(pred).reduce((s, b: any) => s + (b[key] ?? 0), 0);
      const stats = {
        counts: {
          total: list.length,
          active: list.filter((b: any) => b.status === "ACTIVE").length,
          released: list.filter((b: any) => b.status === "RELEASED").length,
          forfeited: list.filter((b: any) => b.status === "FORFEITED").length,
          pending_agreements: list.filter((b: any) => b.agreement_status !== "VERIFIED").length,
          unsigned: list.filter((b: any) => ["PENDING", "GENERATED", "PRINTED"].includes(b.agreement_status)).length,
        },
        totals: {
          active_liability: sum((b: any) => b.status === "ACTIVE"),
          released_amount: sum((b: any) => b.status === "RELEASED"),
          forfeited_amount: sum((b: any) => b.status === "FORFEITED"),
          refund_pending: sum((b: any) => b.status === "RELEASED" && !b.refund_paid_at, "refund_amount_paise"),
        },
        by_employee_type: Object.entries(list.reduce((acc: any, b: any) => {
          const k = b.employee_type ?? "Unknown"; acc[k] = (acc[k] ?? 0) + b.bond_amount_paise; return acc;
        }, {})).map(([k, v]) => ({ key: k, value: v })),
        by_policy: Object.entries(list.reduce((acc: any, b: any) => {
          const k = b.policy_type ?? "Standard"; acc[k] = (acc[k] ?? 0) + b.bond_amount_paise; return acc;
        }, {})).map(([k, v]) => ({ key: k, value: v })),
        monthly: (() => {
          const buckets: Record<string, { created: number; released: number; forfeited: number }> = {};
          for (const b of list as any[]) {
            const m = String(b.created_at).slice(0, 7);
            buckets[m] = buckets[m] ?? { created: 0, released: 0, forfeited: 0 };
            buckets[m].created += 1;
            if (b.status === "RELEASED") buckets[m].released += 1;
            if (b.status === "FORFEITED") buckets[m].forfeited += 1;
          }
          return Object.entries(buckets).sort(([a], [b]) => a.localeCompare(b)).map(([month, v]) => ({ month, ...v }));
        })(),
      };
      return json({ data: stats });
    }

    if (action === "events_list") {
      const { bond_id, employee_id } = body;
      // Resolve the target employee for scope enforcement.
      let targetEmp: string | null = employee_id ?? null;
      if (!targetEmp && bond_id) {
        const { data: b } = await db.from("joining_bonds").select("employee_id").eq("id", bond_id).maybeSingle();
        targetEmp = b?.employee_id ?? null;
      }
      if (!targetEmp) return json({ error: "bond_id or employee_id required" }, 400);
      if (targetEmp !== meEmp && !canRead) return json({ error: "Forbidden" }, 403);
      let q = db.from("joining_bond_events").select("*").order("created_at", { ascending: false }).limit(200);
      if (bond_id) q = q.eq("bond_id", bond_id);
      else q = q.eq("employee_id", targetEmp);
      const { data, error } = await q;
      if (error) return json({ error: error.message }, 400);
      return json({ data });
    }

    if (action === "report_export") {
      if (!canRead) return json({ error: "Forbidden" }, 403);
      const { data } = await db.from("joining_bonds").select("agreement_number,status,agreement_status,bond_amount_paise,monthly_salary_paise,start_date,end_date,policy_type,employee_type,created_at,employees!inner(employee_code,first_name,last_name)");
      const header = ["Agreement No","Employee Code","Name","Status","Agreement Status","Bond Amount","Monthly Salary","Start Date","End Date","Policy","Type","Created"];
      const rows = (data ?? []).map((b: any) => [
        b.agreement_number, b.employees.employee_code, `${b.employees.first_name} ${b.employees.last_name}`,
        b.status, b.agreement_status, (b.bond_amount_paise/100).toFixed(2), (b.monthly_salary_paise/100).toFixed(2),
        b.start_date, b.end_date ?? "", b.policy_type ?? "", b.employee_type ?? "", b.created_at,
      ]);
      const csv = [header, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
      return json({ data: { csv, filename: `joining-bond-register-${new Date().toISOString().slice(0,10)}.csv` } });
    }

    if (action === "letters_list") {
      if (!canRead) return json({ error: "Forbidden" }, 403);
      const { data, error } = await db.from("hr_letters").select("*, employees!inner(employee_code,first_name,last_name)").order("created_at", { ascending: false }).limit(500);
      if (error) return json({ error: error.message }, 400);
      return json({ data });
    }

    return json({ error: `Unknown action: ${action}` }, 400);
  } catch (e: any) {
    if (e instanceof Response) return e;
    console.error("joining-bond-admin error", e);
    return json({ error: String(e?.message ?? e) }, 500);
  }
});
