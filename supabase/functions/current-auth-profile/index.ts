import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (!['GET', 'POST'].includes(req.method)) return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return json({ error: "Server not configured" }, 500);
  }

  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Please sign in again" }, 401);

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: claimsData, error: claimsError } = await authClient.auth.getClaims(token);
  const userId = claimsData?.claims?.sub;
  if (claimsError || !userId) return json({ error: "Please sign in again" }, 401);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  try {
    const { data: roles, error: rolesError } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .order("role", { ascending: true });
    if (rolesError) throw rolesError;

    const { data: employee, error: employeeError } = await admin
      .from("employees")
      .select(
        "id, user_id, code_login_user_id, employee_code, first_name, last_name, email, phone, status, lifecycle_stage, intended_role, location_id, business_function_id, reporting_manager_id, designation, date_of_joining, date_of_birth, date_of_exit, employment_type, employee_segment, policy_type, off_preference, metadata, must_change_password, is_deleted, created_at, updated_at",
      )
      .or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`)
      .eq("is_deleted", false)
      .maybeSingle();
    if (employeeError) throw employeeError;

    return json({ roles: (roles ?? []).map((row) => row.role), employee: employee ?? null });
  } catch (error) {
    console.error("current-auth-profile failed", error);
    return json({ error: "Couldn’t load your account profile" }, 500);
  }
});