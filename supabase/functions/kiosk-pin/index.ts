// Kiosk Unlock PIN — set (admin only) and verify (any signed-in user).
// PIN is stored as a SHA-256 hash in system_config (key=kiosk.unlock_pin_hash, GLOBAL).
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const PIN_KEY = "kiosk.unlock_pin_hash";
const ADMIN_ROLES = new Set(["MD", "MANAGER"]);
const KIOSK_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlText(value: string): string {
  return base64Url(new TextEncoder().encode(value));
}

async function hmacSha256(secret: string, value: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(value));
  return base64Url(new Uint8Array(signature));
}

async function createKioskSessionToken(secret: string): Promise<{ token: string; expiresAt: string }> {
  const expiresAtMs = Date.now() + KIOSK_SESSION_TTL_MS;
  const payload = base64UrlText(JSON.stringify({ typ: "face-kiosk", iat: Date.now(), exp: expiresAtMs }));
  const signature = await hmacSha256(secret, payload);
  return { token: `${payload}.${signature}`, expiresAt: new Date(expiresAtMs).toISOString() };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: "Server not configured" }, 500);

  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || typeof (body as { action?: unknown }).action !== "string") {
    return json({ error: "Invalid request" }, 400);
  }
  const action = (body as { action: string }).action;

  // status + verify are public (kiosk device has no user session)


  // Anyone signed-in can check status (UI needs it to show "no PIN set" message)
  if (action === "status") {
    const { data } = await admin
      .from("system_config")
      .select("value")
      .eq("scope", "GLOBAL")
      .eq("key", PIN_KEY)
      .maybeSingle();
    return json({ configured: !!(data?.value && typeof data.value === "string" && data.value.length > 0) });
  }

  if (action === "verify") {
    const pin = String((body as { pin?: unknown }).pin ?? "").trim();
    if (!/^\d{4,8}$/.test(pin)) return json({ ok: false, error: "PIN must be 4–8 digits" }, 400);
    const { data } = await admin
      .from("system_config")
      .select("value")
      .eq("scope", "GLOBAL")
      .eq("key", PIN_KEY)
      .maybeSingle();
    const stored = typeof data?.value === "string" ? data.value : null;
    if (!stored) return json({ ok: false, error: "Kiosk PIN not configured" }, 400);
    const hash = await sha256Hex(pin);
    if (hash !== stored) return json({ ok: false });

    const { token, expiresAt } = await createKioskSessionToken(
      Deno.env.get("KIOSK_SESSION_SECRET") ?? serviceKey,
    );
    return json({ ok: true, session_token: token, expires_at: expiresAt });
  }

  // Admin-only beyond this point — requires sign-in
  if (!token) return json({ error: "Please sign in again" }, 401);
  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: claimsData, error: claimsError } = await authClient.auth.getClaims(token);
  const userId = claimsData?.claims?.sub;
  if (claimsError || !userId) return json({ error: "Please sign in again" }, 401);

  const { data: roleRows, error: rolesError } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);

  if (rolesError) return json({ error: "Couldn't verify your access" }, 500);
  const roles = new Set((roleRows ?? []).map((r) => r.role as string));
  const isAdmin = [...roles].some((r) => ADMIN_ROLES.has(r));
  if (!isAdmin) return json({ error: "Admins only" }, 403);

  if (action === "set") {
    const pin = String((body as { pin?: unknown }).pin ?? "").trim();
    if (!/^\d{4,8}$/.test(pin)) return json({ error: "PIN must be 4–8 digits" }, 400);
    const hash = await sha256Hex(pin);
    const { error } = await admin
      .from("system_config")
      .upsert(
        { key: PIN_KEY, value: hash, scope: "GLOBAL", scope_id: null, is_active: true, created_by: userId },
        { onConflict: "key,scope,scope_id" },
      );
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  return json({ error: "Unknown action" }, 400);
});
