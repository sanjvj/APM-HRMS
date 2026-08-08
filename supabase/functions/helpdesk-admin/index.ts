// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BUCKET = "helpdesk";
const ADMIN_ROLES = ["MD", "MANAGER"];
const STAFF_ROLES = ["MD", "MANAGER", "HR", "MANAGER", "LEADER"];

const admin = () => createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const asUser = (jwt: string) =>
  createClient(SUPABASE_URL, SERVICE_KEY, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false },
  });

const json = (body: any, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

async function requireAuth(req: Request) {
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) throw json({ error: "Unauthorized" }, 401);
  const client = asUser(jwt);
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw json({ error: "Unauthorized" }, 401);
  const { data: roles } = await admin().from("user_roles").select("role").eq("user_id", data.user.id);
  return { user: data.user, roles: (roles ?? []).map((r) => r.role as string), jwt };
}
const has = (roles: string[], allow: string[]) => roles.some((r) => allow.includes(r));

async function currentEmployee(userId: string) {
  // Explicit column list — never select("*") on employees, which would leak
  // pin_encrypted / login_password_encrypted.
  const { data } = await admin().from("employees")
    .select("id, user_id, code_login_user_id, employee_code, first_name, last_name, email, designation, location_id, business_function_id, reporting_manager_id, intended_role, status")
    .or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`).maybeSingle();
  return data;
}

async function logEvent(ticket_id: string, actor: string | null, type: string, extra: Partial<{ from_value: string; to_value: string; note: string }> = {}) {
  await admin().from("helpdesk_events").insert({ ticket_id, actor_user_id: actor, event_type: type, ...extra });
}

async function notify(user_id: string | null, title: string, body: string, ticket_id: string) {
  if (!user_id) return;
  await admin().from("notifications").insert({
    recipient_user_id: user_id,
    title,
    body,
    category: "HELPDESK",
    link: `/helpdesk/ticket/${ticket_id}`,
  });
}

async function findHrApprover(): Promise<string | null> {
  const { data } = await admin().from("user_roles").select("user_id").in("role", ["MANAGER", "MD"]).limit(1);
  return (data?.[0]?.user_id as string | undefined) ?? null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const auth = await requireAuth(req);
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const action = body.action as string;
    const isAdmin = has(auth.roles, ADMIN_ROLES);
    const isStaff = has(auth.roles, STAFF_ROLES);
    const me = await currentEmployee(auth.user.id);

    // ---------- CATEGORIES ----------
    if (action === "list_categories") {
      const { data, error } = await admin().from("helpdesk_categories")
        .select("*").order("sort_order").order("name");
      if (error) return json({ error: error.message }, 400);
      return json({ categories: data ?? [] });
    }
    if (action === "save_category") {
      if (!isAdmin) return json({ error: "Forbidden" }, 403);
      const c = body.category;
      const q = c.id
        ? admin().from("helpdesk_categories").update(c).eq("id", c.id).select().maybeSingle()
        : admin().from("helpdesk_categories").insert(c).select().maybeSingle();
      const { data, error } = await q;
      if (error) return json({ error: error.message }, 400);
      return json({ category: data });
    }

    // ---------- STATUSES / SLA ----------
    if (action === "list_statuses") {
      const [s, sla] = await Promise.all([
        admin().from("helpdesk_statuses").select("*").order("sort_order"),
        admin().from("helpdesk_sla_policies").select("*"),
      ]);
      return json({ statuses: s.data ?? [], sla: sla.data ?? [] });
    }
    if (action === "save_sla") {
      if (!isAdmin) return json({ error: "Forbidden" }, 403);
      const { data, error } = await admin().from("helpdesk_sla_policies").upsert(body.sla).select();
      if (error) return json({ error: error.message }, 400);
      return json({ sla: data });
    }

    // ---------- CREATE TICKET ----------
    if (action === "create_ticket") {
      if (!me) return json({ error: "Employee profile required" }, 400);
      const { subject, description, category_id, subcategory_id, priority = "MEDIUM", branch_location_id } = body;
      if (!subject || !category_id) return json({ error: "Subject and category are required" }, 400);

      const catId = subcategory_id ?? category_id;
      const { data: cat } = await admin().from("helpdesk_categories").select("*").eq("id", catId).maybeSingle();
      if (!cat) return json({ error: "Invalid category" }, 400);
      const { data: sla } = await admin().from("helpdesk_sla_policies").select("*").eq("priority", priority).maybeSingle();
      const respMin = sla?.response_min ?? cat.sla_response_min;
      const resMin = sla?.resolution_min ?? cat.sla_resolution_min;
      const now = new Date();
      const respBy = new Date(now.getTime() + respMin * 60_000).toISOString();
      const resBy = new Date(now.getTime() + resMin * 60_000).toISOString();

      // Route: reporting manager if exit; else HR/admin fallback
      let assignee: string | null = null;
      let assignedDept = cat.department ?? null;
      if (cat.is_exit_category && me.reporting_manager_id) {
        const { data: mgr } = await admin().from("employees").select("user_id").eq("id", me.reporting_manager_id).maybeSingle();
        assignee = mgr?.user_id ?? null;
      }
      if (!assignee) assignee = await findHrApprover();

      const { data: t, error } = await admin().from("helpdesk_tickets").insert({
        raised_by_employee_id: me.id,
        subject,
        description,
        category: "OTHER" as any, // legacy enum column, keep valid value
        category_id,
        subcategory_id,
        priority,
        status: "OPEN" as any,
        status_code: "OPEN",
        branch_location_id: branch_location_id ?? me.location_id ?? null,
        assigned_to_user_id: assignee,
        assigned_department: assignedDept,
        sla_first_response_by: respBy,
        sla_resolution_by: resBy,
        is_exit_ticket: cat.is_exit_category,
        created_by: auth.user.id,
      }).select().maybeSingle();
      if (error || !t) return json({ error: error?.message ?? "Insert failed" }, 400);

      await logEvent(t.id, auth.user.id, "CREATED", { note: `Priority ${priority}` });

      // Two-gate approvals if exit / requires_two_gate
      if (cat.requires_two_gate) {
        const mgrUser = assignee;
        const hrUser = await findHrApprover();
        await admin().from("helpdesk_approvals").insert([
          { ticket_id: t.id, gate: "MANAGER", sort_order: 1, approver_user_id: mgrUser },
          { ticket_id: t.id, gate: "HR", sort_order: 2, approver_user_id: hrUser },
        ]);
        await admin().from("helpdesk_tickets").update({ status_code: "WAITING_MANAGER" }).eq("id", t.id);
        await logEvent(t.id, auth.user.id, "APPROVAL_REQUESTED", { note: "Manager + HR approvals required" });
        await notify(mgrUser, "Approval needed", `${t.ticket_code}: ${subject}`, t.id);
      } else if (assignee) {
        await admin().from("helpdesk_tickets").update({ status_code: "ASSIGNED" }).eq("id", t.id);
        await notify(assignee, "New ticket assigned", `${t.ticket_code}: ${subject}`, t.id);
      }
      return json({ ticket: t });
    }

    // ---------- LIST TICKETS ----------
    if (action === "list_tickets") {
      const { scope = "mine", filters = {} } = body;
      let q = admin().from("helpdesk_tickets")
        .select("*, employees:raised_by_employee_id(id, first_name, last_name, employee_code), category:category_id(name, department)")
        .order("created_at", { ascending: false }).limit(500);

      if (scope === "mine" || !isStaff) {
        if (!me) return json({ tickets: [] });
        q = q.eq("raised_by_employee_id", me.id);
      } else if (scope === "assigned") {
        q = q.eq("assigned_to_user_id", auth.user.id);
      } else if (scope === "team") {
        if (!me) return json({ tickets: [] });
        const { data: subs } = await admin().rpc("get_all_subordinates", { _manager_employee_id: me.id });
        const ids = (subs ?? []).map((s: any) => s.employee_id);
        ids.push(me.id);
        q = q.in("raised_by_employee_id", ids);
      } // else 'all' for staff

      if (filters.status) q = q.eq("status_code", filters.status);
      if (filters.priority) q = q.eq("priority", filters.priority);
      if (filters.category_id) q = q.eq("category_id", filters.category_id);
      if (filters.search) q = q.ilike("subject", `%${filters.search}%`);

      const { data, error } = await q;
      if (error) return json({ error: error.message }, 400);
      const tickets = (data ?? []).map((r: any) => ({
        ...r,
        employees: r.employees ? { ...r.employees, full_name: [r.employees.first_name, r.employees.last_name].filter(Boolean).join(" ") } : null,
      }));
      return json({ tickets });
    }

    // ---------- GET TICKET ----------
    if (action === "get_ticket") {
      const { id } = body;
      const { data: t } = await admin().from("helpdesk_tickets")
        .select("*, employees:raised_by_employee_id(id, first_name, last_name, employee_code, user_id, location_id), category:category_id(name, department, requires_two_gate, is_exit_category)")
        .eq("id", id).maybeSingle();
      if (!t) return json({ error: "Not found" }, 404);
      // permission check
      const isRequester = t.employees?.user_id === auth.user.id;
      const isAssignee = t.assigned_to_user_id === auth.user.id;
      let allowed = isRequester || isAssignee || isStaff;
      if (!allowed && me) {
        const { data: subs } = await admin().rpc("get_all_subordinates", { _manager_employee_id: me.id });
        allowed = (subs ?? []).some((s: any) => s.employee_id === t.raised_by_employee_id);
      }
      if (!allowed) return json({ error: "Forbidden" }, 403);

      let comments: any[] = [];
      const cq = await admin().from("helpdesk_comments").select("*").eq("ticket_id", id).order("created_at");
      comments = cq.data ?? [];
      if (!isStaff && !isAssignee) comments = comments.filter((c) => !c.is_internal);

      const [attachments, events, approvals, rating] = await Promise.all([
        admin().from("helpdesk_attachments").select("*").eq("ticket_id", id).order("created_at"),
        admin().from("helpdesk_events").select("*").eq("ticket_id", id).order("created_at"),
        admin().from("helpdesk_approvals").select("*").eq("ticket_id", id).order("sort_order"),
        admin().from("helpdesk_ratings").select("*").eq("ticket_id", id).maybeSingle(),
      ]);
      const ticketWithName: any = { ...t, employees: t.employees ? { ...t.employees, full_name: [t.employees.first_name, t.employees.last_name].filter(Boolean).join(" ") } : null };
      return json({
        ticket: ticketWithName,
        comments,
        attachments: attachments.data ?? [],
        events: events.data ?? [],
        approvals: approvals.data ?? [],
        rating: rating.data ?? null,
      });
    }

    // ---------- ADD COMMENT ----------
    if (action === "add_comment") {
      const { ticket_id, body: text, is_internal = false } = body;
      if (!text?.trim()) return json({ error: "Comment cannot be empty" }, 400);
      if (is_internal && !isStaff) return json({ error: "Only staff can add internal notes" }, 403);
      const { data: t } = await admin().from("helpdesk_tickets").select("*").eq("id", ticket_id).maybeSingle();
      if (!t) return json({ error: "Not found" }, 404);

      await admin().from("helpdesk_comments").insert({
        ticket_id, author_user_id: auth.user.id, body: text, is_internal,
      });
      const updates: any = {};
      if (!t.first_response_at && isStaff && !is_internal) updates.first_response_at = new Date().toISOString();
      if (Object.keys(updates).length) await admin().from("helpdesk_tickets").update(updates).eq("id", ticket_id);
      await logEvent(ticket_id, auth.user.id, is_internal ? "INTERNAL_NOTE" : "COMMENT", { note: text.slice(0, 200) });

      // Notify counterparties
      const { data: emp } = await admin().from("employees").select("user_id").eq("id", t.raised_by_employee_id).maybeSingle();
      const notifTargets = new Set<string>();
      if (emp?.user_id && emp.user_id !== auth.user.id && !is_internal) notifTargets.add(emp.user_id);
      if (t.assigned_to_user_id && t.assigned_to_user_id !== auth.user.id) notifTargets.add(t.assigned_to_user_id);
      for (const u of notifTargets) await notify(u, "New reply", `${t.ticket_code}: ${text.slice(0, 80)}`, ticket_id);
      return json({ ok: true });
    }

    // ---------- ATTACH ----------
    if (action === "attach_sign") {
      const { ticket_id, filename, mime, size_bytes } = body;
      const path = `${auth.user.id}/${ticket_id}/${Date.now()}-${filename}`;
      const { data, error } = await admin().storage.from(BUCKET).createSignedUploadUrl(path);
      if (error) return json({ error: error.message }, 400);
      return json({ url: data.signedUrl, path, token: data.token, filename, mime, size_bytes });
    }
    if (action === "attach_finalize") {
      const { ticket_id, path, filename, mime, size_bytes, is_internal = false } = body;
      const { data, error } = await admin().from("helpdesk_attachments").insert({
        ticket_id, storage_path: path, filename, mime, size_bytes,
        uploaded_by: auth.user.id, is_internal,
      }).select().maybeSingle();
      if (error) return json({ error: error.message }, 400);
      await logEvent(ticket_id, auth.user.id, "ATTACHMENT", { note: filename });
      return json({ attachment: data });
    }
    if (action === "attach_signed_url") {
      const { path } = body;
      const { data, error } = await admin().storage.from(BUCKET).createSignedUrl(path, 90);
      if (error) return json({ error: error.message }, 400);
      return json({ url: data.signedUrl });
    }

    // ---------- ASSIGN ----------
    if (action === "assign") {
      if (!isStaff) return json({ error: "Forbidden" }, 403);
      const { ticket_id, assignee_user_id, department } = body;
      const { data: prev } = await admin().from("helpdesk_tickets").select("*").eq("id", ticket_id).maybeSingle();
      if (!prev) return json({ error: "Not found" }, 404);
      await admin().from("helpdesk_tickets").update({
        assigned_to_user_id: assignee_user_id ?? null,
        assigned_department: department ?? prev.assigned_department,
        status_code: prev.status_code === "OPEN" ? "ASSIGNED" : prev.status_code,
      }).eq("id", ticket_id);
      await logEvent(ticket_id, auth.user.id, "ASSIGNED", { from_value: prev.assigned_to_user_id ?? "", to_value: assignee_user_id ?? "" });
      if (assignee_user_id) await notify(assignee_user_id, "Ticket assigned to you", `${prev.ticket_code}: ${prev.subject}`, ticket_id);
      return json({ ok: true });
    }

    // ---------- CHANGE STATUS ----------
    if (action === "change_status") {
      const { ticket_id, to_status, note } = body;
      const { data: t } = await admin().from("helpdesk_tickets").select("*").eq("id", ticket_id).maybeSingle();
      if (!t) return json({ error: "Not found" }, 404);
      const isRequester = me && me.id === t.raised_by_employee_id;
      if (!isStaff && !(isRequester && ["CANCELLED", "REOPENED"].includes(to_status))) {
        return json({ error: "Forbidden" }, 403);
      }
      // Two-gate: block CLOSED unless both approvals APPROVED
      if (to_status === "CLOSED" && t.is_exit_ticket) {
        const { data: aps } = await admin().from("helpdesk_approvals").select("*").eq("ticket_id", ticket_id);
        const okMgr = aps?.find((a) => a.gate === "MANAGER")?.status === "APPROVED";
        const okHr = aps?.find((a) => a.gate === "HR")?.status === "APPROVED";
        if (!okMgr || !okHr) return json({ error: "Both Manager and HR approvals are required before closing an exit ticket." }, 400);
      }
      const patch: any = { status_code: to_status };
      if (to_status === "RESOLVED") patch.resolved_at = new Date().toISOString();
      if (to_status === "CLOSED") patch.closed_at = new Date().toISOString();
      if (to_status === "REOPENED") { patch.reopened_count = (t.reopened_count ?? 0) + 1; patch.resolved_at = null; patch.closed_at = null; }
      await admin().from("helpdesk_tickets").update(patch).eq("id", ticket_id);
      await logEvent(ticket_id, auth.user.id, to_status === "REOPENED" ? "REOPENED" : "STATUS_CHANGED", { from_value: t.status_code, to_value: to_status, note });
      const { data: emp } = await admin().from("employees").select("user_id").eq("id", t.raised_by_employee_id).maybeSingle();
      if (emp?.user_id && emp.user_id !== auth.user.id) await notify(emp.user_id, `Ticket ${to_status.toLowerCase()}`, `${t.ticket_code}: ${t.subject}`, ticket_id);
      return json({ ok: true });
    }

    // ---------- APPROVE / REJECT ----------
    if (action === "decide_approval") {
      const { approval_id, decision, remarks } = body;
      const { data: ap } = await admin().from("helpdesk_approvals").select("*").eq("id", approval_id).maybeSingle();
      if (!ap) return json({ error: "Not found" }, 404);
      if (ap.approver_user_id && ap.approver_user_id !== auth.user.id && !isAdmin) {
        return json({ error: "Not your approval" }, 403);
      }
      await admin().from("helpdesk_approvals").update({
        status: decision, remarks, decided_at: new Date().toISOString(),
        approver_user_id: ap.approver_user_id ?? auth.user.id,
      }).eq("id", approval_id);
      await logEvent(ap.ticket_id, auth.user.id, decision === "APPROVED" ? "APPROVED" : "REJECTED",
        { note: `${ap.gate}: ${remarks ?? ""}` });

      // Advance workflow
      const { data: t } = await admin().from("helpdesk_tickets").select("*").eq("id", ap.ticket_id).maybeSingle();
      if (t) {
        if (decision === "REJECTED") {
          await admin().from("helpdesk_tickets").update({ status_code: "REJECTED" }).eq("id", t.id);
          const { data: emp } = await admin().from("employees").select("user_id").eq("id", t.raised_by_employee_id).maybeSingle();
          if (emp?.user_id) await notify(emp.user_id, `Ticket rejected at ${ap.gate}`, `${t.ticket_code}: ${t.subject}`, t.id);
        } else if (ap.gate === "MANAGER") {
          const hrAp = await admin().from("helpdesk_approvals").select("*").eq("ticket_id", t.id).eq("gate", "HR").maybeSingle();
          await admin().from("helpdesk_tickets").update({ status_code: "MANAGER_APPROVED", assigned_to_user_id: hrAp.data?.approver_user_id ?? t.assigned_to_user_id }).eq("id", t.id);
          await admin().from("helpdesk_tickets").update({ status_code: "WAITING_HR" }).eq("id", t.id);
          if (hrAp.data?.approver_user_id) await notify(hrAp.data.approver_user_id, "HR approval needed", `${t.ticket_code}: ${t.subject}`, t.id);
        } else if (ap.gate === "HR") {
          await admin().from("helpdesk_tickets").update({ status_code: "HR_APPROVED" }).eq("id", t.id);
          const { data: emp } = await admin().from("employees").select("user_id").eq("id", t.raised_by_employee_id).maybeSingle();
          if (emp?.user_id) await notify(emp.user_id, "HR approved your ticket", `${t.ticket_code}: ${t.subject}`, t.id);
        }
      }
      return json({ ok: true });
    }

    // ---------- RATE ----------
    if (action === "rate_ticket") {
      const { ticket_id, score, feedback } = body;
      if (!me) return json({ error: "Employee required" }, 400);
      const { data: t } = await admin().from("helpdesk_tickets").select("*").eq("id", ticket_id).maybeSingle();
      if (!t || t.raised_by_employee_id !== me.id) return json({ error: "Not allowed" }, 403);
      await admin().from("helpdesk_ratings").upsert({ ticket_id, employee_id: me.id, score, feedback }, { onConflict: "ticket_id" });
      await admin().from("helpdesk_tickets").update({ rating: score, rating_feedback: feedback }).eq("id", ticket_id);
      await logEvent(ticket_id, auth.user.id, "RATED", { note: `Score ${score}` });
      return json({ ok: true });
    }

    // ---------- SLA SWEEP ----------
    if (action === "sla_sweep") {
      if (!isStaff) return json({ error: "Forbidden" }, 403);
      const now = new Date().toISOString();
      const { data: tickets } = await admin().from("helpdesk_tickets")
        .select("id, sla_resolution_by, sla_breached, escalation_level, assigned_to_user_id, subject, ticket_code, status_code")
        .in("status_code", ["OPEN", "ASSIGNED", "IN_PROGRESS", "WAITING_MANAGER", "WAITING_HR", "ESCALATED"]);
      let breached = 0, escalated = 0;
      for (const t of tickets ?? []) {
        if (t.sla_resolution_by && t.sla_resolution_by < now) {
          if (!t.sla_breached) {
            await admin().from("helpdesk_tickets").update({ sla_breached: true }).eq("id", t.id);
            await logEvent(t.id, null, "SLA_BREACHED", { note: "Resolution SLA breached" });
            breached++;
          }
          if ((t.escalation_level ?? 0) < 3) {
            await admin().from("helpdesk_tickets").update({
              escalation_level: (t.escalation_level ?? 0) + 1,
              escalated_at: now,
              status_code: "ESCALATED",
            }).eq("id", t.id);
            await logEvent(t.id, null, "ESCALATED", { note: `Level ${(t.escalation_level ?? 0) + 1}` });
            if (t.assigned_to_user_id) await notify(t.assigned_to_user_id, "Ticket escalated", `${t.ticket_code}: ${t.subject}`, t.id);
            escalated++;
          }
        }
      }
      return json({ breached, escalated });
    }

    // ---------- REPORT ----------
    if (action === "report") {
      if (!isStaff) return json({ error: "Forbidden" }, 403);
      const { data } = await admin().from("helpdesk_tickets")
        .select("ticket_code, subject, priority, status_code, category:category_id(name, department), sla_breached, escalation_level, first_response_at, resolved_at, closed_at, rating, created_at, employees:raised_by_employee_id(first_name, last_name, employee_code)")
        .order("created_at", { ascending: false }).limit(5000);
      const rows = (data ?? []).map((r: any) => ({
        ...r,
        employees: r.employees ? { ...r.employees, full_name: [r.employees.first_name, r.employees.last_name].filter(Boolean).join(" ") } : null,
      }));
      return json({ rows });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e: any) {
    if (e instanceof Response) return e;
    return json({ error: e?.message ?? "Unexpected error" }, 500);
  }
});
