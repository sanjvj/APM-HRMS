// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BUCKET = "handbook";
const ADMIN_ROLES = ["MD", "MANAGER"];

const admin = () => createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const asUser = (jwt: string) =>
  createClient(SUPABASE_URL, SERVICE_KEY, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false },
  });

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

const has = (roles: string[], allow: string[]) => roles.some((r) => allow.includes(r));

async function currentEmployeeId(userId: string): Promise<string | null> {
  const { data } = await admin().from("employees").select("id")
    .or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`).maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const url = new URL(req.url);
    const action = url.searchParams.get("action") ?? (await req.clone().json().catch(() => ({}))).action;
    const auth = await requireAuth(req);
    const isAdmin = has(auth.roles, ADMIN_ROLES);
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};

    // ---- list published (any user) or all (admin)
    if (action === "list") {
      const q = admin().from("handbook_versions").select("*").order("created_at", { ascending: false });
      const { data, error } = isAdmin ? await q : await q.eq("status", "PUBLISHED");
      if (error) return json({ error: error.message }, 400);
      return json({ versions: data ?? [] });
    }

    // ---- reader: short-lived signed URL for a version's stored file
    if (action === "read_signed_url") {
      const { version_id } = body as { version_id: string };
      const { data: v, error } = await admin().from("handbook_versions").select("*").eq("id", version_id).maybeSingle();
      if (error || !v) return json({ error: "Not found" }, 404);
      if (v.status !== "PUBLISHED" && !isAdmin) return json({ error: "Forbidden" }, 403);
      const path = v.html_path ?? v.storage_path;
      const { data: signed, error: se } = await admin().storage.from(BUCKET).createSignedUrl(path, 90);
      if (se) return json({ error: se.message }, 400);
      return json({ url: signed.signedUrl, kind: v.source_kind, path });
    }

    // ---- record acknowledgement (any user)
    if (action === "record_ack") {
      const { version_id, signed_name, signature_svg } = body as any;
      if (!version_id || !signed_name?.trim()) return json({ error: "Missing fields" }, 400);
      const empId = await currentEmployeeId(auth.user.id);
      if (!empId) return json({ error: "No employee profile" }, 400);
      const { data: v } = await admin().from("handbook_versions").select("language,status").eq("id", version_id).maybeSingle();
      if (!v || v.status !== "PUBLISHED") return json({ error: "Version not available" }, 400);
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
      const ua = req.headers.get("user-agent") ?? "";
      const ipHash = ip ? await sha256(ip) : null;
      const { data, error } = await admin().from("handbook_acknowledgements").upsert({
        employee_id: empId,
        version_id,
        language: v.language,
        signed_name: signed_name.trim().slice(0, 120),
        signature_svg: (signature_svg ?? "").slice(0, 200_000),
        ip_hash: ipHash,
        user_agent: ua.slice(0, 500),
      }, { onConflict: "employee_id,version_id" }).select("*").maybeSingle();
      if (error) return json({ error: error.message }, 400);
      return json({ ack: data });
    }

    // ---- my acknowledgements
    if (action === "my_acks") {
      const empId = await currentEmployeeId(auth.user.id);
      if (!empId) return json({ acks: [] });
      const { data } = await admin().from("handbook_acknowledgements").select("*").eq("employee_id", empId);
      return json({ acks: data ?? [] });
    }

    // ==== admin-only below ====
    if (!isAdmin) return json({ error: "Forbidden" }, 403);

    // upload_init: return a signed upload URL. Frontend uploads file to storage then calls finalize.
    if (action === "upload_init") {
      const { filename, source_kind, language, version_label } = body as any;
      if (!filename || !source_kind || !language || !version_label) {
        return json({ error: "filename, source_kind, language, version_label required" }, 400);
      }
      if (!["PDF", "DOCX"].includes(source_kind)) return json({ error: "Invalid source_kind" }, 400);
      if (!["EN", "HI", "TA"].includes(language)) return json({ error: "Invalid language" }, 400);
      const safe = String(filename).replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${language}/${crypto.randomUUID()}-${safe}`;
      const { data, error } = await admin().storage.from(BUCKET).createSignedUploadUrl(path);
      if (error) return json({ error: error.message }, 400);
      return json({ path, token: data.token, url: data.signedUrl });
    }

    // finalize: after upload, create version row (DRAFT)
    if (action === "finalize") {
      const { version_label, language, source_kind, storage_path, change_summary, page_count } = body as any;
      if (!version_label || !language || !source_kind || !storage_path) return json({ error: "Missing fields" }, 400);
      const { data, error } = await admin().from("handbook_versions").insert({
        version_label,
        language,
        source_kind,
        storage_path,
        change_summary: change_summary ?? null,
        page_count: page_count ?? null,
        status: "DRAFT",
        created_by: auth.user.id,
      }).select("*").maybeSingle();
      if (error) return json({ error: error.message }, 400);
      return json({ version: data });
    }

    // publish: sets PUBLISHED and archives any existing PUBLISHED same (label, language)
    if (action === "publish") {
      const { version_id } = body as { version_id: string };
      const { data: v } = await admin().from("handbook_versions").select("*").eq("id", version_id).maybeSingle();
      if (!v) return json({ error: "Not found" }, 404);
      await admin().from("handbook_versions").update({ status: "ARCHIVED" })
        .eq("language", v.language).eq("status", "PUBLISHED").neq("id", version_id);
      const { data, error } = await admin().from("handbook_versions")
        .update({ status: "PUBLISHED", published_at: new Date().toISOString() })
        .eq("id", version_id).select("*").maybeSingle();
      if (error) return json({ error: error.message }, 400);
      return json({ version: data });
    }

    if (action === "archive") {
      const { version_id } = body as { version_id: string };
      const { data, error } = await admin().from("handbook_versions")
        .update({ status: "ARCHIVED" }).eq("id", version_id).select("*").maybeSingle();
      if (error) return json({ error: error.message }, 400);
      return json({ version: data });
    }

    if (action === "delete_version") {
      const { version_id } = body as { version_id: string };
      const { data: v } = await admin().from("handbook_versions").select("storage_path,html_path").eq("id", version_id).maybeSingle();
      if (v?.storage_path) await admin().storage.from(BUCKET).remove([v.storage_path]).catch(() => {});
      if (v?.html_path) await admin().storage.from(BUCKET).remove([v.html_path]).catch(() => {});
      const { error } = await admin().from("handbook_versions").delete().eq("id", version_id);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    // acknowledgement report
    if (action === "ack_report") {
      const { version_id } = body as { version_id?: string };
      let query = admin().from("handbook_acknowledgements")
        .select("id,signed_at,signed_name,language,employee_id,version_id,employees(employee_code,first_name,last_name,email,department,location_id),handbook_versions(version_label,language)")
        .order("signed_at", { ascending: false });
      if (version_id) query = query.eq("version_id", version_id);
      const { data, error } = await query;
      if (error) return json({ error: error.message }, 400);

      // Also compute coverage: total active employees vs acknowledged for a version
      let coverage: any = null;
      if (version_id) {
        const { count: total } = await admin().from("employees").select("id", { count: "exact", head: true })
          .eq("is_deleted", false);
        coverage = {
          total_employees: total ?? 0,
          acknowledged: data?.length ?? 0,
        };
      }
      return json({ items: data ?? [], coverage });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: (e as Error).message ?? "Server error" }, 500);
  }
});
