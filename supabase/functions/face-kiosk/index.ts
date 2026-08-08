// Public kiosk endpoint for face recognition attendance.
// No JWT required — used by the always-on entrance kiosk.
// Uses service role to read descriptors and write punches.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders as baseCorsHeaders } from "npm:@supabase/supabase-js@2/cors";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const KIOSK_DEVICE_KEY = Deno.env.get("KIOSK_DEVICE_KEY") ?? "";
const KIOSK_SESSION_SECRET = Deno.env.get("KIOSK_SESSION_SECRET") ?? SERVICE_ROLE;

const corsHeaders = {
  ...baseCorsHeaders,
  "Access-Control-Allow-Headers":
    (baseCorsHeaders as Record<string, string>)["Access-Control-Allow-Headers"]
      ? `${(baseCorsHeaders as Record<string, string>)["Access-Control-Allow-Headers"]}, x-kiosk-session, x-kiosk-key, x-device-key`
      : "authorization, x-client-info, apikey, content-type, x-kiosk-session, x-kiosk-key, x-device-key",
};

const admin = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function isAuthorizedKiosk(req: Request): boolean {
  if (!KIOSK_DEVICE_KEY) return false;
  const url = new URL(req.url);
  const provided =
    req.headers.get("x-kiosk-key") ??
    req.headers.get("x-device-key") ??
    url.searchParams.get("key") ??
    "";
  if (provided.length !== KIOSK_DEVICE_KEY.length) return false;
  // constant-time compare
  let diff = 0;
  for (let i = 0; i < provided.length; i++) {
    diff |= provided.charCodeAt(i) ^ KIOSK_DEVICE_KEY.charCodeAt(i);
  }
  return diff === 0;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function parseBase64UrlJson(part: string): Record<string, unknown> | null {
  try {
    const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(padded), (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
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

async function isAuthorizedKioskSession(req: Request): Promise<boolean> {
  const token = req.headers.get("x-kiosk-session") ?? "";
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  const expected = await hmacSha256(KIOSK_SESSION_SECRET, payload);
  if (!timingSafeEqual(signature, expected)) return false;
  const claims = parseBase64UrlJson(payload);
  return claims?.typ === "face-kiosk" && typeof claims.exp === "number" && Date.now() < claims.exp;
}

const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

async function authorizedUserId(req: Request): Promise<string | null> {
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!/^Bearer\s+/i.test(authHeader)) return null;
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  try {
    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await userClient.auth.getUser(token);
    if (error || !data?.user?.id) return null;
    return data.user.id;
  } catch (e) {
    console.error("face-kiosk authorizedUserId error", e);
    return null;
  }
}

const ADMIN_ROLES = ["MD", "HR"];

async function isAdminUser(userId: string): Promise<boolean> {
  const { data, error } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  if (error) return false;
  return (data ?? []).some((r: { role: string }) => ADMIN_ROLES.includes(r.role));
}


function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1500);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
      { signal: ctrl.signal, headers: { "User-Agent": "apm-hrms-kiosk" } },
    );
    clearTimeout(t);
    if (!res.ok) return null;
    const j = await res.json();
    return (j?.display_name as string | undefined) ?? null;
  } catch {
    return null;
  }
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/^data:image\/\w+;base64,/, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function signedUrl(bucket: string, path: string | null | undefined) {
  if (!path) return null;
  const { data } = await admin.storage.from(bucket).createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const isKiosk = isAuthorizedKiosk(req) || (await isAuthorizedKioskSession(req));
  const userId = isKiosk ? null : await authorizedUserId(req);
  if (!isKiosk && !userId) {
    return json({ error: "Unauthorized" }, 401);
  }

  const url = new URL(req.url);
  const action = url.searchParams.get("action") ?? (req.method === "POST" ? "punch" : "descriptors");

  try {
    if (action === "descriptors") {
      // Bulk biometric templates are only for the physical kiosk device, or MD/HR admins.
      if (!isKiosk && !(await isAdminUser(userId!))) {
        return json({ error: "Forbidden" }, 403);
      }
      const { data: rows, error } = await admin
        .from("face_descriptors")
        .select(
          `id, employee_id, descriptor, photo_path,
           employees:employee_id ( id, first_name, last_name, employee_code,
             business_function:business_function_id ( name ) )`,
        );
      if (error) throw error;
      const out = await Promise.all(
        (rows ?? []).map(async (r: any) => ({
          employee_id: r.employee_id,
          descriptor: r.descriptor,
          employee_code: r.employees?.employee_code ?? null,
          full_name: [r.employees?.first_name, r.employees?.last_name].filter(Boolean).join(" "),
          department: r.employees?.business_function?.name ?? null,
          avatar_url: await signedUrl("face-photos", r.photo_path),
        })),
      );
      return json({ data: out });
    }

    if (action === "punch") {
      const body = await req.json();
      const {
        employee_id,
        confidence,
        latitude,
        longitude,
        snapshot_base64,
        device_info,
      } = body ?? {};
      if (!employee_id) return json({ error: "employee_id required" }, 400);

      // Cooldown: reject if this employee punched within the last 15 seconds.
      const COOLDOWN_MS = 15_000;
      const { data: recentRows } = await admin
        .from("face_attendance_logs")
        .select("punch_type, punched_at")
        .eq("employee_id", employee_id)
        .order("punched_at", { ascending: false })
        .limit(1);
      const recent = recentRows?.[0];
      if (recent?.punched_at) {
        const elapsed = Date.now() - new Date(recent.punched_at as string).getTime();
        if (elapsed >= 0 && elapsed < COOLDOWN_MS) {
          return json({
            data: {
              throttled: true,
              retry_after_ms: COOLDOWN_MS - elapsed,
              last_punched_at: recent.punched_at,
            },
          });
        }
      }

      // IN/OUT: last punch today
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const { data: lastRows } = await admin
        .from("face_attendance_logs")
        .select("punch_type")
        .eq("employee_id", employee_id)
        .gte("punched_at", startOfDay.toISOString())
        .order("punched_at", { ascending: false })
        .limit(1);
      const last = lastRows?.[0]?.punch_type;
      const punch_type: "IN" | "OUT" = last === "IN" ? "OUT" : "IN";

      const punched_at = new Date().toISOString();
      let snapshot_path: string | null = null;
      if (typeof snapshot_base64 === "string" && snapshot_base64.length > 0) {
        const bytes = base64ToBytes(snapshot_base64);
        const date = punched_at.slice(0, 10);
        const path = `${employee_id}/${date}/${punched_at}.jpg`;
        const { error: upErr } = await admin.storage
          .from("face-snapshots")
          .upload(path, bytes, { contentType: "image/jpeg", upsert: true });
        if (!upErr) snapshot_path = path;
      }

      const location_label = latitude != null && longitude != null
        ? await reverseGeocode(Number(latitude), Number(longitude))
        : null;

      const { error: insErr } = await admin.from("face_attendance_logs").insert({
        employee_id,
        punch_type,
        punched_at,
        latitude: latitude ?? null,
        longitude: longitude ?? null,
        location_label,
        face_snapshot_path: snapshot_path,
        confidence_score: confidence ?? null,
        device_info: device_info ?? null,
      });
      if (insErr) throw insErr;

      // Recompute first-in / last-out / worked / break minutes from ALL punches today.
      // Pairs of consecutive IN→OUT are "worked"; OUT→next-IN gaps are "breaks".
      const log_date = punched_at.slice(0, 10);
      const dayStart = new Date(`${log_date}T00:00:00`);
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);
      const { data: dayPunches } = await admin
        .from("face_attendance_logs")
        .select("punch_type, punched_at")
        .eq("employee_id", employee_id)
        .gte("punched_at", dayStart.toISOString())
        .lt("punched_at", dayEnd.toISOString())
        .order("punched_at", { ascending: true });

      let firstIn: string | null = null;
      let lastOut: string | null = null;
      let workedMs = 0;
      let breakMs = 0;
      let openInAt: number | null = null;
      let lastOutAt: number | null = null;
      for (const p of dayPunches ?? []) {
        const t = new Date(p.punched_at as string).getTime();
        if (p.punch_type === "IN") {
          if (!firstIn) firstIn = p.punched_at as string;
          if (lastOutAt != null) breakMs += Math.max(0, t - lastOutAt);
          if (openInAt == null) openInAt = t;
        } else if (p.punch_type === "OUT") {
          lastOut = p.punched_at as string;
          if (openInAt != null) {
            workedMs += Math.max(0, t - openInAt);
            openInAt = null;
          }
          lastOutAt = t;
        }
      }
      const worked_minutes = Math.floor(workedMs / 60000);
      const break_minutes = Math.floor(breakMs / 60000);

      const { data: existing } = await admin
        .from("attendance_logs")
        .select("id")
        .eq("employee_id", employee_id)
        .eq("log_date", log_date)
        .maybeSingle();
      const row = {
        status: "PRESENT" as const,
        source: "BIOMETRIC" as const,
        check_in: firstIn,
        check_out: lastOut,
        worked_minutes,
        break_minutes,
      };
      if (existing) {
        await admin.from("attendance_logs").update(row).eq("id", existing.id);
      } else {
        await admin.from("attendance_logs").insert({
          employee_id,
          log_date,
          notes: "Face recognition kiosk",
          ...row,
        });
      }


      // Look up employee summary for response
      const { data: emp } = await admin
        .from("employees")
        .select(
          `id, first_name, last_name, employee_code,
           business_function:business_function_id ( name )`,
        )
        .eq("id", employee_id)
        .maybeSingle();
      const { data: desc } = await admin
        .from("face_descriptors")
        .select("photo_path")
        .eq("employee_id", employee_id)
        .maybeSingle();
      const avatar = await signedUrl("face-photos", desc?.photo_path);

      return json({
        data: {
          punch_type,
          punched_at,
          location_label,
          employee: {
            id: employee_id,
            full_name: [emp?.first_name, emp?.last_name].filter(Boolean).join(" "),
            employee_code: emp?.employee_code ?? null,
            department: (emp as any)?.business_function?.name ?? null,
            avatar_url: avatar,
          },
        },
      });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error("face-kiosk error", e);
    return json({ error: (e as Error).message ?? "Internal error" }, 500);
  }
});
