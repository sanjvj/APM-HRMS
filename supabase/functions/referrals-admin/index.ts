// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = () => createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const asUser = (jwt: string) =>
  createClient(SUPABASE_URL, SERVICE_KEY, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false },
  });

const HR_ROLES = ["MD", "MANAGER"];
const EXEC_ROLES = ["MD", "MANAGER", "HR"];
const MGR_ROLES = ["MANAGER", "LEADER"];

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
const hasAny = (roles: string[], allowed: string[]) => roles.some((r) => allowed.includes(r));

async function currentEmployee(userId: string) {
  const { data } = await admin()
    .from("employees")
    .select("id, employee_code, first_name, last_name, business_function:business_functions(name), designation, location_id, reporting_manager_id, user_id")
    .or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`)
    .maybeSingle();
  return data;
}

async function notify(user_id: string | null | undefined, title: string, body: string, category = "referral") {
  if (!user_id) return;
  await admin().from("notifications").insert({ user_id, title, body, category, is_read: false });
}

async function referrerUserId(referrer_employee_id: string) {
  const { data } = await admin().from("employees").select("user_id").eq("id", referrer_employee_id).maybeSingle();
  return data?.user_id ?? null;
}

async function loadConfig() {
  const { data } = await admin().from("referral_config").select("*").eq("id", 1).maybeSingle();
  return data ?? { reward_amount_paise: 100000, probation_days: 90, payout_mode: "SALARY", auto_eligible_on_confirm: true };
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  SUBMITTED: ["UNDER_REVIEW", "REJECTED", "WITHDRAWN"],
  UNDER_REVIEW: ["SCREENING", "REJECTED"],
  SCREENING: ["INTERVIEW_SCHEDULED", "REJECTED"],
  INTERVIEW_SCHEDULED: ["INTERVIEW_COMPLETED", "REJECTED"],
  INTERVIEW_COMPLETED: ["SELECTED", "REJECTED"],
  SELECTED: ["OFFER_RELEASED", "REJECTED"],
  OFFER_RELEASED: ["OFFER_ACCEPTED", "REJECTED"],
  OFFER_ACCEPTED: ["JOINED", "REJECTED"],
  JOINED: ["PROBATION", "REJECTED"],
  PROBATION: ["CONFIRMED", "REJECTED"],
  CONFIRMED: ["REWARD_ELIGIBLE"],
  REWARD_ELIGIBLE: ["REWARD_PAID"],
  REWARD_PAID: [],
  REJECTED: [],
  WITHDRAWN: [],
};

const SubmitSchema = z.object({
  candidate_name: z.string().min(2).max(120),
  candidate_email: z.string().email().max(255).optional().nullable(),
  candidate_phone: z.string().max(20).optional().nullable(),
  position: z.string().max(120).optional().nullable(),
  current_company: z.string().max(160).optional().nullable(),
  current_designation: z.string().max(120).optional().nullable(),
  experience_years: z.number().min(0).max(60).optional().nullable(),
  skills: z.array(z.string()).max(30).optional().nullable(),
  preferred_position: z.string().max(120).optional().nullable(),
  preferred_location_id: z.string().uuid().optional().nullable(),
  expected_salary_paise: z.number().int().min(0).optional().nullable(),
  notice_period_days: z.number().int().min(0).max(365).optional().nullable(),
  relationship: z.string().max(80).optional().nullable(),
  remarks: z.string().max(2000).optional().nullable(),
  resume_path: z.string().max(500).optional().nullable(),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const { user, roles } = await requireAuth(req);
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "");
    const db = admin();
    const isHR = hasAny(roles, HR_ROLES);
    const isExec = hasAny(roles, EXEC_ROLES);

    switch (action) {
      case "config_get": {
        const cfg = await loadConfig();
        return json({ data: cfg });
      }
      case "config_update": {
        if (!isHR) return json({ error: "Forbidden" }, 403);
        const patch = body.patch ?? {};
        const { data, error } = await db
          .from("referral_config")
          .update({ ...patch, updated_by: user.id })
          .eq("id", 1)
          .select("*")
          .single();
        if (error) return json({ error: error.message }, 400);
        return json({ data });
      }

      case "submit": {
        const emp = await currentEmployee(user.id);
        if (!emp) return json({ error: "Employee record not found" }, 400);
        const parsed = SubmitSchema.safeParse(body.payload ?? body);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const p = parsed.data;
        const { data, error } = await db
          .from("referrals")
          .insert({
            referrer_employee_id: emp.id,
            candidate_name: p.candidate_name,
            candidate_email: p.candidate_email,
            candidate_phone: p.candidate_phone,
            position: p.position ?? p.preferred_position,
            current_company: p.current_company,
            current_designation: p.current_designation,
            experience_years: p.experience_years,
            skills: p.skills ?? null,
            preferred_position: p.preferred_position,
            preferred_location_id: p.preferred_location_id,
            expected_salary_paise: p.expected_salary_paise,
            notice_period_days: p.notice_period_days,
            relationship: p.relationship,
            remarks: p.remarks,
            resume_path: p.resume_path,
            lifecycle_status: "SUBMITTED",
            status: "PENDING",
            created_by: user.id,
            updated_by: user.id,
          })
          .select("*")
          .single();
        if (error) return json({ error: error.message }, 400);
        await notify(user.id, "Referral submitted", `Referral ${data.referral_code} for ${p.candidate_name} received.`);
        return json({ data });
      }

      case "list": {
        const filters = body.filters ?? {};
        let q = db.from("referrals").select(
          "*, referrer:employees!referrals_referrer_employee_id_fkey(id, employee_code, first_name, last_name, business_function:business_functions(name), designation), joined_employee:employees!referrals_joined_employee_id_fkey(id, employee_code, first_name, last_name)"
        ).order("created_at", { ascending: false });

        if (!isExec) {
          const emp = await currentEmployee(user.id);
          if (!emp) return json({ data: [] });
          if (hasAny(roles, MGR_ROLES)) {
            const { data: subs } = await db.rpc("get_all_subordinates" as any, { _manager_employee_id: emp.id } as any);
            const ids = [emp.id, ...(subs ?? []).map((s: any) => s.employee_id)];
            q = q.in("referrer_employee_id", ids);
          } else {
            q = q.eq("referrer_employee_id", emp.id);
          }
        }
        if (filters.status) q = q.eq("lifecycle_status", filters.status);
        if (filters.from) q = q.gte("created_at", filters.from);
        if (filters.to) q = q.lte("created_at", filters.to);
        if (filters.employee_id) q = q.eq("referrer_employee_id", filters.employee_id);
        if (filters.search) q = q.ilike("candidate_name", `%${filters.search}%`);
        const { data, error } = await q.limit(500);
        if (error) return json({ error: error.message }, 400);
        return json({ data });
      }

      case "get": {
        const emp = await currentEmployee(user.id);
        const id = String(body.id ?? "");
        if (!id) return json({ error: "id required" }, 400);
        const { data: ref, error } = await db.from("referrals").select(
          "*, referrer:employees!referrals_referrer_employee_id_fkey(id, employee_code, first_name, last_name, business_function:business_functions(name), designation, user_id, location_id), joined_employee:employees!referrals_joined_employee_id_fkey(id, employee_code, first_name, last_name)"
        ).eq("id", id).maybeSingle();
        if (error || !ref) return json({ error: error?.message ?? "Not found" }, 404);
        if (!isHR && !isExec && ref.referrer_employee_id !== emp?.id) return json({ error: "Forbidden" }, 403);
        const { data: events } = await db.from("referral_events").select("*").eq("referral_id", id).order("created_at", { ascending: true });
        const { data: reward } = await db.from("referral_rewards").select("*").eq("referral_id", id).maybeSingle();
        let resume_url: string | null = null;
        if (ref.resume_path) {
          const { data: signed } = await db.storage.from("referral-resumes").createSignedUrl(ref.resume_path, 600);
          resume_url = signed?.signedUrl ?? null;
        }
        return json({ data: { referral: ref, events: events ?? [], reward, resume_url } });
      }

      case "update_status": {
        if (!isHR) return json({ error: "Forbidden" }, 403);
        const id = String(body.id ?? "");
        const to = String(body.to ?? "");
        const notes = body.notes ?? null;
        const { data: cur } = await db.from("referrals").select("*").eq("id", id).maybeSingle();
        if (!cur) return json({ error: "Not found" }, 404);
        const allowed = VALID_TRANSITIONS[cur.lifecycle_status] ?? [];
        if (!allowed.includes(to)) return json({ error: `Invalid transition ${cur.lifecycle_status} → ${to}` }, 400);
        const patch: any = { lifecycle_status: to, updated_by: user.id };
        if (to === "REJECTED") patch.rejection_reason = notes ?? cur.rejection_reason;
        const { data, error } = await db.from("referrals").update(patch).eq("id", id).select("*").single();
        if (error) return json({ error: error.message }, 400);
        if (notes) {
          await db.from("referral_events").insert({ referral_id: id, from_status: cur.lifecycle_status, to_status: to, actor: user.id, notes });
        }
        const rUid = await referrerUserId(cur.referrer_employee_id);
        await notify(rUid, `Referral ${cur.referral_code} — ${to.replaceAll("_", " ")}`, `Status updated for ${cur.candidate_name}`);
        return json({ data });
      }

      case "link_employee": {
        if (!isHR) return json({ error: "Forbidden" }, 403);
        const id = String(body.id ?? "");
        const employee_id = String(body.employee_id ?? "");
        const joined_on = body.joined_on ?? new Date().toISOString().slice(0, 10);
        const cfg = await loadConfig();
        const probEnd = new Date(joined_on);
        probEnd.setDate(probEnd.getDate() + Number(cfg.probation_days ?? 90));
        const { data, error } = await db.from("referrals").update({
          joined_employee_id: employee_id,
          joined_on,
          probation_end_date: probEnd.toISOString().slice(0, 10),
          lifecycle_status: "PROBATION",
          updated_by: user.id,
        }).eq("id", id).select("*").single();
        if (error) return json({ error: error.message }, 400);
        return json({ data });
      }

      case "mark_confirmed": {
        if (!isHR) return json({ error: "Forbidden" }, 403);
        const id = String(body.id ?? "");
        const cfg = await loadConfig();
        const { data: cur } = await db.from("referrals").select("*").eq("id", id).maybeSingle();
        if (!cur) return json({ error: "Not found" }, 404);
        const patch: any = {
          lifecycle_status: cfg.auto_eligible_on_confirm ? "REWARD_ELIGIBLE" : "CONFIRMED",
          confirmed_on: new Date().toISOString().slice(0, 10),
          reward_state: cfg.auto_eligible_on_confirm ? "ELIGIBLE" : cur.reward_state,
          reward_amount_paise: cfg.reward_amount_paise,
          updated_by: user.id,
        };
        const { data, error } = await db.from("referrals").update(patch).eq("id", id).select("*").single();
        if (error) return json({ error: error.message }, 400);
        if (cfg.auto_eligible_on_confirm) {
          await db.from("referral_rewards").upsert({
            referral_id: id,
            employee_id: cur.referrer_employee_id,
            amount_paise: cfg.reward_amount_paise,
            state: "ELIGIBLE",
          }, { onConflict: "referral_id" });
          // Bonus points on leaderboard
          await db.from("score_events").insert({
            employee_id: cur.referrer_employee_id,
            event_type: "REFERRAL_CONFIRMED",
            points: 100,
            reason: `Referral ${cur.referral_code} confirmed`,
            source: "referrals",
          }).then(() => {}, () => {});
        }
        const rUid = await referrerUserId(cur.referrer_employee_id);
        await notify(rUid, `Referral reward eligible`, `${cur.candidate_name} confirmed — ₹${(cfg.reward_amount_paise/100).toLocaleString("en-IN")} reward pending payout.`);
        return json({ data });
      }

      case "approve_reward": {
        if (!isHR) return json({ error: "Forbidden" }, 403);
        const id = String(body.id ?? "");
        const { data, error } = await db.from("referral_rewards")
          .update({ state: "APPROVED", approved_by: user.id, approved_at: new Date().toISOString() })
          .eq("referral_id", id).select("*").single();
        if (error) return json({ error: error.message }, 400);
        return json({ data });
      }

      case "mark_reward_paid": {
        if (!isHR) return json({ error: "Forbidden" }, 403);
        const id = String(body.id ?? "");
        const period = String(body.payroll_period ?? new Date().toISOString().slice(0, 7));
        const { data: reward, error: rErr } = await db.from("referral_rewards")
          .update({ state: "PAID", paid_by: user.id, paid_at: new Date().toISOString(), payroll_period: period })
          .eq("referral_id", id).select("*").single();
        if (rErr) return json({ error: rErr.message }, 400);
        const { data: ref } = await db.from("referrals").update({
          lifecycle_status: "REWARD_PAID",
          reward_state: "PAID",
          reward_paid_on: new Date().toISOString().slice(0, 10),
          reward_payroll_period: period,
          updated_by: user.id,
        }).eq("id", id).select("*").single();
        const cfg = await loadConfig();
        if (cfg.payout_mode === "SALARY" && ref) {
          const [yr, mo] = period.split("-").map(Number);
          await db.from("payroll_additional_wages").insert({
            employee_id: reward.employee_id,
            period_year: yr,
            period_month: mo,
            component: "REFERRAL_REWARD",
            amount_paise: reward.amount_paise,
            notes: `Referral reward for ${ref.candidate_name} (${ref.referral_code})`,
          }).then(() => {}, () => {});
        }
        const rUid = await referrerUserId(reward.employee_id);
        await notify(rUid, "Referral reward paid", `₹${(reward.amount_paise/100).toLocaleString("en-IN")} credited for ${ref?.candidate_name}.`);
        return json({ data: { reward, referral: ref } });
      }

      case "withdraw": {
        const id = String(body.id ?? "");
        const emp = await currentEmployee(user.id);
        const { data: cur } = await db.from("referrals").select("*").eq("id", id).maybeSingle();
        if (!cur) return json({ error: "Not found" }, 404);
        if (!isHR && cur.referrer_employee_id !== emp?.id) return json({ error: "Forbidden" }, 403);
        if (cur.lifecycle_status !== "SUBMITTED" && !isHR) return json({ error: "Only submitted referrals can be withdrawn" }, 400);
        const { data, error } = await db.from("referrals")
          .update({ lifecycle_status: "WITHDRAWN", status: "WITHDRAWN", updated_by: user.id })
          .eq("id", id).select("*").single();
        if (error) return json({ error: error.message }, 400);
        return json({ data });
      }

      case "leaderboard": {
        const period = String(body.period ?? "all");
        let since: string | null = null;
        const now = new Date();
        if (period === "month") since = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        else if (period === "quarter") since = new Date(now.getFullYear(), Math.floor(now.getMonth()/3)*3, 1).toISOString();
        else if (period === "year") since = new Date(now.getFullYear(), 0, 1).toISOString();
        let q = db.from("referrals").select("referrer_employee_id, lifecycle_status, created_at, referrer:employees!referrals_referrer_employee_id_fkey(id, employee_code, first_name, last_name, business_function:business_functions(name), location_id)").limit(5000);
        if (since) q = q.gte("created_at", since);
        const { data } = await q;
        const map = new Map<string, any>();
        for (const r of data ?? []) {
          const key = r.referrer_employee_id;
          const rec = map.get(key) ?? { employee_id: key, employee: r.referrer, submitted: 0, joined: 0, confirmed: 0, score: 0 };
          rec.submitted++;
          if (["JOINED","PROBATION","CONFIRMED","REWARD_ELIGIBLE","REWARD_PAID"].includes(r.lifecycle_status)) rec.joined++;
          if (["CONFIRMED","REWARD_ELIGIBLE","REWARD_PAID"].includes(r.lifecycle_status)) rec.confirmed++;
          if (["INTERVIEW_COMPLETED","SELECTED","OFFER_RELEASED","OFFER_ACCEPTED","JOINED","PROBATION","CONFIRMED","REWARD_ELIGIBLE","REWARD_PAID"].includes(r.lifecycle_status)) rec.interview_cleared = (rec.interview_cleared ?? 0) + 1;
          rec.score = rec.confirmed * 100 + rec.joined * 50 + (rec.interview_cleared ?? 0) * 20;
          map.set(key, rec);
        }
        const rows = Array.from(map.values()).sort((a, b) => b.score - a.score);
        return json({ data: rows });
      }

      case "stats": {
        const scope = String(body.scope ?? "me");
        if (scope !== "me" && !isHR && !isExec) return json({ error: "Forbidden" }, 403);
        let q = db.from("referrals").select("*").limit(5000);
        if (scope === "me") {
          const emp = await currentEmployee(user.id);
          if (!emp) return json({ data: null });
          q = q.eq("referrer_employee_id", emp.id);
        }
        const { data } = await q;
        const rows = data ?? [];
        const cnt = (fn: (r: any) => boolean) => rows.filter(fn).length;
        const totals = {
          total: rows.length,
          submitted: cnt((r) => r.lifecycle_status === "SUBMITTED"),
          in_pipeline: cnt((r) => ["UNDER_REVIEW","SCREENING","INTERVIEW_SCHEDULED","INTERVIEW_COMPLETED","SELECTED","OFFER_RELEASED","OFFER_ACCEPTED"].includes(r.lifecycle_status)),
          joined: cnt((r) => ["JOINED","PROBATION","CONFIRMED","REWARD_ELIGIBLE","REWARD_PAID"].includes(r.lifecycle_status)),
          probation: cnt((r) => r.lifecycle_status === "PROBATION"),
          confirmed: cnt((r) => ["CONFIRMED","REWARD_ELIGIBLE","REWARD_PAID"].includes(r.lifecycle_status)),
          reward_eligible: cnt((r) => r.reward_state === "ELIGIBLE"),
          reward_paid: cnt((r) => r.reward_state === "PAID"),
          rejected: cnt((r) => r.lifecycle_status === "REJECTED"),
        };
        const successRate = totals.total ? (totals.confirmed / totals.total) * 100 : 0;
        const conversionRate = totals.total ? (totals.joined / totals.total) * 100 : 0;
        const probationRate = totals.joined ? (totals.confirmed / totals.joined) * 100 : 0;
        // Time to hire
        const hires = rows.filter((r) => r.joined_on);
        const avgHiringDays = hires.length ? hires.reduce((s, r) => s + Math.max(0, Math.round((+new Date(r.joined_on) - +new Date(r.created_at)) / 86400000)), 0) / hires.length : 0;
        const confs = rows.filter((r) => r.joined_on && r.confirmed_on);
        const avgConfirmDays = confs.length ? confs.reduce((s, r) => s + Math.max(0, Math.round((+new Date(r.confirmed_on) - +new Date(r.joined_on)) / 86400000)), 0) / confs.length : 0;
        const rewardPaisePaid = rows.filter((r) => r.reward_state === "PAID").reduce((s, r) => s + (r.reward_amount_paise ?? 0), 0);
        // Funnel
        const stages = ["SUBMITTED","UNDER_REVIEW","SCREENING","INTERVIEW_SCHEDULED","SELECTED","JOINED","CONFIRMED"];
        const funnel = stages.map((st) => ({
          stage: st,
          count: rows.filter((r) => stageIndex(r.lifecycle_status) >= stages.indexOf(st)).length,
        }));
        // Monthly trend
        const trend: Record<string, number> = {};
        for (const r of rows) {
          const k = String(r.created_at).slice(0, 7);
          trend[k] = (trend[k] ?? 0) + 1;
        }
        const monthlyTrend = Object.entries(trend).sort().map(([month, count]) => ({ month, count }));
        // Status distribution
        const statusDist: Record<string, number> = {};
        for (const r of rows) statusDist[r.lifecycle_status] = (statusDist[r.lifecycle_status] ?? 0) + 1;

        // Dept / branch breakdowns (HR/exec)
        let deptBreakdown: any[] = [];
        let branchBreakdown: any[] = [];
        if (scope !== "me") {
          const { data: emps } = await db.from("employees").select("id, business_function:business_functions(name), location_id, locations(name)");
          const empMap = new Map((emps ?? []).map((e: any) => [e.id, e]));
          const dMap: Record<string, number> = {};
          const bMap: Record<string, number> = {};
          for (const r of rows) {
            const e: any = empMap.get(r.referrer_employee_id);
            const dept = e?.business_function?.name;
            if (dept) dMap[dept] = (dMap[dept] ?? 0) + 1;
            const branch = e?.locations?.name;
            if (branch) bMap[branch] = (bMap[branch] ?? 0) + 1;
          }
          deptBreakdown = Object.entries(dMap).map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
          branchBreakdown = Object.entries(bMap).map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
        }
        return json({
          data: {
            totals, successRate, conversionRate, probationRate,
            avgHiringDays, avgConfirmDays, rewardPaisePaid,
            funnel, monthlyTrend, statusDist, deptBreakdown, branchBreakdown,
          },
        });
      }

      case "rewards_list": {
        if (!isHR && !isExec) return json({ error: "Forbidden" }, 403);
        const { data } = await db.from("referral_rewards").select(
          "*, referral:referrals(id, referral_code, candidate_name, joined_on, confirmed_on), employee:employees(id, employee_code, first_name, last_name, business_function:business_functions(name))"
        ).order("created_at", { ascending: false }).limit(1000);
        return json({ data });
      }

      case "report_csv": {
        if (!isHR && !isExec) return json({ error: "Forbidden" }, 403);
        const { data } = await db.from("referrals").select(
          "referral_code, candidate_name, candidate_email, candidate_phone, position, lifecycle_status, reward_state, reward_amount_paise, joined_on, confirmed_on, reward_paid_on, created_at, referrer:employees!referrals_referrer_employee_id_fkey(employee_code, first_name, last_name, business_function:business_functions(name))"
        ).order("created_at", { ascending: false }).limit(10000);
        const rows = data ?? [];
        const header = ["Ref Code","Candidate","Email","Phone","Position","Status","Reward","Amount (₹)","Joined","Confirmed","Reward Paid","Submitted","Referrer Code","Referrer Name","Department"];
        const csv = [header.join(",")].concat(rows.map((r: any) => [
          r.referral_code, esc(r.candidate_name), esc(r.candidate_email), esc(r.candidate_phone), esc(r.position),
          r.lifecycle_status, r.reward_state, ((r.reward_amount_paise ?? 0) / 100).toFixed(2),
          r.joined_on ?? "", r.confirmed_on ?? "", r.reward_paid_on ?? "", String(r.created_at).slice(0, 10),
          r.referrer?.employee_code ?? "", esc(`${r.referrer?.first_name ?? ""} ${r.referrer?.last_name ?? ""}`.trim()), esc(r.referrer?.business_function?.name ?? ""),
        ].join(","))).join("\n");
        return new Response(csv, { status: 200, headers: { ...corsHeaders, "Content-Type": "text/csv" } });
      }

      case "resume_signed_upload": {
        const path = `${user.id}/${crypto.randomUUID()}-${(body.filename ?? "resume.pdf").replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const { data, error } = await db.storage.from("referral-resumes").createSignedUploadUrl(path);
        if (error) return json({ error: error.message }, 400);
        return json({ data: { path, token: data.token, signedUrl: data.signedUrl } });
      }

      default:
        return json({ error: `Unknown action: ${action}` }, 400);
    }
  } catch (e: any) {
    if (e instanceof Response) return e;
    return json({ error: String(e?.message ?? e) }, 500);
  }
});

function esc(v: any) {
  if (v == null) return "";
  const s = String(v);
  if (/[",\n]/.test(s)) return `"${s.replaceAll('"', '""')}"`;
  return s;
}
function stageIndex(s: string) {
  const order = ["SUBMITTED","UNDER_REVIEW","SCREENING","INTERVIEW_SCHEDULED","INTERVIEW_COMPLETED","SELECTED","OFFER_RELEASED","OFFER_ACCEPTED","JOINED","PROBATION","CONFIRMED","REWARD_ELIGIBLE","REWARD_PAID"];
  const i = order.indexOf(s);
  return i < 0 ? -1 : i;
}
