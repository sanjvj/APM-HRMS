// Performance Management admin surface.
// Handles: KRAs, KRA assignments, skills library, review cycles, reviews,
// stage approvals, score computation, config, audit trail.
import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ADMIN_ROLES = new Set(["MD", "MANAGER"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

type Stage = "SELF" | "SUPERVISOR" | "MANAGER" | "LEADER" | "MD" | "HR" | "DONE";
const STAGE_ORDER: Stage[] = ["SELF", "SUPERVISOR", "MANAGER", "LEADER", "MD", "HR", "DONE"];

function bandFor(bands: Array<{ label: string; min: number; max: number }>, score: number) {
  const hit = bands.find((b) => score >= b.min && score <= b.max);
  return hit?.label ?? null;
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
  const isAdmin = [...roles].some((r) => ADMIN_ROLES.has(r));
  const isMgr = roles.has("MANAGER") || roles.has("LEADER");

  const { data: meEmp } = await admin
    .from("employees")
    .select("id")
    .or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`)
    .maybeSingle();
  const myEmpId = (meEmp?.id as string | undefined) ?? null;

  const body = await req.json().catch(() => null);
  if (!isObject(body) || typeof body.action !== "string") return json({ error: "Invalid request" }, 400);

  const requireAdmin = () => {
    if (!isAdmin) throw new Error("Forbidden");
  };

  async function loadConfig(key: string) {
    const { data } = await admin.from("perf_config").select("value").eq("key", key).maybeSingle();
    return data?.value ?? null;
  }

  async function isMySubordinate(empId: string) {
    if (!myEmpId) return false;
    const { data } = await admin.rpc("get_all_subordinates", { _manager_employee_id: myEmpId });
    return ((data ?? []) as Array<{ employee_id: string }>).some((s) => s.employee_id === empId);
  }

  async function tierFor(empId: string): Promise<string> {
    const { data: emp } = await admin
      .from("employees")
      .select("intended_role, designation")
      .eq("id", empId)
      .maybeSingle();
    const role = (emp?.intended_role as string | null) ?? "";
    if (role === "LEADER") return "LEADER";
    if (role === "MANAGER") return "MANAGER";
    if (role === "HR" || role === "MANAGER" || role === "MD") return "LEADER";
    const desig = (emp?.designation as string | null) ?? "";
    if (/supervisor/i.test(desig)) return "SUPERVISOR";
    return "IC";
  }

  async function computeReview(reviewId: string) {
    const { data: rv } = await admin
      .from("perf_reviews")
      .select("id, employee_id, cycle_id, tier")
      .eq("id", reviewId)
      .maybeSingle();
    if (!rv) throw new Error("Review not found");

    const [{ data: kras }, { data: skills }, weightProfiles, bands, kraBands, discCfg, attCfg] =
      await Promise.all([
        admin.from("perf_review_kra_scores").select("*").eq("review_id", reviewId),
        admin.from("perf_review_skill_scores").select("*, skills_library:skills_library!perf_review_skill_scores_skill_id_fkey(category)").eq("review_id", reviewId),
        loadConfig("weightage_profiles"),
        loadConfig("rating_bands"),
        loadConfig("kra_colour_bands"),
        loadConfig("discipline_modifier"),
        loadConfig("attendance_modifier"),
      ]);

    const profile = (weightProfiles as Record<string, { kra: number; skills: number; culture: number }>)?.[rv.tier as string]
      ?? { kra: 70, skills: 20, culture: 10 };

    // KRA score: weighted average of achievement % clamped 0-150 then normalised to 100
    let kraNum = 0;
    let kraDen = 0;
    for (const k of kras ?? []) {
      const w = Number(k.weightage ?? 0);
      const pct = Number(k.achievement_pct ?? 0);
      kraNum += Math.min(pct, 150) * w;
      kraDen += w;
    }
    const kraScore = kraDen > 0 ? kraNum / kraDen : 0;

    // Persist colour band per kra row
    if (kraBands && Array.isArray(kraBands)) {
      for (const k of kras ?? []) {
        const band = bandFor(kraBands as any, Number(k.achievement_pct ?? 0));
        if (band && band !== k.colour_band) {
          await admin.from("perf_review_kra_scores").update({ colour_band: band }).eq("id", k.id);
        }
      }
    }

    // Skills / knowledge / behaviour bucketed by skills_library.category
    let sNum = 0, sDen = 0, kNum = 0, kDen = 0, bNum = 0, bDen = 0;
    for (const s of skills ?? []) {
      const cat = (s.skills_library as { category?: string } | null)?.category ?? s.category ?? "SKILL";
      const w = Number(s.weight ?? 1);
      const max = Number(s.max_score ?? 5) || 5;
      const pct = (Number(s.score ?? 0) / max) * 100;
      if (cat === "KNOWLEDGE") { kNum += pct * w; kDen += w; }
      else if (cat === "BEHAVIOUR") { bNum += pct * w; bDen += w; }
      else { sNum += pct * w; sDen += w; }
    }
    const skillsScore = sDen > 0 ? sNum / sDen : 0;
    const knowledgeScore = kDen > 0 ? kNum / kDen : 0;
    const cultureScore = bDen > 0 ? bNum / bDen : 0;

    // Attendance modifier: attendance % over cycle period
    const { data: cycle } = await admin
      .from("perf_review_cycles")
      .select("period_year, period_month")
      .eq("id", rv.cycle_id)
      .maybeSingle();
    let attendanceScore = 100;
    if (cycle?.period_year && cycle?.period_month) {
      const y = cycle.period_year as number;
      const m = cycle.period_month as number;
      const from = `${y}-${String(m).padStart(2, "0")}-01`;
      const toDate = new Date(y, m, 0).getDate();
      const to = `${y}-${String(m).padStart(2, "0")}-${String(toDate).padStart(2, "0")}`;
      const { data: logs } = await admin
        .from("attendance_logs")
        .select("status")
        .eq("employee_id", rv.employee_id)
        .gte("log_date", from)
        .lte("log_date", to);
      const total = logs?.length ?? 0;
      const present = (logs ?? []).filter((l) => l.status === "PRESENT" || l.status === "HALF_DAY").length;
      attendanceScore = total > 0 ? (present / total) * 100 : 100;
    }

    // Discipline penalty for cycle month
    let disciplinePenalty = 0;
    if (cycle?.period_year && cycle?.period_month) {
      const y = cycle.period_year as number;
      const m = cycle.period_month as number;
      const from = `${y}-${String(m).padStart(2, "0")}-01`;
      const { data: disc } = await admin
        .from("disciplinary_logs")
        .select("level, is_deleted")
        .eq("employee_id", rv.employee_id)
        .gte("occurred_on", from);
      const dc = (discCfg as Record<string, number>) ?? { L1: 2, L2: 5, L3: 10 };
      for (const d of disc ?? []) {
        if (d.is_deleted) continue;
        const lvl = (d.level as string) ?? "L1";
        disciplinePenalty += dc[lvl] ?? 0;
      }
    }

    // Final: KRA(kra) + (skills+knowledge)/2 -> skills bucket + culture(behaviour)
    const skillsAggregate = (skillsScore + knowledgeScore) / (skillsScore && knowledgeScore ? 2 : 1) || skillsScore || knowledgeScore || 0;
    const weightedCore =
      (kraScore * profile.kra + skillsAggregate * profile.skills + cultureScore * profile.culture) /
      Math.max(1, profile.kra + profile.skills + profile.culture);
    const attWeight = (attCfg as { weight?: number })?.weight ?? 0.1;
    const finalScore = Math.max(0, Math.min(100, weightedCore * (1 - attWeight) + attendanceScore * attWeight) - disciplinePenalty);
    const ratingBand = bandFor((bands as any) ?? [], finalScore);

    const breakdown = {
      kra: Number(kraScore.toFixed(2)),
      skills: Number(skillsScore.toFixed(2)),
      knowledge: Number(knowledgeScore.toFixed(2)),
      culture: Number(cultureScore.toFixed(2)),
      attendance: Number(attendanceScore.toFixed(2)),
      discipline_penalty: Number(disciplinePenalty.toFixed(2)),
      weighted_core: Number(weightedCore.toFixed(2)),
    };

    const { data: updated } = await admin
      .from("perf_reviews")
      .update({
        kra_score: kraScore,
        skills_score: skillsScore,
        knowledge_score: knowledgeScore,
        culture_score: cultureScore,
        attendance_score: attendanceScore,
        discipline_penalty: disciplinePenalty,
        final_score: finalScore,
        rating_band: ratingBand,
        weight_profile: profile,
        section_breakdown: breakdown,
        computed_at: new Date().toISOString(),
      })
      .eq("id", reviewId)
      .select("*")
      .single();
    return updated;
  }

  try {
    switch (body.action) {
      // ============ CONFIG ============
      case "config.list": {
        const { data } = await admin.from("perf_config").select("*").order("key");
        return json({ data });
      }
      case "config.upsert": {
        requireAdmin();
        const key = String(body.key ?? "");
        if (!key) return json({ error: "key required" }, 400);
        const { data, error } = await admin
          .from("perf_config")
          .upsert({ key, value: body.value ?? {}, description: body.description ?? null, updated_by: userId })
          .select("*")
          .single();
        if (error) throw error;
        return json({ data });
      }

      // ============ KRA DEFINITIONS ============
      case "kra.list": {
        const { data } = await admin
          .from("kra_definitions")
          .select("*, department:business_functions(id, name)")
          .order("created_at", { ascending: false });
        return json({ data });
      }
      case "kra.upsert": {
        requireAdmin();
        const payload = { ...(body.payload as Record<string, unknown>), created_by: userId };
        const { data, error } = await admin
          .from("kra_definitions")
          .upsert(payload as any)
          .select("*")
          .single();
        if (error) throw error;
        return json({ data });
      }
      case "kra.delete": {
        requireAdmin();
        const id = String(body.id ?? "");
        if (!UUID_RE.test(id)) return json({ error: "id required" }, 400);
        const { error } = await admin.from("kra_definitions").update({ status: "ARCHIVED" }).eq("id", id);
        if (error) throw error;
        return json({ ok: true });
      }

      // ============ KRA ASSIGNMENTS ============
      case "kra.assign": {
        requireAdmin();
        const payload = { ...(body.payload as Record<string, unknown>), created_by: userId };
        const { data, error } = await admin.from("kra_assignments").insert(payload as any).select("*").single();
        if (error) throw error;
        return json({ data });
      }
      case "kra.assignments": {
        const kra_id = String(body.kra_id ?? "");
        let q = admin.from("kra_assignments").select("*").order("created_at", { ascending: false });
        if (kra_id) q = q.eq("kra_id", kra_id);
        const { data } = await q;
        return json({ data });
      }
      case "kra.unassign": {
        requireAdmin();
        const id = String(body.id ?? "");
        const { error } = await admin.from("kra_assignments").update({ is_active: false }).eq("id", id);
        if (error) throw error;
        return json({ ok: true });
      }

      // ============ SKILLS ============
      case "skills.list": {
        const { data } = await admin.from("skills_library").select("*").order("display_order").order("name");
        return json({ data });
      }
      case "skills.upsert": {
        requireAdmin();
        const { data, error } = await admin
          .from("skills_library")
          .upsert(body.payload as any)
          .select("*")
          .single();
        if (error) throw error;
        return json({ data });
      }
      case "skills.delete": {
        requireAdmin();
        const id = String(body.id ?? "");
        const { error } = await admin.from("skills_library").update({ is_active: false }).eq("id", id);
        if (error) throw error;
        return json({ ok: true });
      }

      // ============ CYCLES ============
      case "cycles.list": {
        const { data } = await admin
          .from("perf_review_cycles")
          .select("*")
          .order("period_year", { ascending: false })
          .order("period_month", { ascending: false });
        return json({ data });
      }
      case "cycles.create": {
        requireAdmin();
        const payload = { ...(body.payload as Record<string, unknown>), created_by: userId };
        const { data, error } = await admin.from("perf_review_cycles").insert(payload as any).select("*").single();
        if (error) {
          if (error.code === "23505") return json({ error: "Cycle already exists for this period" }, 409);
          throw error;
        }
        return json({ data });
      }
      case "cycles.open": {
        requireAdmin();
        const id = String(body.id ?? "");
        const { data: cycle } = await admin.from("perf_review_cycles").select("*").eq("id", id).maybeSingle();
        if (!cycle) return json({ error: "Cycle not found" }, 404);

        // Bulk generate reviews for all active employees
        const { data: emps } = await admin
          .from("employees")
          .select("id")
          .eq("is_deleted", false)
          .eq("lifecycle_stage", "ACTIVE");

        const rows: Array<Record<string, unknown>> = [];
        for (const e of emps ?? []) {
          rows.push({
            cycle_id: id,
            employee_id: e.id,
            tier: await tierFor(e.id as string),
            current_stage: "SELF",
            status: "PENDING",
          });
        }
        if (rows.length > 0) {
          await admin.from("perf_reviews").upsert(rows as any, { onConflict: "cycle_id,employee_id", ignoreDuplicates: true });
        }
        const { data: upd } = await admin
          .from("perf_review_cycles")
          .update({ status: "OPEN", opened_at: new Date().toISOString() })
          .eq("id", id)
          .select("*")
          .single();
        return json({ data: upd, reviews_created: rows.length });
      }
      case "cycles.lock":
      case "cycles.close": {
        requireAdmin();
        const id = String(body.id ?? "");
        const patch = body.action === "cycles.close"
          ? { status: "CLOSED", closed_at: new Date().toISOString() }
          : { status: "LOCKED", locked_at: new Date().toISOString() };
        const { data } = await admin.from("perf_review_cycles").update(patch).eq("id", id).select("*").single();
        return json({ data });
      }

      // ============ REVIEWS ============
      case "reviews.list": {
        const cycle_id = String(body.cycle_id ?? "");
        const scope = String(body.scope ?? "mine"); // mine | team | all
        let q = admin
          .from("perf_reviews")
          .select("*, employees:employees!perf_reviews_employee_id_fkey(id, first_name, last_name, employee_code, department_id, location_id)")
          .order("updated_at", { ascending: false });
        if (cycle_id) q = q.eq("cycle_id", cycle_id);
        if (scope === "all") {
          if (!isAdmin && !roles.has("HR")) return json({ error: "Forbidden" }, 403);
        } else if (scope === "team") {
          if (!myEmpId) return json({ data: [] });
          const { data: subs } = await admin.rpc("get_all_subordinates", { _manager_employee_id: myEmpId });
          const ids = ((subs ?? []) as Array<{ employee_id: string }>).map((s) => s.employee_id);
          if (ids.length === 0) return json({ data: [] });
          q = q.in("employee_id", ids);
        } else {
          if (!myEmpId) return json({ data: [] });
          q = q.eq("employee_id", myEmpId);
        }
        const { data, error } = await q.limit(500);
        if (error) throw error;
        return json({ data });
      }
      case "reviews.detail": {
        const id = String(body.id ?? "");
        if (!UUID_RE.test(id)) return json({ error: "id required" }, 400);
        const [{ data: review }, { data: kraScores }, { data: skillScores }, { data: approvals }] = await Promise.all([
          admin
            .from("perf_reviews")
            .select("*, employees:employees!perf_reviews_employee_id_fkey(id, first_name, last_name, employee_code)")
            .eq("id", id)
            .maybeSingle(),
          admin
            .from("perf_review_kra_scores")
            .select("*, kra:kra_definitions(id, name, goal_type, unit)")
            .eq("review_id", id),
          admin
            .from("perf_review_skill_scores")
            .select("*, skill:skills_library(id, name, category, max_score)")
            .eq("review_id", id),
          admin.from("perf_review_approvals").select("*").eq("review_id", id).order("acted_at"),
        ]);
        if (!review) return json({ error: "Not found" }, 404);
        const revEmpId = review.employee_id as string;
        if (!isAdmin && revEmpId !== myEmpId && !(await isMySubordinate(revEmpId))) {
          return json({ error: "Forbidden" }, 403);
        }
        return json({ data: { review, kraScores, skillScores, approvals } });
      }
      case "reviews.saveScores": {
        const id = String(body.id ?? "");
        if (!UUID_RE.test(id)) return json({ error: "id required" }, 400);
        const { data: rv } = await admin
          .from("perf_reviews")
          .select("id, employee_id, current_stage, status")
          .eq("id", id)
          .maybeSingle();
        if (!rv) return json({ error: "Not found" }, 404);
        if (!isAdmin && !(await isMySubordinate(rv.employee_id as string)) && rv.employee_id !== myEmpId) {
          return json({ error: "Forbidden" }, 403);
        }

        const kraRows = Array.isArray(body.kra_scores) ? body.kra_scores : [];
        const skillRows = Array.isArray(body.skill_scores) ? body.skill_scores : [];

        for (const r of kraRows) {
          const row = r as Record<string, unknown>;
          if (!row.kra_id) continue;
          const goal = row.goal != null ? Number(row.goal) : null;
          const actual = row.actual != null ? Number(row.actual) : null;
          const achievement = goal && goal !== 0 && actual != null ? (actual / goal) * 100 : null;
          await admin.from("perf_review_kra_scores").upsert(
            {
              review_id: id,
              kra_id: row.kra_id,
              weightage: Number(row.weightage ?? 0),
              goal,
              actual,
              achievement_pct: achievement,
              remarks: (row.remarks as string) ?? null,
            } as any,
            { onConflict: "review_id,kra_id" },
          );
        }
        for (const r of skillRows) {
          const row = r as Record<string, unknown>;
          if (!row.skill_id) continue;
          await admin.from("perf_review_skill_scores").upsert(
            {
              review_id: id,
              skill_id: row.skill_id,
              category: (row.category as string) ?? "SKILL",
              score: Number(row.score ?? 0),
              max_score: Number(row.max_score ?? 5),
              weight: Number(row.weight ?? 1),
              remarks: (row.remarks as string) ?? null,
            } as any,
            { onConflict: "review_id,skill_id" },
          );
        }

        if (body.self_remarks || body.manager_remarks || body.hr_remarks) {
          const patch: Record<string, unknown> = {};
          if (body.self_remarks != null) patch.self_remarks = body.self_remarks;
          if (body.manager_remarks != null) patch.manager_remarks = body.manager_remarks;
          if (body.hr_remarks != null) patch.hr_remarks = body.hr_remarks;
          if (rv.status === "PENDING") patch.status = "IN_PROGRESS";
          await admin.from("perf_reviews").update(patch).eq("id", id);
        } else if (rv.status === "PENDING") {
          await admin.from("perf_reviews").update({ status: "IN_PROGRESS" }).eq("id", id);
        }

        const updated = await computeReview(id);
        return json({ data: updated });
      }
      case "reviews.submit": {
        const id = String(body.id ?? "");
        if (!UUID_RE.test(id)) return json({ error: "id required" }, 400);
        const { data: rv } = await admin
          .from("perf_reviews")
          .select("id, employee_id, current_stage, tier")
          .eq("id", id)
          .maybeSingle();
        if (!rv) return json({ error: "Not found" }, 404);

        const stage = rv.current_stage as Stage;
        // permission per stage
        if (stage === "SELF") {
          if (rv.employee_id !== myEmpId && !isAdmin) return json({ error: "Only the employee can submit self review" }, 403);
        } else if (stage === "HR") {
          if (!isAdmin) return json({ error: "HR-only stage" }, 403);
        } else {
          if (!isAdmin && !(await isMySubordinate(rv.employee_id as string))) return json({ error: "Not your subordinate" }, 403);
        }

        // Determine next stage: for tiers other than IC we skip earlier stages that don't apply
        const idx = STAGE_ORDER.indexOf(stage);
        let nextStage: Stage = STAGE_ORDER[Math.min(idx + 1, STAGE_ORDER.length - 1)];

        // If tier === LEADER we skip SUPERVISOR/MANAGER
        if (rv.tier === "LEADER" && (nextStage === "SUPERVISOR" || nextStage === "MANAGER")) nextStage = "LEADER";
        if (rv.tier === "MANAGER" && nextStage === "SUPERVISOR") nextStage = "MANAGER";
        if (rv.tier === "SUPERVISOR" && nextStage === "SUPERVISOR") nextStage = "MANAGER";

        const patch: Record<string, unknown> = { current_stage: nextStage };
        if (stage === "SELF") patch.submitted_at = new Date().toISOString();
        if (nextStage === "DONE") {
          patch.status = "APPROVED";
          patch.approved_at = new Date().toISOString();
        }

        await admin.from("perf_reviews").update(patch).eq("id", id);
        await admin.from("perf_review_approvals").insert({
          review_id: id,
          stage,
          action: "SUBMIT",
          actor_user_id: userId,
          actor_employee_id: myEmpId,
          remarks: (body.remarks as string) ?? null,
        });
        await computeReview(id);
        return json({ ok: true, next_stage: nextStage });
      }
      case "reviews.approve": {
        const id = String(body.id ?? "");
        const { data: rv } = await admin.from("perf_reviews").select("*").eq("id", id).maybeSingle();
        if (!rv) return json({ error: "Not found" }, 404);
        const stage = rv.current_stage as Stage;
        if (stage === "HR" && !isAdmin) return json({ error: "HR-only" }, 403);
        if (stage !== "HR" && !isAdmin && !(await isMySubordinate(rv.employee_id as string))) {
          return json({ error: "Forbidden" }, 403);
        }
        const idx = STAGE_ORDER.indexOf(stage);
        const nextStage: Stage = STAGE_ORDER[Math.min(idx + 1, STAGE_ORDER.length - 1)];
        const patch: Record<string, unknown> = { current_stage: nextStage };
        if (nextStage === "DONE") {
          patch.status = "APPROVED";
          patch.approved_at = new Date().toISOString();
        }
        await admin.from("perf_reviews").update(patch).eq("id", id);
        await admin.from("perf_review_approvals").insert({
          review_id: id,
          stage,
          action: "APPROVE",
          actor_user_id: userId,
          actor_employee_id: myEmpId,
          remarks: (body.remarks as string) ?? null,
        });
        return json({ ok: true });
      }
      case "reviews.reject": {
        const id = String(body.id ?? "");
        const { data: rv } = await admin.from("perf_reviews").select("*").eq("id", id).maybeSingle();
        if (!rv) return json({ error: "Not found" }, 404);
        if (!isAdmin && !(await isMySubordinate(rv.employee_id as string))) return json({ error: "Forbidden" }, 403);
        await admin.from("perf_reviews").update({ current_stage: "SELF", status: "IN_PROGRESS" }).eq("id", id);
        await admin.from("perf_review_approvals").insert({
          review_id: id,
          stage: rv.current_stage,
          action: "REJECT",
          actor_user_id: userId,
          actor_employee_id: myEmpId,
          remarks: (body.remarks as string) ?? null,
        });
        return json({ ok: true });
      }
      case "reviews.recompute": {
        const id = String(body.id ?? "");
        const updated = await computeReview(id);
        return json({ data: updated });
      }

      // ============ ANALYTICS (light) ============
      case "analytics.summary": {
        const cycle_id = String(body.cycle_id ?? "");
        if (!cycle_id) return json({ error: "cycle_id required" }, 400);
        const { data } = await admin
          .from("perf_reviews")
          .select("status, final_score, rating_band")
          .eq("cycle_id", cycle_id);
        const rows = data ?? [];
        const total = rows.length;
        const approved = rows.filter((r) => r.status === "APPROVED").length;
        const pending = rows.filter((r) => r.status === "PENDING" || r.status === "IN_PROGRESS").length;
        const avg = rows.length
          ? rows.reduce((s, r) => s + (Number(r.final_score) || 0), 0) / rows.length
          : 0;
        const byBand: Record<string, number> = {};
        for (const r of rows) {
          const b = (r.rating_band as string) ?? "Unrated";
          byBand[b] = (byBand[b] ?? 0) + 1;
        }
        return json({ data: { total, approved, pending, average: Number(avg.toFixed(2)), byBand } });
      }

      default:
        return json({ error: "Unknown action" }, 400);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unexpected error";
    console.error("perf-admin error:", msg);
    return json({ error: msg }, e instanceof Error && msg === "Forbidden" ? 403 : 500);
  }
});
