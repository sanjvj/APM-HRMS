// Bootstrap the very first MD. Self-disables once any MD exists.
//
// Required headers:
//   x-bootstrap-token: <BOOTSTRAP_TOKEN secret>
// Body:
//   { full_name: string, email: string, password: string, employee_code: string }
//
// Returns:
//   201 { user_id, employee_id }     on success
//   401 invalid token
//   410 already-bootstrapped (Gone)  once a MD exists
//   400 validation error
//   500 unexpected
//
// Notes
// - Uses the service role to create the auth user and write to public.user_roles.
// - Auto-confirms the email so the first admin can log in immediately.
// - Cleans up the auth user if any subsequent step fails (best-effort rollback).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-bootstrap-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

interface BootstrapBody {
  full_name?: unknown;
  email?: unknown;
  password?: unknown;
  employee_code?: unknown;
}

function validate(body: BootstrapBody) {
  const errors: Record<string, string> = {};
  const full_name = typeof body.full_name === "string" ? body.full_name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const employee_code =
    typeof body.employee_code === "string" ? body.employee_code.trim() : "";

  if (full_name.length < 2 || full_name.length > 100) errors.full_name = "2-100 chars";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "invalid email";
  if (password.length < 12 || password.length > 128) errors.password = "12-128 chars";
  if (!/^[A-Za-z0-9_-]{2,32}$/.test(employee_code)) errors.employee_code = "2-32 alphanum/_/-";

  return { errors, full_name, email, password, employee_code };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  // 1. Token check (constant-time-ish via length compare first)
  const expected = Deno.env.get("BOOTSTRAP_TOKEN");
  const provided = req.headers.get("x-bootstrap-token");
  if (!expected || !provided || provided.length !== expected.length || provided !== expected) {
    return json({ error: "Unauthorized" }, 401);
  }

  // 2. Service-role client (bypasses RLS for atomic bootstrap)
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return json({ error: "Server not configured" }, 500);
  }
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 3. Already bootstrapped?
  const { count, error: countErr } = await admin
    .from("user_roles")
    .select("*", { head: true, count: "exact" })
    .eq("role", "MD");
  if (countErr) {
    console.error("bootstrap count check failed", countErr);
    return json({ error: "Server error" }, 500);
  }
  if ((count ?? 0) > 0) {
    return json({ error: "Already bootstrapped" }, 410);
  }

  // 4. Parse + validate
  let body: BootstrapBody;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const { errors, full_name, email, password, employee_code } = validate(body);
  if (Object.keys(errors).length > 0) {
    return json({ error: "Validation failed", fields: errors }, 400);
  }

  const [first_name, ...rest] = full_name.split(/\s+/);
  const last_name = rest.join(" ") || first_name;

  // 5. Create auth user (auto-confirm so they can sign in immediately)
  const { data: created, error: authErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name },
  });
  if (authErr || !created.user) {
    console.error("createUser failed", authErr);
    return json({ error: "Could not create login account" }, 500);
  }
  const userId = created.user.id;

  // Helper: best-effort cleanup if subsequent steps fail.
  const rollbackAuth = async () => {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) console.error("rollback deleteUser failed", error);
  };

  // 6. Insert employee row linked to that auth user
  const { data: emp, error: empErr } = await admin
    .from("employees")
    .insert({
      user_id: userId,
      employee_code,
      first_name,
      last_name,
      email,
      date_of_joining: new Date().toISOString().slice(0, 10),
      status: "ACTIVE",
    })
    .select("id")
    .single();
  if (empErr || !emp) {
    console.error("insert employee failed", empErr);
    await rollbackAuth();
    return json({ error: "Could not create employee record" }, 500);
  }

  // 7. The handle_new_user trigger already inserted an EMPLOYEE role.
  //    Add the MD role on top.
  const { error: roleErr } = await admin
    .from("user_roles")
    .insert({ user_id: userId, role: "MD" });
  if (roleErr) {
    console.error("insert super_admin role failed", roleErr);
    // Try to clean up employee + auth user.
    await admin.from("employees").delete().eq("id", emp.id);
    await rollbackAuth();
    return json({ error: "Could not assign MD role" }, 500);
  }

  // 8. Audit log
  const { error: auditErr } = await admin.from("audit_logs").insert({
    actor_user_id: userId,
    action: "BOOTSTRAP_MD",
    entity: "user_roles",
    entity_id: userId,
    after: { email, employee_code, role: "MD" },
  });
  if (auditErr) console.error("audit insert failed", auditErr);

  return json({ user_id: userId, employee_id: emp.id }, 201);
});
