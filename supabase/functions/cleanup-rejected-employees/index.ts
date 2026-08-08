// Daily cron-invoked cleanup: hard-deletes auth users for employees whose
// rejection grace period has expired, and soft-deletes the employee row.
// Authorization: must pass the service role key as bearer (cron job uses it).
import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json({ error: "Server not configured" }, 500);

  // Auth: must match the service role key (cron sends it as bearer).
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (token !== serviceKey) return json({ error: "Forbidden" }, 403);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: dueRows, error } = await admin
    .from("employees")
    .select("id, user_id, code_login_user_id, employee_code, email")
    .eq("lifecycle_stage", "REJECTED")
    .eq("is_deleted", false)
    .lte("scheduled_deletion_at", new Date().toISOString())
    .limit(200);
  if (error) return json({ error: error.message }, 500);

  const results: Array<{ id: string; ok: boolean; error?: string }> = [];
  for (const emp of dueRows ?? []) {
    try {
      const userIds = [emp.user_id, emp.code_login_user_id].filter(
        (v): v is string => typeof v === "string" && v.length > 0,
      );
      for (const uid of userIds) {
        try {
          await admin.from("user_roles").delete().eq("user_id", uid);
        } catch (_) { /* ignore */ }
        const { error: delErr } = await admin.auth.admin.deleteUser(uid);
        if (delErr && !/not.*found/i.test(delErr.message)) {
          throw new Error(`auth delete failed for ${uid}: ${delErr.message}`);
        }
      }
      await admin.from("employees").update({
        is_deleted: true,
        user_id: null,
        code_login_user_id: null,
      }).eq("id", emp.id);
      await admin.from("audit_logs").insert({
        actor_user_id: null,
        action: "employees.auto_delete_rejected",
        entity: "employees",
        entity_id: emp.id,
        after: { employee_code: emp.employee_code, email: emp.email },
      });
      results.push({ id: emp.id, ok: true });
    } catch (e) {
      results.push({ id: emp.id, ok: false, error: (e as Error).message });
    }
  }
  return json({ data: { processed: results.length, results } });
});
