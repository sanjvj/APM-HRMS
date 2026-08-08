// Weekly-off work request approval workflow.
// Actions: request | list | decide | cancel
import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MD_ROLE = "MD";
const APPROVER_ROLES = new Set(["MD", "MANAGER", "LEADER"]);
const RETRO_ROLES = new Set(["MD", "LEADER"]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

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
  const isMD = roles.has(MD_ROLE);
  const canApprove = [...roles].some((r) => APPROVER_ROLES.has(r));
  const canApproveRetro = [...roles].some((r) => RETRO_ROLES.has(r));
  const hasSubtree = roles.has("MANAGER") || roles.has("LEADER") || roles.has("SUPERVISOR");


  const { data: meEmp } = await admin
    .from("employees")
    .select("id, first_name, last_name")
    .or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`)
    .maybeSingle();
  const myEmployeeId = (meEmp?.id as string | undefined) ?? null;

  const body = await req.json().catch(() => null);
  if (!isObject(body) || typeof body.action !== "string") return json({ error: "Invalid request" }, 400);

  async function isMySubordinate(employeeId: string): Promise<boolean> {
    if (!myEmployeeId) return false;
    const { data } = await admin.rpc("get_all_subordinates", { _manager_employee_id: myEmployeeId });
    return ((data ?? []) as Array<{ employee_id: string }>).some((s) => s.employee_id === employeeId);
  }

  try {
    switch (body.action) {
      case "request": {
        if (!myEmployeeId) return json({ error: "Employee record not found" }, 403);
        const work_date = String(body.work_date ?? "");
        const reason = typeof body.reason === "string" ? body.reason.trim() : null;
        const preApproved = body.pre_approved !== false; // employee ticks the "pre-approval" toggle
        if (!DATE_RE.test(work_date)) return json({ error: "work_date must be YYYY-MM-DD" }, 400);

        const { data, error } = await admin
          .from("weekoff_work_requests")
          .insert({
            employee_id: myEmployeeId,
            work_date,
            reason,
            status: "PENDING",
            pre_approved: preApproved,
          })
          .select("*")
          .single();
        if (error) {
          if (error.code === "23505") return json({ error: "Request already exists for this date" }, 409);
          throw error;
        }
        return json({ data });
      }


      case "list": {
        const scope = String(body.scope ?? "mine"); // "mine" | "team" | "all"
        const status = typeof body.status === "string" ? body.status : null;

        let q = admin
          .from("weekoff_work_requests")
          .select("*, employees:employees!weekoff_work_requests_employee_id_fkey(id, first_name, last_name, employee_code)")
          .order("work_date", { ascending: false });

        if (scope === "all") {
          if (!isMD && !roles.has("HR")) return json({ error: "Forbidden" }, 403);
        } else if (scope === "team") {
          if (!hasSubtree && !isMD) return json({ error: "Forbidden" }, 403);
          if (!isMD && myEmployeeId) {
            const { data: subs } = await admin.rpc("get_all_subordinates", { _manager_employee_id: myEmployeeId });
            const ids = ((subs ?? []) as Array<{ employee_id: string }>).map((s) => s.employee_id);
            if (ids.length === 0) return json({ data: [] });
            q = q.in("employee_id", ids);
          }
        } else {

          if (!myEmployeeId) return json({ data: [] });
          q = q.eq("employee_id", myEmployeeId);
        }
        if (status) q = q.eq("status", status);

        const { data, error } = await q.limit(500);
        if (error) throw error;
        return json({ data });
      }

      case "decide": {
        const id = String(body.id ?? "");
        const decision = String(body.decision ?? "");
        const note = typeof body.decision_note === "string" ? body.decision_note.trim() : null;
        if (!UUID_RE.test(id)) return json({ error: "id required" }, 400);
        if (decision !== "APPROVED" && decision !== "REJECTED") {
          return json({ error: "decision must be APPROVED or REJECTED" }, 400);
        }

        const { data: existing } = await admin
          .from("weekoff_work_requests")
          .select("id, employee_id, work_date, status")
          .eq("id", id)
          .maybeSingle();
        if (!existing) return json({ error: "Request not found" }, 404);
        if (existing.status !== "PENDING") return json({ error: `Already ${existing.status}` }, 409);

        // Retro = decision made on/after the work date. MD may override anything.
        const today = new Date().toISOString().slice(0, 10);
        const isRetro = today > (existing.work_date as string);

        if (!isMD) {
          if (!canApprove) return json({ error: "Only manager, leader, or MD can decide" }, 403);
          if (!(await isMySubordinate(existing.employee_id))) return json({ error: "Not your subordinate" }, 403);
          if (isRetro && !canApproveRetro) {
            return json({ error: "Retroactive OT approval requires Leader or MD sign-off." }, 403);
          }
        }

        const nowIso = new Date().toISOString();
        // Trigger stamps approval_type automatically on APPROVED transitions.
        const { data: updated, error: upErr } = await admin
          .from("weekoff_work_requests")
          .update({
            status: decision,
            decision_note: note,
            decided_at: nowIso,
            manager_id: myEmployeeId,
          })
          .eq("id", id)
          .select("*")
          .single();
        if (upErr) throw upErr;

        if (decision === "APPROVED") {
          // Mark attendance so operations see the day as worked-on-weekly-off.
          await admin
            .from("attendance_logs")
            .upsert(
              {
                employee_id: existing.employee_id,
                log_date: existing.work_date,
                status: "PRESENT",
                source: "MANUAL",
                notes: "Worked on Weekly Off – Approved",
                raw_payload: { weekoff_worked: true, request_id: id, approval_type: updated.approval_type },
              },
              { onConflict: "employee_id,log_date" },
            );
        }

        return json({ data: updated });
      }


      case "cancel": {
        const id = String(body.id ?? "");
        if (!UUID_RE.test(id)) return json({ error: "id required" }, 400);
        const { data: existing } = await admin
          .from("weekoff_work_requests")
          .select("id, employee_id, status")
          .eq("id", id)
          .maybeSingle();
        if (!existing) return json({ error: "Not found" }, 404);
        if (existing.employee_id !== myEmployeeId && !isMD) return json({ error: "Forbidden" }, 403);
        if (existing.status !== "PENDING") return json({ error: `Cannot cancel ${existing.status}` }, 409);

        const { data, error } = await admin
          .from("weekoff_work_requests")
          .update({ status: "CANCELLED", decided_at: new Date().toISOString() })
          .eq("id", id)
          .select("*")
          .single();
        if (error) throw error;
        return json({ data });
      }

      default:
        return json({ error: "Unknown action" }, 400);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unexpected error";
    console.error("weekoff-work-admin error:", msg);
    return json({ error: msg }, 500);
  }
});
