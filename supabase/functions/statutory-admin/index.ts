// Statutory Compliance (ESI + PF) admin endpoint.
// Actions: get_config, list_versions, create_version, activate_version,
//          get_employee_statutory, update_employee_statutory, compute_preview,
//          hr_stats, payroll_stats, executive_stats, employee_dashboard,
//          history, report

import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Scheme = "ESI" | "PF";

type EPS = Record<string, unknown> & {
  employee_id: string;
  esi_enabled: boolean;
  pf_enabled: boolean;
  esi_employee_pct: number | null;
  esi_employer_pct: number | null;
  pf_employee_pct: number | null;
  pf_employer_pct: number | null;
  vpf_enabled: boolean;
  vpf_pct: number | null;
  pension_applicable: boolean;
  esi_eligibility_override: boolean | null;
};

async function loadActiveConfig(admin: ReturnType<typeof createClient>) {
  const { data, error } = await admin
    .from("statutory_config_versions")
    .select("*")
    .eq("is_active", true);
  if (error) throw error;
  const esi = data?.find((r) => r.scheme === "ESI") ?? null;
  const pf = data?.find((r) => r.scheme === "PF") ?? null;
  return { esi, pf };
}

function computeDeductions(params: {
  grossPaise: number;
  basicPaise: number;
  eps: EPS | null;
  esiCfg: any;
  pfCfg: any;
}) {
  const { grossPaise, basicPaise, eps, esiCfg, pfCfg } = params;
  const out = {
    esi_wage_base_paise: 0,
    esi_employee_paise: 0,
    esi_employer_paise: 0,
    esi_applied: false,
    esi_eligible: false,
    esi_reason: "" as string,
    pf_wage_base_paise: 0,
    pf_employee_paise: 0,
    pf_employer_paise: 0,
    vpf_paise: 0,
    pension_paise: 0,
    pf_applied: false,
    pf_reason: "" as string,
  };

  // ESI
  if (esiCfg) {
    const cfg = esiCfg.config_json ?? {};
    const empPct = eps?.esi_employee_pct ?? cfg.employee_pct ?? 0.75;
    const erPct = eps?.esi_employer_pct ?? cfg.employer_pct ?? 3.25;
    const threshold = Number(cfg.salary_threshold_paise ?? 2100000);
    const basis = String(cfg.calc_basis ?? "GROSS");
    const wageBase = basis === "BASIC" ? basicPaise : grossPaise;
    const eligibleByThreshold = grossPaise <= threshold;
    const override = eps?.esi_eligibility_override;
    const eligible = override === null || override === undefined ? eligibleByThreshold : override === true;
    out.esi_eligible = eligible;
    out.esi_wage_base_paise = wageBase;
    if (eps?.esi_enabled && eligible) {
      out.esi_employee_paise = Math.round((wageBase * empPct) / 100);
      out.esi_employer_paise = Math.round((wageBase * erPct) / 100);
      out.esi_applied = true;
    } else {
      out.esi_reason = !eps?.esi_enabled ? "toggle_off" : "above_threshold";
    }
  }

  // PF
  if (pfCfg) {
    const cfg = pfCfg.config_json ?? {};
    const empPct = eps?.pf_employee_pct ?? cfg.employee_pct ?? 12;
    const erPct = eps?.pf_employer_pct ?? cfg.employer_pct ?? 12;
    const ceiling = Number(cfg.wage_ceiling_paise ?? 1500000);
    const basis = String(cfg.calc_basis ?? "BASIC");
    const pensionPct = Number(cfg.pension_pct ?? 8.33);
    let wageBase = basis === "GROSS" ? grossPaise : basicPaise;
    if (ceiling > 0 && wageBase > ceiling) wageBase = ceiling;
    out.pf_wage_base_paise = wageBase;
    if (eps?.pf_enabled) {
      out.pf_employee_paise = Math.round((wageBase * empPct) / 100);
      out.pf_employer_paise = Math.round((wageBase * erPct) / 100);
      if (eps?.pension_applicable) {
        out.pension_paise = Math.round((wageBase * pensionPct) / 100);
      }
      if (eps?.vpf_enabled && eps?.vpf_pct) {
        out.vpf_paise = Math.round((wageBase * Number(eps.vpf_pct)) / 100);
      }
      out.pf_applied = true;
    } else {
      out.pf_reason = "toggle_off";
    }
  }
  return out;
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
  const actorId = claims?.claims?.sub;
  if (claimsErr || !actorId) return json({ error: "Please sign in again" }, 401);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: actorRoles } = await admin.from("user_roles").select("role").eq("user_id", actorId);
  const roles = new Set((actorRoles ?? []).map((r) => r.role as string));
  const isAdmin = roles.has("MD") || roles.has("MANAGER");
  const isExec = isAdmin || roles.has("HR");

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const action = String(body?.action ?? "");

  try {
    switch (action) {
      // ─────────────── CONFIG VERSIONS ───────────────
      case "get_config": {
        const { esi, pf } = await loadActiveConfig(admin);
        return json({ esi, pf });
      }
      case "list_versions": {
        const scheme = body.scheme as Scheme | undefined;
        let q = admin.from("statutory_config_versions").select("*").order("scheme").order("version", { ascending: false });
        if (scheme) q = q.eq("scheme", scheme);
        const { data, error } = await q;
        if (error) throw error;
        return json({ versions: data ?? [] });
      }
      case "create_version": {
        if (!isAdmin) return json({ error: "Only admins can modify statutory config" }, 403);
        const scheme = body.scheme as Scheme;
        if (scheme !== "ESI" && scheme !== "PF") return json({ error: "scheme required" }, 400);
        const cfg = body.config_json ?? {};
        const effective_from = body.effective_from;
        if (!effective_from) return json({ error: "effective_from required" }, 400);
        const { data: maxRow } = await admin
          .from("statutory_config_versions")
          .select("version")
          .eq("scheme", scheme)
          .order("version", { ascending: false })
          .limit(1)
          .maybeSingle();
        const nextVersion = (maxRow?.version ?? 0) + 1;
        const { data, error } = await admin
          .from("statutory_config_versions")
          .insert({
            scheme,
            version: nextVersion,
            effective_from,
            effective_to: body.effective_to ?? null,
            config_json: cfg,
            notes: body.notes ?? null,
            created_by: actorId,
            is_active: false,
          })
          .select()
          .single();
        if (error) throw error;
        return json({ version: data });
      }
      case "activate_version": {
        if (!isAdmin) return json({ error: "Only admins can activate versions" }, 403);
        const id = body.id;
        if (!UUID_RE.test(id ?? "")) return json({ error: "id required" }, 400);
        const { data: target, error: tErr } = await admin
          .from("statutory_config_versions")
          .select("*")
          .eq("id", id)
          .single();
        if (tErr) throw tErr;
        await admin
          .from("statutory_config_versions")
          .update({ is_active: false, effective_to: new Date().toISOString().slice(0, 10) })
          .eq("scheme", target.scheme)
          .eq("is_active", true);
        const { data, error } = await admin
          .from("statutory_config_versions")
          .update({ is_active: true, effective_to: null })
          .eq("id", id)
          .select()
          .single();
        if (error) throw error;
        return json({ version: data });
      }

      // ─────────────── EMPLOYEE STATUTORY ───────────────
      case "get_employee_statutory": {
        const employeeId = body.employee_id;
        if (!UUID_RE.test(employeeId ?? "")) return json({ error: "employee_id required" }, 400);

        // Self-access allowed; otherwise admin/manager/exec.
        const { data: selfEmp } = await admin
          .from("employees")
          .select("id")
          .eq("user_id", actorId)
          .maybeSingle();
        const isSelf = selfEmp?.id === employeeId;
        if (!isSelf && !isExec) {
          const { data: canMgr } = await admin.rpc("manages_employee_recursive", {
            _manager_user: actorId,
            _employee_id: employeeId,
          });
          if (!canMgr) return json({ error: "Access denied" }, 403);
        }

        const { data: emp } = await admin
          .from("employees")
          .select(
            "id, employee_code, first_name, last_name, email, designation, date_of_joining, status, ctc_paise, policy_type, business_function_id, location_id, employment_type"
          )
          .eq("id", employeeId)
          .maybeSingle();

        let { data: eps } = await admin
          .from("employee_payroll_settings")
          .select("*")
          .eq("employee_id", employeeId)
          .maybeSingle();

        if (!eps) {
          // Auto-create default row so UI has a scaffold.
          const ins = await admin
            .from("employee_payroll_settings")
            .insert({ employee_id: employeeId })
            .select()
            .single();
          eps = ins.data;
        }

        const { esi, pf } = await loadActiveConfig(admin);
        const grossPaise = Number(emp?.ctc_paise ?? 0);
        const basicPaise = Math.round(grossPaise * 0.5);
        const preview = computeDeductions({
          grossPaise,
          basicPaise,
          eps: eps as EPS,
          esiCfg: esi,
          pfCfg: pf,
        });
        return json({ employee: emp, settings: eps, active_config: { esi, pf }, preview });
      }

      case "update_employee_statutory": {
        if (!isAdmin) return json({ error: "Only HR can modify statutory settings" }, 403);
        const employeeId = body.employee_id;
        if (!UUID_RE.test(employeeId ?? "")) return json({ error: "employee_id required" }, 400);
        const patch = body.patch ?? {};
        const reason = body.reason ?? null;
        // Whitelist writable fields
        const allowed = new Set([
          "esi_enabled", "esi_number", "esi_registration_date", "esi_eligibility_override",
          "esi_employee_pct", "esi_employer_pct", "esi_auto_calc", "esi_effective_from",
          "esi_effective_to", "esi_remarks",
          "pf_enabled", "pf_number", "uan_number", "pf_joining_date", "pf_employee_pct",
          "pf_employer_pct", "vpf_enabled", "vpf_pct", "pension_applicable", "pf_auto_calc",
          "pf_effective_from", "pf_remarks",
        ]);
        const clean: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(patch)) if (allowed.has(k)) clean[k] = v;

        // Ensure row exists first
        const { data: existing } = await admin
          .from("employee_payroll_settings")
          .select("id")
          .eq("employee_id", employeeId)
          .maybeSingle();
        if (!existing) {
          await admin.from("employee_payroll_settings").insert({ employee_id: employeeId, ...clean });
        } else {
          await admin.from("employee_payroll_settings").update(clean).eq("employee_id", employeeId);
        }

        // Append a summary history row with reason for audit
        if (reason) {
          await admin.from("statutory_compliance_history").insert({
            employee_id: employeeId,
            scheme: "BOTH",
            field: "_summary",
            new_value: clean,
            reason,
            changed_by: actorId,
            ip_address: req.headers.get("x-forwarded-for") ?? null,
            user_agent: req.headers.get("user-agent") ?? null,
          });
        }
        await admin.from("audit_logs").insert({
          actor_id: actorId,
          action: "statutory.update",
          entity_type: "employee_payroll_settings",
          entity_id: employeeId,
          metadata: { patch: clean, reason },
        });
        return json({ ok: true });
      }

      case "compute_preview": {
        const grossPaise = Number(body.gross_paise ?? 0);
        const basicPaise = Number(body.basic_paise ?? Math.round(grossPaise * 0.5));
        const employeeId = body.employee_id;
        let eps: EPS | null = null;
        if (employeeId && UUID_RE.test(employeeId)) {
          const { data } = await admin.from("employee_payroll_settings").select("*").eq("employee_id", employeeId).maybeSingle();
          eps = data as EPS | null;
        }
        // Fallback: allow computing with an inline eps
        if (!eps && body.eps) eps = body.eps as EPS;
        const { esi, pf } = await loadActiveConfig(admin);
        const preview = computeDeductions({ grossPaise, basicPaise, eps, esiCfg: esi, pfCfg: pf });
        return json({ preview });
      }

      // ─────────────── DASHBOARDS ───────────────
      case "employee_dashboard": {
        const { data: selfEmp } = await admin
          .from("employees")
          .select("id, employee_code, first_name, last_name")
          .eq("user_id", actorId)
          .maybeSingle();
        if (!selfEmp) return json({ error: "No employee profile" }, 404);
        const employeeId = selfEmp.id;
        const { data: settings } = await admin
          .from("employee_payroll_settings")
          .select("*")
          .eq("employee_id", employeeId)
          .maybeSingle();
        const { data: ledger } = await admin
          .from("statutory_ledger")
          .select("*")
          .eq("employee_id", employeeId)
          .order("period_year", { ascending: false })
          .order("period_month", { ascending: false })
          .limit(24);
        return json({ employee: selfEmp, settings, ledger: ledger ?? [] });
      }

      case "hr_stats": {
        if (!isExec) return json({ error: "Access denied" }, 403);
        const { data: eps } = await admin
          .from("employee_payroll_settings")
          .select("employee_id, pf_enabled, esi_enabled, employee_id");
        const { data: emps } = await admin
          .from("employees")
          .select("id, is_deleted, business_function_id, location_id")
          .eq("is_deleted", false);
        const empSet = new Set((emps ?? []).map((e) => e.id));
        const rows = (eps ?? []).filter((r) => empSet.has(r.employee_id));
        const totalEmp = emps?.length ?? 0;
        const withPF = rows.filter((r) => r.pf_enabled).length;
        const withESI = rows.filter((r) => r.esi_enabled).length;

        const { data: ledger } = await admin
          .from("statutory_ledger")
          .select("scheme, employee_paise, employer_paise, period_year, period_month");
        const totals = { pf_emp: 0, pf_er: 0, esi_emp: 0, esi_er: 0 };
        for (const l of ledger ?? []) {
          if (l.scheme === "PF") {
            totals.pf_emp += Number(l.employee_paise);
            totals.pf_er += Number(l.employer_paise);
          } else if (l.scheme === "ESI") {
            totals.esi_emp += Number(l.employee_paise);
            totals.esi_er += Number(l.employer_paise);
          }
        }
        // Monthly trend (last 12 months)
        const trendMap = new Map<string, { period: string; pf: number; esi: number }>();
        for (const l of ledger ?? []) {
          const k = `${l.period_year}-${String(l.period_month).padStart(2, "0")}`;
          const row = trendMap.get(k) ?? { period: k, pf: 0, esi: 0 };
          const total = Number(l.employee_paise) + Number(l.employer_paise);
          if (l.scheme === "PF") row.pf += total;
          else row.esi += total;
          trendMap.set(k, row);
        }
        const trend = Array.from(trendMap.values()).sort((a, b) => a.period.localeCompare(b.period)).slice(-12);

        return json({
          total_employees: totalEmp,
          with_pf: withPF,
          without_pf: totalEmp - withPF,
          with_esi: withESI,
          without_esi: totalEmp - withESI,
          totals_paise: totals,
          coverage_pct: totalEmp ? Math.round(((withPF + withESI) / (totalEmp * 2)) * 100) : 0,
          trend,
        });
      }

      case "payroll_stats": {
        if (!isExec) return json({ error: "Access denied" }, 403);
        const y = Number(body.year ?? new Date().getFullYear());
        const m = Number(body.month ?? new Date().getMonth() + 1);
        const { data: ledger } = await admin
          .from("statutory_ledger")
          .select("scheme, employee_paise, employer_paise")
          .eq("period_year", y)
          .eq("period_month", m);
        let pf_emp = 0, pf_er = 0, esi_emp = 0, esi_er = 0;
        for (const l of ledger ?? []) {
          if (l.scheme === "PF") { pf_emp += Number(l.employee_paise); pf_er += Number(l.employer_paise); }
          else { esi_emp += Number(l.employee_paise); esi_er += Number(l.employer_paise); }
        }
        return json({
          period: { year: y, month: m },
          pf_liability_paise: pf_emp + pf_er,
          esi_liability_paise: esi_emp + esi_er,
          employer_paise: pf_er + esi_er,
          employee_paise: pf_emp + esi_emp,
          net_impact_paise: pf_emp + esi_emp,
        });
      }

      case "executive_stats": {
        if (!isExec) return json({ error: "Access denied" }, 403);
        const now = new Date();
        const y = now.getFullYear();
        const { data: ledger } = await admin
          .from("statutory_ledger")
          .select("scheme, employee_paise, employer_paise, period_year, period_month")
          .eq("period_year", y);
        let monthlyMax = 0;
        const byMonth = new Map<number, number>();
        for (const l of ledger ?? []) {
          const tot = Number(l.employee_paise) + Number(l.employer_paise);
          byMonth.set(l.period_month, (byMonth.get(l.period_month) ?? 0) + tot);
        }
        for (const v of byMonth.values()) if (v > monthlyMax) monthlyMax = v;
        let annual = 0;
        for (const v of byMonth.values()) annual += v;

        const { count: covered } = await admin
          .from("employee_payroll_settings")
          .select("*", { count: "exact", head: true })
          .or("pf_enabled.eq.true,esi_enabled.eq.true");
        const { count: total } = await admin
          .from("employees")
          .select("*", { count: "exact", head: true })
          .eq("is_deleted", false);

        return json({
          annual_liability_paise: annual,
          monthly_liability_paise: monthlyMax,
          employees_covered: covered ?? 0,
          coverage_pct: total ? Math.round(((covered ?? 0) / total) * 100) : 0,
          compliance_score: total ? Math.min(100, Math.round(((covered ?? 0) / total) * 100)) : 0,
          trend: Array.from(byMonth.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([m, v]) => ({ month: m, paise: v })),
        });
      }

      case "history": {
        const employeeId = body.employee_id;
        // Non-exec callers may only read their OWN history and must pass an
        // explicit employee_id. Org-wide history is HR/MD only.
        if (!isExec) {
          const { data: selfEmpRow } = await admin
            .from("employees")
            .select("id")
            .or(`user_id.eq.${actorId},code_login_user_id.eq.${actorId}`)
            .maybeSingle();
          const selfId = selfEmpRow?.id ?? null;
          if (!employeeId || !UUID_RE.test(String(employeeId)) || employeeId !== selfId) {
            return json({ error: "Access denied" }, 403);
          }
        }
        let q = admin
          .from("statutory_compliance_history")
          .select("*")
          .order("changed_at", { ascending: false })
          .limit(Number(body.limit ?? 200));
        if (employeeId && UUID_RE.test(String(employeeId))) q = q.eq("employee_id", employeeId);
        const { data, error } = await q;
        if (error) throw error;
        return json({ history: data ?? [] });
      }

      case "report": {
        if (!isExec) return json({ error: "Access denied" }, 403);
        const kind = String(body.kind ?? "");
        const y = body.year ? Number(body.year) : null;
        const m = body.month ? Number(body.month) : null;
        let q = admin.from("statutory_ledger").select("*");
        if (y) q = q.eq("period_year", y);
        if (m) q = q.eq("period_month", m);
        if (kind === "PF_REGISTER") q = q.eq("scheme", "PF");
        if (kind === "ESI_REGISTER") q = q.eq("scheme", "ESI");
        const { data: rows, error } = await q.order("period_year", { ascending: false }).order("period_month", { ascending: false });
        if (error) throw error;

        // Enrich with employee info
        const ids = Array.from(new Set((rows ?? []).map((r) => r.employee_id)));
        const { data: emps } = ids.length
          ? await admin
              .from("employees")
              .select("id, employee_code, first_name, last_name, designation, business_function_id, location_id")
              .in("id", ids)
          : { data: [] as any[] };
        const empMap = new Map((emps ?? []).map((e) => [e.id, e]));
        const enriched = (rows ?? []).map((r) => ({
          ...r,
          employee: empMap.get(r.employee_id) ?? null,
        }));
        return json({ rows: enriched });
      }

      default:
        return json({ error: `Unknown action: ${action}` }, 400);
    }
  } catch (e) {
    console.error("statutory-admin error", e);
    return json({ error: (e as Error).message ?? "Server error" }, 500);
  }
});
