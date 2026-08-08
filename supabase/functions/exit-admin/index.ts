// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

const admin = () => createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const asUser = (jwt: string) =>
  createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false },
  });

const ADMIN_ROLES = ["MD", "MANAGER"];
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
  return { user: data.user, roles: (roles ?? []).map((r) => r.role as string), jwt };
}

function has(roles: string[], allow: string[]) { return roles.some((r) => allow.includes(r)); }

async function empIdOfUser(userId: string) {
  const { data } = await admin().from("employees").select("id")
    .or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`).maybeSingle();
  return data?.id as string | null;
}

async function getConfig(key: string, fallback: any) {
  const { data } = await admin().from("system_config").select("value")
    .eq("scope", "GLOBAL").eq("key", key).maybeSingle();
  return data?.value ?? fallback;
}

async function audit(exit_id: string | null, actor: string | null, action: string, before: any, after: any, reason?: string) {
  await admin().from("exit_audit_log").insert({ exit_id, actor, action, before_val: before, after_val: after, reason });
}

async function monthlyPaise(employee_id: string): Promise<number> {
  const { data: eps } = await admin().from("employee_payroll_settings")
    .select("gross_paise, ctc_paise, monthly_ctc_paise, monthly_salary_paise")
    .eq("employee_id", employee_id).maybeSingle();
  const m = eps?.monthly_ctc_paise ?? eps?.gross_paise ?? eps?.monthly_salary_paise ?? eps?.ctc_paise ?? 0;
  if (m) return m;
  const { data: e } = await admin().from("employees").select("ctc_paise").eq("id", employee_id).maybeSingle();
  return e?.ctc_paise ?? 0;
}

async function seedClearances(exit_id: string) {
  const depts: string[] = await getConfig("exit.clearance_depts",
    ["MANAGER","HR","IT","FINANCE","ADMIN","ASSET","DOCS","ADVANCE","BOND","ATTENDANCE","LEAVE","WELFARE"]);
  const rows = depts.map((d) => ({ exit_id, dept: d, status: "PENDING" as const }));
  await admin().from("exit_clearances").upsert(rows, { onConflict: "exit_id,dept", ignoreDuplicates: true });
}

function nextStage(workflow: string[], current: string | null): string | null {
  if (!current) return workflow[0] ?? null;
  const idx = workflow.indexOf(current);
  if (idx < 0 || idx >= workflow.length - 1) return null;
  return workflow[idx + 1];
}

function statusForStage(stage: string | null): string {
  if (!stage) return "CLEARANCE";
  const map: Record<string, string> = {
    MANAGER: "PENDING_MANAGER", DEPT_HEAD: "PENDING_DEPT_HEAD", HR: "PENDING_HR",
    PAYROLL: "PENDING_PAYROLL", FINANCE: "PENDING_FINANCE", FINAL: "PENDING_FINAL",
  };
  return map[stage] ?? "PENDING_HR";
}

async function computeFnf(exit_id: string, actor: string | null) {
  const { data: er } = await admin().from("exit_requests").select("*").eq("id", exit_id).maybeSingle();
  if (!er) throw json({ error: "Exit not found" }, 404);

  const monthly = await monthlyPaise(er.employee_id);
  const daily = monthly > 0 ? Math.floor(monthly / 30) : 0;

  const today = new Date().toISOString().slice(0, 10);
  const lwd = er.actual_lwd ?? er.requested_lwd ?? today;
  const monthStart = new Date(lwd); monthStart.setDate(1);
  const fromDate = monthStart.toISOString().slice(0, 10);

  // Earned salary via helper
  const { data: earned } = await admin().rpc("fn_exit_earned_salary_paise" as any, {
    _employee_id: er.employee_id, _from_date: fromDate, _to_date: lwd, _monthly_paise: monthly,
  } as any);
  const earnedPaise = Number(earned ?? 0);

  // Leave encashment — from leave_balances (sum available for CASUAL/EARNED types)
  const { data: lb } = await admin().from("leave_balances").select("leave_type,balance")
    .eq("employee_id", er.employee_id);
  const encashableTypes = new Set(["EARNED", "CASUAL", "PRIVILEGE"]);
  const eligibleDays = (lb ?? []).reduce((s: number, r: any) =>
    encashableTypes.has(r.leave_type) ? s + Number(r.balance ?? 0) : s, 0);
  const leaveEncashPaise = Math.floor(daily * eligibleDays);

  // Salary advance outstanding
  const { data: adv } = await admin().from("salary_advances")
    .select("amount_paise,recovered_paise,status")
    .eq("employee_id", er.employee_id).in("status", ["approved"]);

  const advanceOutstanding = (adv ?? []).reduce((s: number, r: any) =>
    s + Math.max(0, Number(r.amount_paise ?? 0) - Number(r.recovered_paise ?? 0)), 0);

  // Notice pay recovery
  const noticeReq = er.notice_days_required ?? 30;
  const noticeSrv = er.notice_days_served ?? 0;
  const noticeRecovery = Math.max(0, daily * Math.max(0, noticeReq - noticeSrv));

  // Assets recovery
  const { data: assets } = await admin().from("exit_assets")
    .select("recovery_amount_paise,waived").eq("exit_id", exit_id);
  const assetRecovery = (assets ?? []).reduce((s: number, r: any) =>
    r.waived ? s : s + Number(r.recovery_amount_paise ?? 0), 0);

  // Joining bond
  const { data: bond } = await admin().from("joining_bonds").select("*")
    .eq("employee_id", er.employee_id).maybeSingle();
  const releaseRules: string[] = await getConfig("exit.bond.release_rules", []);
  const forfeitRules: string[] = await getConfig("exit.bond.forfeit_rules", []);
  let bondRefund = 0;
  if (bond && releaseRules.includes(er.exit_type)) {
    bondRefund = Number(bond.refund_amount_paise ?? bond.bond_amount_paise ?? 0);
  }
  const bondForfeited = bond && forfeitRules.includes(er.exit_type);

  const lines: any[] = [];
  lines.push({ kind: "EARNING", code: "EARNED_SALARY", label: "Earned salary (days worked × monthly/30)", amount_paise: earnedPaise, source: "salary", editable_by_hr: false });
  if (leaveEncashPaise > 0) lines.push({ kind: "EARNING", code: "LEAVE_ENCASH", label: `Leave encashment (${eligibleDays} days)`, amount_paise: leaveEncashPaise, source: "leave" });
  if (bondRefund > 0) lines.push({ kind: "EARNING", code: "BOND_REFUND", label: "Joining bond refund", amount_paise: bondRefund, source: "bond", source_ref_id: bond?.id });
  if (noticeRecovery > 0) lines.push({ kind: "RECOVERY", code: "NOTICE_PAY", label: `Short-notice recovery (${noticeReq - noticeSrv} days)`, amount_paise: noticeRecovery, source: "notice" });
  if (advanceOutstanding > 0) lines.push({ kind: "RECOVERY", code: "SALARY_ADVANCE", label: "Salary advance outstanding", amount_paise: advanceOutstanding, source: "advance" });
  if (assetRecovery > 0) lines.push({ kind: "RECOVERY", code: "ASSET_RECOVERY", label: "Company asset recovery", amount_paise: assetRecovery, source: "asset" });

  const earnings = lines.filter((l) => l.kind === "EARNING").reduce((s, l) => s + l.amount_paise, 0);
  const recoveries = lines.filter((l) => l.kind === "RECOVERY").reduce((s, l) => s + l.amount_paise, 0);
  const net = earnings - recoveries;

  const snapshot = {
    computed_at: new Date().toISOString(),
    monthly_paise: monthly, daily_paise: daily,
    period: { from: fromDate, to: lwd },
    eligible_leave_days: eligibleDays,
    advance_outstanding_paise: advanceOutstanding,
    bond_id: bond?.id ?? null, bond_forfeited: !!bondForfeited,
  };

  // upsert header
  const { data: existing } = await admin().from("exit_fnf").select("id,status").eq("exit_id", exit_id).maybeSingle();
  if (existing && existing.status !== "DRAFT") {
    throw json({ error: "F&F already approved, cannot recompute" }, 400);
  }

  const header = {
    exit_id,
    computed_at: new Date().toISOString(),
    computed_by: actor,
    total_earnings_paise: earnings,
    total_recoveries_paise: recoveries,
    net_paise: net,
    snapshot,
    status: "DRAFT" as const,
  };

  let fnfId: string;
  if (existing) {
    await admin().from("exit_fnf").update(header).eq("id", existing.id);
    fnfId = existing.id;
    await admin().from("exit_fnf_lines").delete().eq("fnf_id", fnfId);
  } else {
    const { data: ins, error } = await admin().from("exit_fnf").insert(header).select("id").single();
    if (error) throw json({ error: error.message }, 400);
    fnfId = ins.id;
  }
  if (lines.length) {
    await admin().from("exit_fnf_lines").insert(lines.map((l) => ({ ...l, fnf_id: fnfId })));
  }
  await audit(exit_id, actor, "fnf_computed", null, { earnings, recoveries, net });

  return { fnf_id: fnfId, earnings_paise: earnings, recoveries_paise: recoveries, net_paise: net, lines, snapshot };
}

async function handle(req: Request) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const { action, ...body } = await req.json().catch(() => ({}));
  const auth = await requireAuth(req);
  const uid = auth.user.id;
  const isAdmin = has(auth.roles, ADMIN_ROLES);
  const isReader = has(auth.roles, READ_ROLES);

  switch (action) {
    case "initiate": {
      const empId = body.employee_id ?? (await empIdOfUser(uid));
      if (!empId) throw json({ error: "No employee record" }, 400);
      if (!isAdmin && empId !== (await empIdOfUser(uid))) throw json({ error: "Forbidden" }, 403);
      const noticeCfg = await getConfig("exit.notice_days", { R: 30, NR: 15, PROBATION: 7 });
      const { data: emp } = await admin().from("employees").select("employment_type,probation_end_date").eq("id", empId).maybeSingle();
      const isProb = !!(emp?.probation_end_date && new Date(emp.probation_end_date) >= new Date());
      const noticeReq = isProb ? noticeCfg.PROBATION : (noticeCfg[emp?.employment_type ?? "R"] ?? 30);
      const { data: row, error } = await admin().from("exit_requests").insert({
        employee_id: empId,
        exit_type: body.exit_type ?? "RESIGNATION",
        initiated_by_user_id: uid,
        initiated_by_role: isAdmin ? "HR" : "IC",
        resignation_date: body.resignation_date ?? new Date().toISOString().slice(0, 10),
        requested_lwd: body.requested_lwd ?? null,
        reason: body.reason ?? null,
        remarks: body.remarks ?? null,
        status: "DRAFT",
        notice_days_required: noticeReq,
        is_probation: isProb,
      }).select("*").single();
      if (error) throw json({ error: error.message }, 400);
      await audit(row.id, uid, "initiated", null, row);
      return json({ data: row });
    }

    case "submit": {
      const { exit_id } = body;
      const { data: er } = await admin().from("exit_requests").select("*").eq("id", exit_id).maybeSingle();
      if (!er) throw json({ error: "Not found" }, 404);
      // Assign gate1 approver based on employee tier (Manager / MD / skipped)
      await admin().rpc("fn_assign_exit_gate1" as any, { _exit_id: exit_id } as any);
      // Seed 9-item checklist
      await admin().rpc("seed_exit_checklist" as any, { _exit_id: exit_id } as any);
      // Re-read to see gate1_status after assignment (may be 'skipped' for MD)
      const { data: after } = await admin().from("exit_requests").select("*").eq("id", exit_id).maybeSingle();
      const newStatus = after?.gate1_status === "skipped" ? "PENDING_HR" : "PENDING_MANAGER";
      const newStage = after?.gate1_status === "skipped" ? "HR" : "MANAGER";
      const { data: upd, error } = await admin().from("exit_requests").update({
        status: newStatus, current_stage: newStage,
      }).eq("id", exit_id).select("*").single();
      if (error) throw json({ error: error.message }, 400);
      await seedClearances(exit_id);
      await audit(exit_id, uid, "submitted", er, upd);
      return json({ data: upd });
    }

    case "gate1_decide": {
      const { exit_id, decision, confirmed_lwd, note } = body;
      if (!["accepted", "flagged"].includes(decision)) throw json({ error: "Invalid decision" }, 400);
      const { data: er } = await admin().from("exit_requests").select("*").eq("id", exit_id).maybeSingle();
      if (!er) throw json({ error: "Not found" }, 404);
      const selfEmp = await empIdOfUser(uid);
      const isMD = has(auth.roles, ["MD"]);
      if (er.gate1_approver_id !== selfEmp && !isMD) throw json({ error: "Not the Gate 1 approver" }, 403);
      if (er.gate1_status !== "pending") throw json({ error: "Gate 1 already decided" }, 400);

      const patch: any = { gate1_note: note ?? er.gate1_note, gate1_decided_by: uid };
      if (decision === "flagged") {
        // Non-blocking: just add note, keep gate open
        patch.gate1_status = "pending";
      } else {
        patch.gate1_status = "accepted";
        patch.gate1_decided_at = new Date().toISOString();
        if (confirmed_lwd) {
          patch.gate1_confirmed_lwd = confirmed_lwd;
          patch.requested_lwd = confirmed_lwd;
        }
      }
      await admin().from("exit_approvals").insert({
        exit_id, stage: "GATE1_MANAGER", approver_user_id: uid,
        decision: decision === "accepted" ? "APPROVED" : "RETURNED",
        comments: note ?? null,
      });
      const { data: upd } = await admin().from("exit_requests").update(patch).eq("id", exit_id).select("*").single();
      await audit(exit_id, uid, "gate1_" + decision, er, upd, note);
      return json({ data: upd });
    }

    case "hr_start_checklist": {
      if (!has(auth.roles, ["MD","HR"])) throw json({ error: "Forbidden" }, 403);
      const { exit_id } = body;
      await admin().rpc("seed_exit_checklist" as any, { _exit_id: exit_id } as any);
      const { data } = await admin().from("exit_requests").update({
        gate2_hr_user_id: uid, gate2_started_at: new Date().toISOString(),
        status: "CLEARANCE", current_stage: "CLEARANCE",
      }).eq("id", exit_id).select("*").single();
      await audit(exit_id, uid, "hr_checklist_started", null, data);
      return json({ data });
    }

    case "checklist_list": {
      const { exit_id } = body;
      const { data } = await admin().from("exit_checklist_items").select("*")
        .eq("exit_id", exit_id).order("created_at");
      return json({ data: data ?? [] });
    }

    case "checklist_update": {
      if (!has(auth.roles, ["MD","HR"])) throw json({ error: "Forbidden" }, 403);
      const { id, status, notes } = body;
      const patch: any = { status, notes };
      if (status === "DONE") { patch.completed_at = new Date().toISOString(); patch.completed_by = uid; }
      else if (status === "PENDING") { patch.completed_at = null; patch.completed_by = null; }
      const { data, error } = await admin().from("exit_checklist_items").update(patch).eq("id", id).select("*").single();
      if (error) throw json({ error: error.message }, 400);
      // If all done → stamp checklist_completed_at on exit
      const { data: remaining } = await admin().from("exit_checklist_items").select("id,status").eq("exit_id", data.exit_id);
      const allDone = (remaining ?? []).every((r: any) => r.status === "DONE" || r.status === "NA");
      if (allDone) {
        await admin().from("exit_requests").update({ checklist_completed_at: new Date().toISOString() }).eq("id", data.exit_id);
      } else {
        await admin().from("exit_requests").update({ checklist_completed_at: null }).eq("id", data.exit_id);
      }
      return json({ data });
    }

    case "hr_issue_experience_letter": {
      if (!has(auth.roles, ["MD","HR"])) throw json({ error: "Forbidden" }, 403);
      const { exit_id } = body;
      const { data: er } = await admin().from("exit_requests").select("*").eq("id", exit_id).maybeSingle();
      if (!er) throw json({ error: "Not found" }, 404);
      if (er.experience_letter_blocked_reason) throw json({ error: er.experience_letter_blocked_reason }, 400);
      if (!er.checklist_completed_at) throw json({ error: "Exit checklist not complete" }, 400);
      if (er.gate1_status !== "accepted" && er.gate1_status !== "skipped") throw json({ error: "Gate 1 not completed" }, 400);
      const { data: fnf } = await admin().from("exit_fnf").select("status").eq("exit_id", exit_id).maybeSingle();
      if (!fnf || (fnf.status !== "APPROVED" && fnf.status !== "PAID")) throw json({ error: "F&F not approved" }, 400);
      // Generate letter
      const { data: erFull } = await admin().from("exit_requests")
        .select("*, employees(first_name,last_name,employee_code,designation,date_of_joining)")
        .eq("id", exit_id).single();
      const { data: existing } = await admin().from("exit_letters").select("version")
        .eq("exit_id", exit_id).eq("letter_kind", "EXPERIENCE").order("version", { ascending: false }).limit(1).maybeSingle();
      const version = (existing?.version ?? 0) + 1;
      const html = renderLetter("EXPERIENCE", erFull, null, []);
      const { data } = await admin().from("exit_letters").insert({
        exit_id, letter_kind: "EXPERIENCE", version, html_content: html, generated_by: uid,
      }).select("*").single();
      await admin().from("exit_requests").update({
        experience_letter_eligible: true, gate2_completed_at: new Date().toISOString(),
      }).eq("id", exit_id);
      await audit(exit_id, uid, "experience_letter_issued", null, { version });
      return json({ data });
    }

    case "approve_stage": {
      // Only HR / MD / MANAGER can advance an exit workflow. Without this
      // check any authenticated user could push another employee's exit
      // straight through to clearance.
      const canApproveStage = has(auth.roles, ["MD", "MANAGER", "HR"]);
      if (!canApproveStage) throw json({ error: "Forbidden" }, 403);
      const { exit_id, comments } = body;
      const { data: er } = await admin().from("exit_requests").select("*").eq("id", exit_id).maybeSingle();
      if (!er) throw json({ error: "Not found" }, 404);
      const workflow: string[] = await getConfig("exit.workflow", ["MANAGER","HR","PAYROLL","FINANCE","FINAL"]);
      const next = nextStage(workflow, er.current_stage);
      await admin().from("exit_approvals").insert({
        exit_id, stage: er.current_stage, approver_user_id: uid, decision: "APPROVED", comments,
      });
      const newStatus = next ? statusForStage(next) : "CLEARANCE";
      const { data: upd } = await admin().from("exit_requests").update({
        current_stage: next, status: newStatus,
      }).eq("id", exit_id).select("*").single();
      await audit(exit_id, uid, "stage_approved", er, upd);
      return json({ data: upd });
    }

    case "reject_stage": {
      // Same authorization gate as approve_stage — rejecting kills the
      // request, so it must not be reachable by non-admins.
      const canRejectStage = has(auth.roles, ["MD", "MANAGER", "HR"]);
      if (!canRejectStage) throw json({ error: "Forbidden" }, 403);
      const { exit_id, comments } = body;
      const { data: er } = await admin().from("exit_requests").select("*").eq("id", exit_id).maybeSingle();
      if (!er) throw json({ error: "Not found" }, 404);
      await admin().from("exit_approvals").insert({
        exit_id, stage: er.current_stage, approver_user_id: uid, decision: "REJECTED", comments,
      });
      const { data: upd } = await admin().from("exit_requests").update({
        status: "REJECTED",
      }).eq("id", exit_id).select("*").single();
      await audit(exit_id, uid, "stage_rejected", er, upd, comments);
      return json({ data: upd });
    }

    case "withdraw": {
      if (!isAdmin) {
        const empId = await empIdOfUser(uid);
        const { data: er } = await admin().from("exit_requests").select("employee_id").eq("id", body.exit_id).maybeSingle();
        if (!er || er.employee_id !== empId) throw json({ error: "Forbidden" }, 403);
      }
      const { data: upd } = await admin().from("exit_requests").update({ status: "WITHDRAWN" }).eq("id", body.exit_id).select("*").single();
      await audit(body.exit_id, uid, "withdrawn", null, upd);
      return json({ data: upd });
    }

    case "clearance_update": {
      if (!isAdmin) throw json({ error: "Forbidden" }, 403);
      const { id, status, notes } = body;
      const patch: any = { status, notes };
      if (status === "CLEARED") { patch.cleared_at = new Date().toISOString(); patch.cleared_by = uid; }
      const { data, error } = await admin().from("exit_clearances").update(patch).eq("id", id).select("*").single();
      if (error) throw json({ error: error.message }, 400);
      await audit(data.exit_id, uid, "clearance_updated", null, data);
      return json({ data });
    }

    case "asset_add": {
      if (!isAdmin) throw json({ error: "Forbidden" }, 403);
      const { data, error } = await admin().from("exit_assets").insert({ ...body.payload, added_by: uid }).select("*").single();
      if (error) throw json({ error: error.message }, 400);
      return json({ data });
    }
    case "asset_update": {
      if (!isAdmin) throw json({ error: "Forbidden" }, 403);
      const { id, patch } = body;
      const { data, error } = await admin().from("exit_assets").update(patch).eq("id", id).select("*").single();
      if (error) throw json({ error: error.message }, 400);
      return json({ data });
    }
    case "asset_remove": {
      if (!isAdmin) throw json({ error: "Forbidden" }, 403);
      await admin().from("exit_assets").delete().eq("id", body.id);
      return json({ data: { ok: true } });
    }

    case "compute_fnf": {
      if (!isAdmin) throw json({ error: "Forbidden" }, 403);
      const out = await computeFnf(body.exit_id, uid);
      return json({ data: out });
    }

    case "override_fnf_line": {
      if (!isAdmin) throw json({ error: "Forbidden" }, 403);
      const { line_id, amount_paise, label } = body;
      const { data: line } = await admin().from("exit_fnf_lines").select("*").eq("id", line_id).maybeSingle();
      if (!line) throw json({ error: "Not found" }, 404);
      if (line.code === "EARNED_SALARY") throw json({ error: "Earned salary is protected under Payment of Wages Act and cannot be reduced" }, 400);
      const patch: any = {};
      if (typeof amount_paise === "number") patch.amount_paise = amount_paise;
      if (label) patch.label = label;
      const { data } = await admin().from("exit_fnf_lines").update(patch).eq("id", line_id).select("*").single();
      // recompute totals
      const { data: fnf } = await admin().from("exit_fnf").select("id,exit_id").eq("id", line.fnf_id).single();
      const { data: rows } = await admin().from("exit_fnf_lines").select("kind,amount_paise").eq("fnf_id", fnf.id);
      const earnings = (rows ?? []).filter((r: any) => r.kind === "EARNING").reduce((s: number, r: any) => s + Number(r.amount_paise), 0);
      const recoveries = (rows ?? []).filter((r: any) => r.kind === "RECOVERY").reduce((s: number, r: any) => s + Number(r.amount_paise), 0);
      await admin().from("exit_fnf").update({
        total_earnings_paise: earnings, total_recoveries_paise: recoveries, net_paise: earnings - recoveries,
      }).eq("id", fnf.id);
      await audit(fnf.exit_id, uid, "fnf_line_override", line, data);
      return json({ data });
    }

    case "approve_fnf": {
      if (!isAdmin) throw json({ error: "Forbidden" }, 403);
      const { exit_id } = body;
      const { data: fnf } = await admin().from("exit_fnf").select("*").eq("exit_id", exit_id).maybeSingle();
      if (!fnf) throw json({ error: "F&F not computed" }, 400);
      const { data: er } = await admin().from("exit_requests").select("*").eq("id", exit_id).maybeSingle();
      // Handle bond release/forfeit
      const releaseRules: string[] = await getConfig("exit.bond.release_rules", []);
      const forfeitRules: string[] = await getConfig("exit.bond.forfeit_rules", []);
      const { data: bond } = await admin().from("joining_bonds").select("*").eq("employee_id", er.employee_id).maybeSingle();
      if (bond) {
        if (releaseRules.includes(er.exit_type) && bond.status === "ACTIVE") {
          await admin().from("joining_bonds").update({
            status: "RELEASED", released_at: new Date().toISOString(),
            release_reason: `F&F approved for ${er.exit_type}`,
          }).eq("id", bond.id);
        } else if (forfeitRules.includes(er.exit_type) && bond.status === "ACTIVE") {
          await admin().from("joining_bonds").update({
            status: "FORFEITED", forfeited_at: new Date().toISOString(),
            forfeit_reason: `F&F approved for ${er.exit_type}`,
          }).eq("id", bond.id);
        }
      }
      // Experience-letter eligibility auto-set if unset
      let eligible = er.experience_letter_eligible;
      if (eligible === null) {
        const rules: Record<string, string> = await getConfig("exit.experience_letter.rules", {});
        const v = rules[er.exit_type];
        if (v === "ELIGIBLE") eligible = true;
        else if (v === "NOT_ELIGIBLE") eligible = false;
      }
      await admin().from("exit_fnf").update({
        status: "APPROVED", approved_by: uid, approved_at: new Date().toISOString(),
      }).eq("id", fnf.id);
      const { data: upd } = await admin().from("exit_requests").update({
        status: "FNF_APPROVED", experience_letter_eligible: eligible,
      }).eq("id", exit_id).select("*").single();
      await audit(exit_id, uid, "fnf_approved", fnf, upd);
      return json({ data: upd });
    }

    case "mark_paid": {
      if (!isAdmin) throw json({ error: "Forbidden" }, 403);
      const { exit_id, payment_ref } = body;
      await admin().from("exit_fnf").update({
        status: "PAID", paid_at: new Date().toISOString(), payment_ref,
      }).eq("exit_id", exit_id);
      const { data: upd } = await admin().from("exit_requests").update({
        status: "PAID", actual_lwd: new Date().toISOString().slice(0, 10),
      }).eq("id", exit_id).select("*").single();
      await audit(exit_id, uid, "paid", null, upd);
      return json({ data: upd });
    }

    case "relieve": {
      if (!isAdmin) throw json({ error: "Forbidden" }, 403);
      const { exit_id } = body;
      const { data: upd } = await admin().from("exit_requests").update({
        status: "RELIEVED", actual_lwd: body.actual_lwd ?? new Date().toISOString().slice(0, 10),
      }).eq("id", exit_id).select("*").single();
      await admin().from("employees").update({ employment_status: "SEPARATED" }).eq("id", upd.employee_id);
      await audit(exit_id, uid, "relieved", null, upd);
      return json({ data: upd });
    }

    case "set_experience_eligibility": {
      if (!isAdmin) throw json({ error: "Forbidden" }, 403);
      const { exit_id, eligible, reason } = body;
      const { data } = await admin().from("exit_requests").update({
        experience_letter_eligible: eligible, eligibility_override_reason: reason,
      }).eq("id", exit_id).select("*").single();
      await audit(exit_id, uid, "experience_eligibility_set", null, { eligible, reason });
      return json({ data });
    }

    case "generate_letter": {
      if (!isAdmin) throw json({ error: "Forbidden" }, 403);
      const { exit_id, letter_kind } = body;
      const { data: er } = await admin().from("exit_requests").select("*, employees(first_name,last_name,employee_code,designation,date_of_joining)").eq("id", exit_id).single();
      const { data: fnf } = await admin().from("exit_fnf").select("*").eq("exit_id", exit_id).maybeSingle();
      const { data: lines } = await admin().from("exit_fnf_lines").select("*").eq("fnf_id", fnf?.id ?? "00000000-0000-0000-0000-000000000000");
      const html = renderLetter(letter_kind, er, fnf, lines ?? []);
      const { data: existing } = await admin().from("exit_letters").select("version").eq("exit_id", exit_id).eq("letter_kind", letter_kind).order("version", { ascending: false }).limit(1).maybeSingle();
      const version = (existing?.version ?? 0) + 1;
      const { data } = await admin().from("exit_letters").insert({
        exit_id, letter_kind, version, html_content: html, generated_by: uid,
      }).select("*").single();
      await audit(exit_id, uid, "letter_generated", null, { letter_kind, version });
      return json({ data });
    }

    case "get_detail": {
      const { exit_id } = body;
      const [er, appr, clr, assets, fnf, letters, interview, checklist] = await Promise.all([
        admin().from("exit_requests").select("*, employees(id,first_name,last_name,employee_code,designation,date_of_joining,department_id,location_id,employment_type), gate1_approver:employees!exit_requests_gate1_approver_id_fkey(id,first_name,last_name,employee_code)").eq("id", exit_id).maybeSingle(),
        admin().from("exit_approvals").select("*").eq("exit_id", exit_id).order("decided_at"),
        admin().from("exit_clearances").select("*").eq("exit_id", exit_id).order("dept"),
        admin().from("exit_assets").select("*").eq("exit_id", exit_id).order("created_at"),
        admin().from("exit_fnf").select("*").eq("exit_id", exit_id).maybeSingle(),
        admin().from("exit_letters").select("*").eq("exit_id", exit_id).order("generated_at", { ascending: false }),
        admin().from("exit_interviews").select("*").eq("exit_id", exit_id).maybeSingle(),
        admin().from("exit_checklist_items").select("*").eq("exit_id", exit_id).order("created_at"),
      ]);
      let lines: any[] = [];
      if (fnf.data?.id) {
        const { data } = await admin().from("exit_fnf_lines").select("*").eq("fnf_id", fnf.data.id).order("kind").order("code");
        lines = data ?? [];
      }
      // access guard
      const emp_id = (er.data as any)?.employee_id;
      const selfEmp = await empIdOfUser(uid);
      if (!isReader && !isAdmin && emp_id !== selfEmp) {
        // manager check
        const { data: mgr } = await admin().rpc("manages_employee_recursive" as any, { _manager_user: uid, _employee_id: emp_id } as any);
        if (!mgr) throw json({ error: "Forbidden" }, 403);
      }
      return json({ data: {
        exit: er.data, approvals: appr.data ?? [], clearances: clr.data ?? [],
        assets: assets.data ?? [], fnf: fnf.data, fnf_lines: lines,
        letters: letters.data ?? [], interview: interview.data,
        checklist: checklist.data ?? [],
      } });
    }

    case "list": {
      const filters = body.filters ?? {};
      const empId = await empIdOfUser(uid);
      let q = admin().from("exit_requests").select("*, employees(first_name,last_name,employee_code,designation)").order("created_at", { ascending: false });
      if (!isReader && !isAdmin) {
        // manager: subordinates + self
        const { data: subs } = await admin().rpc("get_all_subordinates" as any, { _manager_employee_id: empId } as any);
        const ids = [empId, ...(subs ?? []).map((r: any) => r.employee_id)].filter(Boolean);
        q = q.in("employee_id", ids as string[]);
      }
      if (filters.status) q = q.eq("status", filters.status);
      if (filters.exit_type) q = q.eq("exit_type", filters.exit_type);
      const { data, error } = await q;
      if (error) throw json({ error: error.message }, 400);
      return json({ data });
    }

    case "my_exit": {
      const empId = await empIdOfUser(uid);
      if (!empId) return json({ data: null });
      const { data } = await admin().from("exit_requests").select("*")
        .eq("employee_id", empId).order("created_at", { ascending: false }).limit(1).maybeSingle();
      return json({ data });
    }

    case "dashboard_hr": {
      if (!isReader) throw json({ error: "Forbidden" }, 403);
      const { data: reqs } = await admin().from("exit_requests").select("id,status,exit_type,created_at,employee_id");
      const total = reqs?.length ?? 0;
      const pending_approvals = (reqs ?? []).filter((r: any) => r.status?.startsWith("PENDING_")).length;
      const in_notice = (reqs ?? []).filter((r: any) => ["PENDING_MANAGER","PENDING_DEPT_HEAD","PENDING_HR","CLEARANCE"].includes(r.status)).length;
      const fnf_pending = (reqs ?? []).filter((r: any) => ["CLEARANCE","PENDING_PAYROLL","PENDING_FINANCE","FNF_READY"].includes(r.status)).length;
      const by_type: Record<string, number> = {};
      const by_month: Record<string, number> = {};
      (reqs ?? []).forEach((r: any) => {
        by_type[r.exit_type] = (by_type[r.exit_type] ?? 0) + 1;
        const m = (r.created_at as string).slice(0, 7);
        by_month[m] = (by_month[m] ?? 0) + 1;
      });
      const { data: fnfSum } = await admin().from("exit_fnf").select("net_paise,total_earnings_paise,total_recoveries_paise,status");
      const liability = (fnfSum ?? []).filter((f: any) => f.status !== "PAID").reduce((s: number, f: any) => s + Number(f.net_paise), 0);
      const paid = (fnfSum ?? []).filter((f: any) => f.status === "PAID").reduce((s: number, f: any) => s + Number(f.net_paise), 0);
      return json({ data: { total, pending_approvals, in_notice, fnf_pending, by_type, by_month, liability, paid } });
    }
  }
  return json({ error: `Unknown action: ${action}` }, 400);
}

// ---------- Letter renderer ----------
function inr(paise: number) { return "₹" + (paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 }); }
function fmtDate(d?: string | null) { return d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" }) : "—"; }

function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderLetter(kind: string, er: any, fnf: any, lines: any[]): string {
  const emp = er.employees ?? {};
  const nameRaw = `${emp.first_name ?? ""} ${emp.last_name ?? ""}`.trim();
  const name = esc(nameRaw);
  const empCode = esc(emp.employee_code ?? "");
  const designation = esc(emp.designation ?? "");
  const doj = esc(fmtDate(emp.date_of_joining));
  const lwd = esc(fmtDate(er.actual_lwd ?? er.requested_lwd));
  const actualLwd = esc(fmtDate(er.actual_lwd));
  const requestedLwd = esc(fmtDate(er.requested_lwd));
  const resignationDate = esc(fmtDate(er.resignation_date));
  const kindLabel = esc(kind.replace(/_/g, " "));
  const style = `<style>body{font-family:Georgia,serif;max-width:780px;margin:40px auto;padding:20px;color:#222;line-height:1.6}
  h1{font-size:22px;text-transform:uppercase;letter-spacing:1px;border-bottom:2px solid #8B1F2A;padding-bottom:8px;color:#8B1F2A}
  table{width:100%;border-collapse:collapse;margin:16px 0}
  th,td{padding:8px 10px;border-bottom:1px solid #ddd;text-align:left}
  .amt{text-align:right;font-variant-numeric:tabular-nums}
  .foot{margin-top:60px;display:flex;justify-content:space-between}</style>`;
  const header = `${style}<div>Annapoorna Mithai — Human Resources</div><h1>${kindLabel}</h1>
    <p>Date: ${esc(fmtDate(new Date().toISOString()))}</p>
    <p><strong>${name}</strong> (${empCode})<br/>${designation}</p>`;

  if (kind === "RESIGNATION_ACCEPT") return `${header}
    <p>Dear ${name},</p>
    <p>We acknowledge receipt of your resignation dated ${resignationDate}. Your last working day has been recorded as <strong>${requestedLwd}</strong>.</p>
    <p>We wish you the very best in your future endeavours.</p>
    <div class="foot"><div>Sincerely,<br/><br/>____________<br/>Human Resources</div></div>`;

  if (kind === "RELIEVING") return `${header}
    <p>This is to certify that ${name} was employed with Annapoorna Mithai from ${doj} to ${lwd}.</p>
    <p>They are relieved of all duties with effect from ${lwd} and have completed clearance formalities as per company policy.</p>
    <div class="foot"><div>____________<br/>Human Resources</div><div>____________<br/>Employee</div></div>`;

  if (kind === "EXPERIENCE") return `${header}
    <p>This is to certify that ${name} worked with Annapoorna Mithai as ${designation} from ${doj} to ${lwd}.</p>
    <p>During this tenure, we found them to be sincere, hardworking, and diligent in performing their duties.</p>
    <div class="foot"><div>____________<br/>Human Resources</div></div>`;

  if (kind === "FNF_STATEMENT" && fnf) {
    const earn = lines.filter((l) => l.kind === "EARNING");
    const rec = lines.filter((l) => l.kind === "RECOVERY");
    const rows = (rs: any[]) => rs.map((l) => `<tr><td>${esc(l.label)}</td><td class="amt">${esc(inr(l.amount_paise))}</td></tr>`).join("");
    return `${header}
      <h3>Earnings</h3><table>${rows(earn)}<tr><th>Total earnings</th><th class="amt">${esc(inr(fnf.total_earnings_paise))}</th></tr></table>
      <h3>Recoveries</h3><table>${rows(rec)}<tr><th>Total recoveries</th><th class="amt">${esc(inr(fnf.total_recoveries_paise))}</th></tr></table>
      <h3>Net ${fnf.net_paise >= 0 ? "payable" : "recoverable"}: ${esc(inr(Math.abs(fnf.net_paise)))}</h3>
      <p style="color:#8B1F2A;font-size:12px">As per Payment of Wages Act, earned salary is never forfeited. All recoveries are shown separately and required approvals have been obtained.</p>`;
  }

  if (kind === "NO_DUES") return `${header}
    <p>This is to certify that ${name} has cleared all dues with the company as of ${actualLwd}.</p>`;

  if (kind === "BOND_RELEASE") return `${header}
    <p>The joining bond executed by ${name} is hereby released. All conditions have been met.</p>`;

  if (kind === "ASSET_CLEARANCE") return `${header}
    <p>All company assets issued to ${name} have been reviewed. Recoveries (if any) have been settled through Full & Final.</p>`;

  return `${header}<p>Document.</p>`;
}

Deno.serve(async (req) => {
  try { return await handle(req); }
  catch (e) {
    if (e instanceof Response) return e;
    console.error(e);
    return json({ error: (e as Error).message ?? "Server error" }, 500);
  }
});
