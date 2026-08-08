// Public endpoint: given { code, pin } returns the synthetic email used for
// Supabase password sign-in. The PIN itself is verified by Supabase Auth on
// the subsequent signInWithPassword call.
//
// We return a uniform "Invalid employee code or PIN" error when the code is
// unknown or code-login is disabled, so attackers can't enumerate codes.
import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const GENERIC_ERR = "Invalid employee code or PIN";
const CODE_RE = /^[A-Z]{2,8}\d{1,8}$/;
const PIN_RE = /^\d{4,6}$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Server not configured" }, 500);

  let body: { code?: string; pin?: string } = {};
  try { body = (await req.json()) ?? {}; } catch { return json({ error: GENERIC_ERR }, 401); }

  const code = String(body.code ?? "").trim().toUpperCase();
  const secret = String(body.pin ?? "").trim();

  if (!CODE_RE.test(code)) return json({ error: GENERIC_ERR }, 401);
  const isPin = PIN_RE.test(secret);
  // Password mode = anything else that could be a Supabase password.
  const isPassword = !isPin && secret.length >= 6 && secret.length <= 128;
  if (!isPin && !isPassword) return json({ error: GENERIC_ERR }, 401);

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: emp, error } = await admin
    .from("employees")
    .select("id, code_login_enabled, code_login_user_id")
    .eq("employee_code", code)
    .eq("is_deleted", false)
    .maybeSingle();

  if (error) {
    console.error("[code-login-resolve] lookup failed", error.message);
    return json({ error: GENERIC_ERR }, 401);
  }
  if (!emp || !emp.code_login_enabled || !emp.code_login_user_id) {
    return json({ error: GENERIC_ERR }, 401);
  }

  return json({ email: `${code.toLowerCase()}@apm-login.local`, mode: isPin ? "pin" : "password" });
});
