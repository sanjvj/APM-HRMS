// Pre-signup guard: returns whether the email is allowed to create an account.
// An email is allowed when EITHER:
//   - it matches an unlinked, non-deleted employees row (case-insensitive), OR
//   - it is in the public.signup_overrides allow-list.
// Public endpoint (verify_jwt=false) — only reads minimal allow-list info.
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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json({ error: "Server not configured" }, 500);

  let body: { email?: string } = {};
  try {
    body = (await req.json()) ?? {};
  } catch {
    return json({ allowed: false, reason: "Invalid request" }, 400);
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  if (!email || !EMAIL_RE.test(email) || email.length > 254) {
    return json({ allowed: false, reason: "Please enter a valid email address." });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 1. Check the override allow-list.
  const { data: override, error: overrideErr } = await admin
    .from("signup_overrides")
    .select("email")
    .eq("email", email)
    .maybeSingle();
  if (overrideErr) {
    console.error("[signup-guard] override lookup failed", overrideErr.message);
    return json({ allowed: false, reason: "We couldn't verify your email. Please try again." }, 500);
  }
  if (override) return json({ allowed: true });

  // 2. Match an unlinked, non-deleted employee row by lower(email).
  const { data: employee, error: empErr } = await admin
    .from("employees")
    .select("id")
    .eq("is_deleted", false)
    .is("user_id", null)
    .ilike("email", email)
    .maybeSingle();
  if (empErr) {
    console.error("[signup-guard] employee lookup failed", empErr.message);
    return json({ allowed: false, reason: "We couldn't verify your email. Please try again." }, 500);
  }

  if (employee) return json({ allowed: true });

  return json({
    allowed: false,
    reason:
      "This email isn't approved by HR. Please contact HR to be added to the employee directory before signing up.",
  });
});
