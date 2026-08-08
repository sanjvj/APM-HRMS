// Onboarding Portal — single endpoint, action-routed.
// All onboarding business rules live here so frontend cannot bypass.
import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ADMIN_ROLES = new Set(["MD", "HR", "MANAGER"]);
const READ_ALL_ROLES = new Set(["MD", "MANAGER", "HR"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BUCKET = "onboarding-docs";
const VIDEO_BUCKET = "onboarding-videos";

// ----- Helpers: HMAC-signed attempt tokens (no external JWT lib) -----
function b64url(bytes: Uint8Array | ArrayBuffer): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function b64urlDecode(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}
async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}
async function signAttempt(payload: Record<string, unknown>, secret: string): Promise<string> {
  const body = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), new TextEncoder().encode(body));
  return `${body}.${b64url(sig)}`;
}
async function verifyAttempt<T = Record<string, unknown>>(token: string, secret: string): Promise<T | null> {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const ok = await crypto.subtle.verify(
    "HMAC",
    await hmacKey(secret),
    b64urlDecode(sig),
    new TextEncoder().encode(body),
  );
  if (!ok) return null;
  try {
    const obj = JSON.parse(new TextDecoder().decode(b64urlDecode(body))) as T & { exp?: number };
    if (typeof obj.exp === "number" && obj.exp < Math.floor(Date.now() / 1000)) return null;
    return obj as T;
  } catch { return null; }
}

// ----- Lovable AI Gateway calls -----
async function callGeminiJSON(messages: unknown, model = "google/gemini-2.5-flash"): Promise<unknown> {
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) throw new Error("LOVABLE_API_KEY missing");
  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": key,
      "X-Lovable-AIG-SDK": "raw",
    },
    body: JSON.stringify({
      model,
      messages,
      response_format: { type: "json_object" },
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`AI gateway ${res.status}: ${text.slice(0, 300)}`);
  }
  const data = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
  const content = data.choices?.[0]?.message?.content ?? "";
  try { return JSON.parse(content); } catch { throw new Error("AI returned non-JSON content"); }
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)));
  }
  return btoa(bin);
}

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

interface DocSpec { key: string; label: string; required?: boolean }
interface EssSpec { key: string; label: string }

async function loadConfig(admin: ReturnType<typeof createClient>) {
  const { data } = await admin
    .from("system_config")
    .select("key,value")
    .eq("scope", "GLOBAL")
    .eq("is_active", true)
    .like("key", "onboarding.%");
  const map = new Map<string, unknown>();
  for (const r of data ?? []) map.set(r.key as string, r.value);
  const docsNR = (map.get("onboarding.required_docs.NR") as DocSpec[]) ?? [];
  const docsR = (map.get("onboarding.required_docs.R") as DocSpec[]) ?? [];
  const essNR = (map.get("onboarding.essentials.NR") as EssSpec[]) ?? [];
  const essR = (map.get("onboarding.essentials.R") as EssSpec[]) ?? [];
  const passScore = Number(map.get("onboarding.quiz_pass_score") ?? 70);
  const blockMessage = String(map.get("onboarding.block_message") ?? "Complete onboarding to activate your account");
  return { docsNR, docsR, essNR, essR, passScore, blockMessage };
}

function requiredDocs(cfg: Awaited<ReturnType<typeof loadConfig>>, empType: string): DocSpec[] {
  return empType === "R" ? cfg.docsR : cfg.docsNR;
}
function essentials(cfg: Awaited<ReturnType<typeof loadConfig>>, empType: string): EssSpec[] {
  return empType === "R" ? cfg.essR : cfg.essNR;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: "Server not configured" }, 500);

  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Please sign in again" }, 401);

  const authClient = createClient(supabaseUrl, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: claims, error: ce } = await authClient.auth.getClaims(token);
  const userId = claims?.claims?.sub;
  if (ce || !userId) return json({ error: "Please sign in again" }, 401);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  const { data: roleRows } = await admin.from("user_roles").select("role").eq("user_id", userId);
  const roles = new Set((roleRows ?? []).map((r) => r.role as string));
  const canAdmin = [...roles].some((r) => ADMIN_ROLES.has(r));
  const canReadAll = [...roles].some((r) => READ_ALL_ROLES.has(r));
  const isManager = roles.has("MANAGER") || roles.has("LEADER");

  const { data: meEmp } = await admin
    .from("employees")
    .select("id, employment_type, first_name, last_name, employee_code")
    .or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`)
    .maybeSingle();
  const myEmployeeId = (meEmp?.id as string | undefined) ?? null;

  const body = await req.json().catch(() => null);
  if (!isObject(body) || typeof body.action !== "string") return json({ error: "Invalid request" }, 400);

  async function loadEmployee(empId: string) {
    const { data } = await admin
      .from("employees")
      .select("id, employment_type, first_name, last_name, employee_code, user_id, code_login_user_id, lifecycle_stage, rejection_reason_text, scheduled_deletion_at, intended_role, is_legacy_employee")
      .eq("id", empId)
      .maybeSingle();
    return data;
  }


  async function canViewEmp(empId: string) {
    if (canReadAll) return true;
    if (myEmployeeId && empId === myEmployeeId) return true;
    if (isManager && myEmployeeId) {
      const { data } = await admin.rpc("get_all_subordinates", { _manager_employee_id: myEmployeeId });
      return ((data ?? []) as Array<{ employee_id: string }>).some((s) => s.employee_id === empId);
    }
    return false;
  }

  async function ensureOnboarding(empId: string) {
    const { data: existing } = await admin.from("onboarding").select("*").eq("employee_id", empId).maybeSingle();
    if (existing) return existing;
    const { data: ins, error } = await admin
      .from("onboarding")
      .upsert({ employee_id: empId, status: "NOT_STARTED", created_by: userId }, { onConflict: "employee_id", ignoreDuplicates: false })
      .select("*").single();
    if (error) {
      // Fallback: row was created concurrently — fetch it
      const { data: again } = await admin.from("onboarding").select("*").eq("employee_id", empId).maybeSingle();
      if (again) return again;
      throw error;
    }
    return ins;
  }

  async function computeProgress(
    empId: string,
    empType: string,
    cfg: Awaited<ReturnType<typeof loadConfig>>,
    opts: { videosExempt?: boolean } = {},
  ) {
    const reqDocs = requiredDocs(cfg, empType);
    const ess = essentials(cfg, empType);

    const [docsRes, vidsRes, vpRes, essRes] = await Promise.all([
      admin.from("onboarding_documents").select("doc_key, status").eq("employee_id", empId),
      admin.from("onboarding_videos").select("id, language").eq("is_active", true),
      admin.from("onboarding_video_progress").select("video_id, passed").eq("employee_id", empId),
      admin.from("onboarding_essentials").select("item_key, issued").eq("employee_id", empId),
    ]);

    const docsByKey = new Map((docsRes.data ?? []).map((d) => [d.doc_key as string, d.status as string]));
    const totalReq = reqDocs.filter((d) => d.required !== false).length;
    const docsApproved = reqDocs.filter((d) => d.required !== false && docsByKey.get(d.key) === "APPROVED").length;
    const allDocsApproved = totalReq === 0 || docsApproved === totalReq;

    // Tamil and Hindi are independent video lists. An employee finishes
    // training by completing all videos in EITHER language. Progress shown
    // = whichever language has more passed videos.
    const passedVideoIds = new Set(
      (vpRes.data ?? []).filter((v) => v.passed).map((v) => v.video_id as string),
    );
    const perLang: Record<"ta" | "hi", { total: number; passed: number }> = {
      ta: { total: 0, passed: 0 },
      hi: { total: 0, passed: 0 },
    };
    for (const row of vidsRes.data ?? []) {
      const lang = (row.language as string) === "hi" ? "hi" : "ta";
      perLang[lang].total += 1;
      if (passedVideoIds.has(row.id as string)) perLang[lang].passed += 1;
    }
    const pickLang: "ta" | "hi" = perLang.hi.passed > perLang.ta.passed ? "hi" : "ta";
    const totalVideos = perLang[pickLang].total;
    const passedVideos = perLang[pickLang].passed;
    const videosExempt = !!opts.videosExempt;
    const anyLangComplete =
      (perLang.ta.total > 0 && perLang.ta.passed === perLang.ta.total) ||
      (perLang.hi.total > 0 && perLang.hi.passed === perLang.hi.total);
    const noVideos = perLang.ta.total === 0 && perLang.hi.total === 0;
    const allVideosPassed = videosExempt || noVideos || anyLangComplete;

    const issuedByKey = new Map((essRes.data ?? []).map((e) => [e.item_key as string, e.issued as boolean]));
    const totalEss = ess.length;
    const issuedCount = ess.filter((e) => issuedByKey.get(e.key)).length;
    const allEssIssued = totalEss === 0 || issuedCount === totalEss;

    return {
      docs: { required: totalReq, approved: docsApproved, complete: allDocsApproved },
      videos: { total: totalVideos, passed: passedVideos, complete: allVideosPassed, exempt: videosExempt },
      essentials: { total: totalEss, issued: issuedCount, complete: allEssIssued },
      ready_for_approval: allDocsApproved && allVideosPassed,
    };
  }

  try {
    if (body.action === "config") {
      const cfg = await loadConfig(admin);
      const empType = (meEmp?.employment_type as string | undefined) ?? "NR";
      return json({
        data: {
          required_docs: requiredDocs(cfg, empType),
          essentials: essentials(cfg, empType),
          pass_score: cfg.passScore,
          block_message: cfg.blockMessage,
        },
      });
    }

    // Status for current user (or specified employee, scoped). Used for gating.
    if (body.action === "status") {
      const empId = typeof body.employeeId === "string" ? body.employeeId : myEmployeeId ?? "";
      if (!empId) return json({ data: { status: "NOT_STARTED", is_approved: false, employee_id: null } });
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      if (!(await canViewEmp(empId))) return json({ error: "Not allowed" }, 403);
      const emp = await loadEmployee(empId);
      if (!emp) return json({ error: "Employee not found" }, 404);
      const cfg = await loadConfig(admin);
      const onb = await ensureOnboarding(empId);
      const isLegacy = !!(emp as { is_legacy_employee?: boolean }).is_legacy_employee;
      const videosWaived = !!(onb as { videos_waived?: boolean }).videos_waived;
      const progress = await computeProgress(empId, emp.employment_type as string, cfg, {
        videosExempt: isLegacy || videosWaived,
      });
      return json({
        data: {
          employee_id: empId,
          employee: {
            first_name: emp.first_name,
            last_name: emp.last_name,
            employee_code: emp.employee_code,
            employment_type: emp.employment_type,
            is_legacy_employee: isLegacy,
          },
          lifecycle_stage: (emp as { lifecycle_stage?: string }).lifecycle_stage ?? "ACTIVE",
          rejection_reason_text: (emp as { rejection_reason_text?: string | null }).rejection_reason_text ?? null,
          scheduled_deletion_at: (emp as { scheduled_deletion_at?: string | null }).scheduled_deletion_at ?? null,
          status: onb.status,
          approved_at: onb.approved_at,
          rejection_reason: onb.rejection_reason,
          notes: onb.notes,
          videos_waived: videosWaived,
          videos_waived_reason: (onb as { videos_waived_reason?: string | null }).videos_waived_reason ?? null,
          is_approved: onb.status === "APPROVED",
          progress,
          block_message: cfg.blockMessage,
        },
      });
    }


    // Documents list for an employee
    if (body.action === "documents_list") {
      const empId = typeof body.employeeId === "string" ? body.employeeId : myEmployeeId ?? "";
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      if (!(await canViewEmp(empId))) return json({ error: "Not allowed" }, 403);
      const { data, error } = await admin
        .from("onboarding_documents").select("*").eq("employee_id", empId).order("doc_key");
      if (error) throw error;
      return json({ data: data ?? [] });
    }

    // Self upload: client uploads to storage first, then records metadata
    if (body.action === "document_record") {
      const p = isObject(body.payload) ? body.payload : null;
      if (!p) return json({ error: "Missing payload" }, 400);
      const empId = (p.employee_id as string) || myEmployeeId || "";
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      const isSelf = empId === myEmployeeId;
      if (!isSelf && !canAdmin) return json({ error: "Not allowed" }, 403);

      const doc_key = String(p.doc_key ?? "").trim();
      const file_path = String(p.file_path ?? "").trim();
      if (!doc_key || !file_path) return json({ error: "Missing doc_key/file_path" }, 400);

      // Upsert document row → reset to PENDING since file changed
      const row = {
        employee_id: empId,
        doc_key,
        file_path,
        original_name: typeof p.original_name === "string" ? p.original_name : null,
        mime_type: typeof p.mime_type === "string" ? p.mime_type : null,
        size_bytes: typeof p.size_bytes === "number" ? p.size_bytes : null,
        status: "PENDING",
        reviewer_id: null,
        review_comment: null,
        reviewed_at: null,
        uploaded_at: new Date().toISOString(),
        created_by: userId,
      };
      const { data, error } = await admin
        .from("onboarding_documents")
        .upsert(row, { onConflict: "employee_id,doc_key" })
        .select("*").single();
      if (error) throw error;

      // Bump onboarding to IN_PROGRESS
      await admin.from("onboarding")
        .update({ status: "IN_PROGRESS" })
        .eq("employee_id", empId).eq("status", "NOT_STARTED");

      return json({ data });
    }

    // Self upload via edge function (bypasses storage RLS).
    // Accepts file as base64 string. Stores under <auth user id>/<doc_key>/<filename>.
    // On replace, the previous storage object is deleted to avoid orphans.
    if (body.action === "document_upload") {
      const p = isObject(body.payload) ? body.payload : null;
      if (!p) return json({ error: "Missing payload" }, 400);
      const empId = (p.employee_id as string) || myEmployeeId || "";
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      const isSelf = empId === myEmployeeId;
      if (!isSelf && !canAdmin) return json({ error: "Not allowed" }, 403);

      const doc_key = String(p.doc_key ?? "").trim();
      const file_b64 = String(p.file_b64 ?? "");
      const original_name = String(p.original_name ?? "file");
      const mime_type = typeof p.mime_type === "string" ? p.mime_type : "application/octet-stream";
      if (!doc_key || !file_b64) return json({ error: "Missing doc_key/file" }, 400);

      // Allow-list of accepted document mime types
      const ALLOWED_MIMES = new Set([
        "application/pdf",
        "image/png",
        "image/jpeg",
        "image/jpg",
        "image/webp",
      ]);
      if (!ALLOWED_MIMES.has(mime_type)) {
        return json({ error: "Unsupported file type. Upload a PDF, PNG, JPG, or WEBP." }, 400);
      }

      // Decode base64 → bytes
      let bytes: Uint8Array;
      try {
        const bin = atob(file_b64);
        bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      } catch {
        return json({ error: "Invalid file encoding" }, 400);
      }
      // 20MB cap
      if (bytes.byteLength > 20 * 1024 * 1024) return json({ error: "File too large (max 20MB)" }, 400);

      // Look up the existing row so we can clean up the old storage object after replace.
      const { data: prior } = await admin
        .from("onboarding_documents")
        .select("file_path,status")
        .eq("employee_id", empId)
        .eq("doc_key", doc_key)
        .maybeSingle();
      if (prior?.status === "APPROVED" && !canAdmin) {
        return json({ error: "This document is already approved and cannot be replaced." }, 400);
      }
      const oldPath = (prior?.file_path as string | null) ?? null;

      const safeName = original_name.replace(/[^a-zA-Z0-9._-]+/g, "_");
      const path = `${userId}/${doc_key}/${Date.now()}_${safeName}`;
      const upRes = await admin.storage.from(BUCKET).upload(path, bytes, {
        contentType: mime_type,
        upsert: true,
      });
      if (upRes.error) return json({ error: upRes.error.message }, 400);

      const row = {
        employee_id: empId,
        doc_key,
        file_path: path,
        original_name,
        mime_type,
        size_bytes: bytes.byteLength,
        status: "PENDING",
        reviewer_id: null,
        review_comment: null,
        reviewed_at: null,
        uploaded_at: new Date().toISOString(),
        created_by: userId,
      };
      const { data, error } = await admin
        .from("onboarding_documents")
        .upsert(row, { onConflict: "employee_id,doc_key" })
        .select("*").single();
      if (error) {
        // Roll back the new upload so we don't leave orphans on a DB failure.
        await admin.storage.from(BUCKET).remove([path]).catch(() => {});
        return json({ error: error.message }, 400);
      }

      // Best-effort cleanup of the previous storage object.
      if (oldPath && oldPath !== path) {
        const rm = await admin.storage.from(BUCKET).remove([oldPath]);
        if (rm.error) console.error("[onboarding] orphan cleanup failed", oldPath, rm.error.message);
      }

      await admin.from("onboarding")
        .update({ status: "IN_PROGRESS" })
        .eq("employee_id", empId).eq("status", "NOT_STARTED");

      return json({ data });
    }

    // Signed URL for viewing a stored file (admin/manager/self)
    if (body.action === "document_signed_url") {
      const id = String(body.id ?? "");
      if (!UUID_RE.test(id)) return json({ error: "Invalid id" }, 400);
      const { data: doc } = await admin.from("onboarding_documents").select("employee_id, file_path, mime_type").eq("id", id).maybeSingle();
      if (!doc) return json({ error: "Not found" }, 404);
      if (!(await canViewEmp(doc.employee_id as string))) return json({ error: "Not allowed" }, 403);
      const path = doc.file_path as string;
      const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(path, 60 * 10);
      if (error) return json({ error: error.message }, 400);
      return json({ data: { url: data.signedUrl, mime_type: doc.mime_type } });
    }

    // HR review (approve/reject) a doc
    if (body.action === "document_review") {
      if (!canAdmin) return json({ error: "Only HR can review documents" }, 403);
      const id = String(body.id ?? "");
      const decision = String(body.decision ?? "");
      const comment = typeof body.comment === "string" ? body.comment.slice(0, 1000) : null;
      if (!UUID_RE.test(id)) return json({ error: "Invalid id" }, 400);
      if (!["APPROVED", "REJECTED"].includes(decision)) return json({ error: "Invalid decision" }, 400);
      const { data, error } = await admin
        .from("onboarding_documents")
        .update({ status: decision, reviewer_id: userId, review_comment: comment, reviewed_at: new Date().toISOString() })
        .eq("id", id).select("*").single();
      if (error) throw error;
      return json({ data });
    }

    // Videos catalog (with progress for current/given employee)
    if (body.action === "videos_list") {
      const empId = typeof body.employeeId === "string" ? body.employeeId : myEmployeeId ?? "";
      if (empId && !UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      if (empId && !(await canViewEmp(empId))) return json({ error: "Not allowed" }, 403);
      const { data: vids, error } = await admin
        .from("onboarding_videos")
        .select("id, title, description, video_url, storage_path, summary_status, min_watch_ratio, duration_seconds, pass_score, sort_order, language, topic_key")
        .eq("is_active", true)
        .order("sort_order", { ascending: true });
      if (error) throw error;
      let progress: Record<string, unknown> = {};
      if (empId) {
        const { data: vp } = await admin.from("onboarding_video_progress").select("*").eq("employee_id", empId);
        progress = Object.fromEntries((vp ?? []).map((p) => [p.video_id as string, p]));
      }
      return json({ data: { videos: vids ?? [], progress } });
    }

    // Submit a quiz attempt — requires AI-generated attempt token from quiz_generate
    if (body.action === "quiz_submit") {
      const p = isObject(body.payload) ? body.payload : null;
      if (!p) return json({ error: "Missing payload" }, 400);
      const empId = (p.employee_id as string) || myEmployeeId || "";
      const video_id = String(p.video_id ?? "");
      const answers = Array.isArray(p.answers) ? (p.answers as number[]) : [];
      const attemptToken = typeof p.attempt_token === "string" ? p.attempt_token : "";
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      if (!UUID_RE.test(video_id)) return json({ error: "Invalid video id" }, 400);
      if (empId !== myEmployeeId && !canAdmin) return json({ error: "Not allowed" }, 403);

      const secret = Deno.env.get("QUIZ_ATTEMPT_SECRET");
      if (!secret) return json({ error: "Quiz signing key not configured" }, 500);
      if (!attemptToken) return json({ error: "Missing attempt token — open the quiz again" }, 400);
      const payload = await verifyAttempt<{ video_id: string; employee_id: string; questions: Array<{ q: string; options: string[]; answer: number }>; exp: number }>(attemptToken, secret);
      if (!payload) return json({ error: "Quiz session expired — open it again" }, 400);
      if (payload.video_id !== video_id || payload.employee_id !== empId) return json({ error: "Invalid attempt token" }, 400);

      const { data: vid } = await admin.from("onboarding_videos").select("id, pass_score, min_watch_ratio, duration_seconds").eq("id", video_id).maybeSingle();
      if (!vid) return json({ error: "Video not found" }, 404);

      // Hard server-side watch-progress check
      const { data: progRow } = await admin.from("onboarding_video_progress")
        .select("watched_seconds").eq("employee_id", empId).eq("video_id", video_id).maybeSingle();
      const watched = Number(progRow?.watched_seconds ?? 0);
      const dur = Number(vid.duration_seconds ?? 0);
      const minRatio = Number(vid.min_watch_ratio ?? 0.95);
      if (dur > 0 && watched / dur < minRatio) {
        return json({ error: `Watch at least ${Math.round(minRatio * 100)}% of the video before taking the quiz` }, 400);
      }

      const quiz = payload.questions;
      const total = quiz.length;
      let correct = 0;
      for (let i = 0; i < total; i++) {
        if (typeof answers[i] === "number" && answers[i] === quiz[i].answer) correct += 1;
      }
      const score = total === 0 ? 100 : Math.round((correct / total) * 100);
      const passed = score >= Number(vid.pass_score ?? 70);

      const { data: existing } = await admin
        .from("onboarding_video_progress").select("id, attempts").eq("employee_id", empId).eq("video_id", video_id).maybeSingle();
      const attempts = (existing?.attempts as number ?? 0) + 1;
      const row = {
        employee_id: empId,
        video_id,
        watched: true,
        score,
        passed,
        attempts,
        answers: { questions: quiz, values: answers, correct, total },
        completed_at: passed ? new Date().toISOString() : null,
      };
      const { data, error } = await admin
        .from("onboarding_video_progress")
        .upsert(row, { onConflict: "employee_id,video_id" })
        .select("*").single();
      if (error) throw error;

      await admin.from("onboarding")
        .update({ status: "IN_PROGRESS" })
        .eq("employee_id", empId).eq("status", "NOT_STARTED");

      return json({ data: { progress: data, score, passed, total, correct } });
    }

    // Mark video watched (without quiz) — kept for compatibility
    if (body.action === "video_mark_watched") {
      const p = isObject(body.payload) ? body.payload : null;
      const empId = (p?.employee_id as string) || myEmployeeId || "";
      const video_id = String(p?.video_id ?? "");
      if (!UUID_RE.test(empId) || !UUID_RE.test(video_id)) return json({ error: "Invalid id" }, 400);
      if (empId !== myEmployeeId && !canAdmin) return json({ error: "Not allowed" }, 403);
      const { data, error } = await admin
        .from("onboarding_video_progress")
        .upsert({ employee_id: empId, video_id, watched: true }, { onConflict: "employee_id,video_id" })
        .select("*").single();
      if (error) throw error;
      return json({ data });
    }

    // Persist how much of the video the employee has watched (max so far)
    if (body.action === "video_progress_save") {
      const p = isObject(body.payload) ? body.payload : null;
      const empId = (p?.employee_id as string) || myEmployeeId || "";
      const video_id = String(p?.video_id ?? "");
      const watched_seconds = Math.max(0, Number(p?.watched_seconds ?? 0));
      if (!UUID_RE.test(empId) || !UUID_RE.test(video_id)) return json({ error: "Invalid id" }, 400);
      if (empId !== myEmployeeId && !canAdmin) return json({ error: "Not allowed" }, 403);

      const { data: existing } = await admin
        .from("onboarding_video_progress")
        .select("id, watched_seconds")
        .eq("employee_id", empId).eq("video_id", video_id).maybeSingle();
      const next = Math.max(Number(existing?.watched_seconds ?? 0), watched_seconds);
      const { data, error } = await admin
        .from("onboarding_video_progress")
        .upsert({ employee_id: empId, video_id, watched_seconds: next, watched: true }, { onConflict: "employee_id,video_id" })
        .select("*").single();
      if (error) throw error;
      return json({ data });
    }

    // Signed URL for the private video file
    if (body.action === "video_signed_url") {
      const id = String(body.id ?? "");
      if (!UUID_RE.test(id)) return json({ error: "Invalid id" }, 400);
      const { data: vid } = await admin.from("onboarding_videos").select("storage_path").eq("id", id).maybeSingle();
      if (!vid?.storage_path) return json({ error: "Video file not uploaded yet" }, 404);
      const { data: signed, error } = await admin.storage.from(VIDEO_BUCKET).createSignedUrl(vid.storage_path as string, 3600);
      if (error || !signed?.signedUrl) return json({ error: error?.message ?? "Could not sign URL" }, 500);
      return json({ data: { url: signed.signedUrl } });
    }

    // Admin: analyze uploaded video and cache a content summary used to generate quizzes.
    // AI quiz source = HR-provided description (text only). Video bytes are never sent to AI:
    // employees still watch the uploaded video unskippably, but the quiz is generated from the
    // description so file size and worker memory are not a concern.
    if (body.action === "video_analyze") {
      if (!canAdmin) return json({ error: "Only HR can analyze videos" }, 403);
      const id = String(body.id ?? "");
      if (!UUID_RE.test(id)) return json({ error: "Invalid id" }, 400);
      const { data: vid } = await admin.from("onboarding_videos")
        .select("id, title, description, storage_path").eq("id", id).maybeSingle();
      if (!vid?.storage_path) return json({ error: "Upload a video file first" }, 400);

      const description = String(vid.description ?? "").trim();
      if (description.length < 40) {
        return json({
          error: "Add a Description (at least 40 characters — a few bullet points covering what the video teaches) before generating the quiz. The AI builds the quiz from these notes.",
        }, 400);
      }

      await admin.from("onboarding_videos").update({ summary_status: "analyzing" }).eq("id", id);
      try {
        const result = await callGeminiJSON([
          {
            role: "system",
            content:
              "You write the source material for a corporate onboarding quiz. From the HR-provided notes about a training video, produce a thorough factual summary and concrete key points. Reply as JSON only.",
          },
          {
            role: "user",
            content: `Video title: ${vid.title}\nHR notes:\n${description}\n\nProduce JSON: { "summary": "300-600 word factual summary", "key_points": ["8-15 short bullet facts an employee must remember"] }`,
          },
        ]) as { summary?: string; key_points?: string[] };

        const summaryText = [
          (result.summary ?? "").trim(),
          "",
          "Key points:",
          ...((result.key_points ?? []).map((k) => `- ${k}`)),
        ].join("\n").trim();

        const { error: upErr } = await admin.from("onboarding_videos")
          .update({ content_summary: summaryText, summary_status: "ready" }).eq("id", id);
        if (upErr) throw upErr;
        return json({ data: { ok: true, summary_status: "ready" } });
      } catch (e) {
        await admin.from("onboarding_videos").update({ summary_status: "failed" }).eq("id", id);
        return json({ error: (e as Error).message ?? "Analysis failed" }, 500);
      }
    }



    // Generate a fresh AI quiz; returns questions (without answer key) + signed attempt token
    if (body.action === "quiz_generate") {
      const p = isObject(body.payload) ? body.payload : null;
      const empId = (p?.employee_id as string) || myEmployeeId || "";
      const video_id = String(p?.video_id ?? "");
      if (!UUID_RE.test(empId) || !UUID_RE.test(video_id)) return json({ error: "Invalid id" }, 400);
      if (empId !== myEmployeeId && !canAdmin) return json({ error: "Not allowed" }, 403);

      const secret = Deno.env.get("QUIZ_ATTEMPT_SECRET");
      if (!secret) return json({ error: "Quiz signing key not configured" }, 500);

      const langRaw = String(p?.language ?? "en").toLowerCase();
      const lang: "en" | "ta" | "hi" = (langRaw === "ta" || langRaw === "hi") ? langRaw : "en";
      const langName = lang === "ta" ? "Tamil (தமிழ்)" : lang === "hi" ? "Hindi (हिन्दी)" : "English";

      const { data: vid } = await admin.from("onboarding_videos")
        .select("title, description, content_summary, summary_status, pass_score").eq("id", video_id).maybeSingle();
      if (!vid) return json({ error: "Video not found" }, 404);
      if (vid.summary_status !== "ready" || !vid.content_summary) {
        return json({ error: "Video hasn't been analyzed yet. Ask HR to run analysis." }, 400);
      }

      const result = await callGeminiJSON([
        {
          role: "system",
          content:
            `You generate fresh multiple-choice quiz questions for an employee onboarding video, based on the supplied content summary. Each question must have exactly 4 plausible options and exactly one correct answer index (0-3). Vary the questions each time. Write every question text and every option in ${langName} only — use natural, native phrasing, do not transliterate, do not mix languages. Reply as JSON only.`,
        },
        {
          role: "user",
          content: `Video: ${vid.title}\n\nContent summary:\n${vid.content_summary}\n\nProduce JSON in ${langName}: { "questions": [ { "q": "string", "options": ["a","b","c","d"], "answer": 0 } x 5 ] }`,
        },
      ], "google/gemini-3-flash-preview") as { questions?: Array<{ q?: string; options?: unknown; answer?: number }> };


      const raw = Array.isArray(result.questions) ? result.questions : [];
      const questions = raw.slice(0, 5).map((q) => ({
        q: String(q.q ?? "").trim(),
        options: Array.isArray(q.options) ? q.options.slice(0, 4).map((o) => String(o ?? "").trim()) : [],
        answer: Math.max(0, Math.min(3, Math.round(Number(q.answer ?? 0)))),
      })).filter((q) => q.q && q.options.length === 4);

      if (questions.length < 3) return json({ error: "AI couldn't generate enough questions — try again" }, 500);

      const exp = Math.floor(Date.now() / 1000) + 30 * 60;
      const token = await signAttempt({ video_id, employee_id: empId, questions, exp }, secret);
      // Public payload (no answer key)
      const publicQuestions = questions.map((q) => ({ q: q.q, options: q.options }));
      return json({ data: { attempt_token: token, questions: publicQuestions, pass_score: Number(vid.pass_score ?? 70) } });
    }

    // Essentials list (returns merged config + DB)
    if (body.action === "essentials_list") {
      const empId = typeof body.employeeId === "string" ? body.employeeId : myEmployeeId ?? "";
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      if (!(await canViewEmp(empId))) return json({ error: "Not allowed" }, 403);
      const emp = await loadEmployee(empId);
      if (!emp) return json({ error: "Employee not found" }, 404);
      const cfg = await loadConfig(admin);
      const items = essentials(cfg, emp.employment_type as string);
      const { data: rows } = await admin.from("onboarding_essentials").select("*").eq("employee_id", empId);
      const byKey = new Map((rows ?? []).map((r) => [r.item_key as string, r]));
      const merged = items.map((i) => {
        const r = byKey.get(i.key);
        return {
          item_key: i.key,
          item_label: i.label,
          issued: !!r?.issued,
          issued_on: (r?.issued_on as string | null) ?? null,
          issued_by: (r?.issued_by as string | null) ?? null,
          notes: (r?.notes as string | null) ?? null,
          id: (r?.id as string | undefined) ?? null,
        };
      });
      return json({ data: merged });
    }

    // HR issues an essential item (or unsets it)
    if (body.action === "essential_issue") {
      if (!canAdmin) return json({ error: "Only HR can issue essentials" }, 403);
      const p = isObject(body.payload) ? body.payload : null;
      if (!p) return json({ error: "Missing payload" }, 400);
      const empId = String(p.employee_id ?? "");
      const item_key = String(p.item_key ?? "");
      const item_label = String(p.item_label ?? item_key);
      const issued = !!p.issued;
      const notes = typeof p.notes === "string" ? p.notes : null;
      if (!UUID_RE.test(empId) || !item_key) return json({ error: "Missing fields" }, 400);
      const row = {
        employee_id: empId,
        item_key,
        item_label,
        issued,
        issued_on: issued ? new Date().toISOString().slice(0, 10) : null,
        issued_by: issued ? userId : null,
        notes,
      };
      const { data, error } = await admin
        .from("onboarding_essentials")
        .upsert(row, { onConflict: "employee_id,item_key" })
        .select("*").single();
      if (error) throw error;
      return json({ data });
    }

    // Final HR approval
    if (body.action === "approve") {
      if (!canAdmin) return json({ error: "Only HR can approve onboarding" }, 403);
      const empId = String(body.employeeId ?? "");
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      const emp = await loadEmployee(empId);
      if (!emp) return json({ error: "Employee not found" }, 404);
      const cfg = await loadConfig(admin);
      const onb = await ensureOnboarding(empId);
      const isLegacy = !!(emp as { is_legacy_employee?: boolean }).is_legacy_employee;
      const videosWaived = !!(onb as { videos_waived?: boolean }).videos_waived;
      const progress = await computeProgress(empId, emp.employment_type as string, cfg, {
        videosExempt: isLegacy || videosWaived,
      });
      if (!progress.ready_for_approval) {
        return json({ error: "Cannot approve — onboarding is incomplete" }, 400);
      }
      const { data, error } = await admin
        .from("onboarding")
        .update({ status: "APPROVED", approved_by: userId, approved_at: new Date().toISOString(), rejection_reason: null })
        .eq("employee_id", empId).select("*").single();
      if (error) throw error;
      // Advance employee lifecycle so LifecycleGate stops restricting routes.
      const curStage = (emp as { lifecycle_stage?: string }).lifecycle_stage ?? "ONBOARDING";
      if (curStage === "ONBOARDING" || curStage === "TRAINING") {
        const { error: stageErr } = await admin
          .from("employees")
          .update({ lifecycle_stage: "ACTIVE" })
          .eq("id", empId);
        if (stageErr) throw stageErr;
      }
      await admin.from("audit_logs").insert({
        actor_user_id: userId, action: "onboarding.approve", entity: "onboarding", entity_id: data.id,
        after: { employee_id: empId, lifecycle_stage: "ACTIVE" },
      });
      return json({ data });
    }

    // HR submit-for-review (employee triggers)
    if (body.action === "submit_for_approval") {
      const empId = (typeof body.employeeId === "string" ? body.employeeId : myEmployeeId) ?? "";
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      if (empId !== myEmployeeId && !canAdmin) return json({ error: "Not allowed" }, 403);
      await ensureOnboarding(empId);
      const { data, error } = await admin
        .from("onboarding")
        .update({ status: "PENDING_APPROVAL" })
        .eq("employee_id", empId).select("*").single();
      if (error) throw error;
      return json({ data });
    }

    // HR reject
    if (body.action === "reject") {
      if (!canAdmin) return json({ error: "Only HR can reject onboarding" }, 403);
      const empId = String(body.employeeId ?? "");
      const reason = typeof body.reason === "string" ? body.reason.slice(0, 1000) : "";
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      await ensureOnboarding(empId);
      const { data, error } = await admin
        .from("onboarding")
        .update({ status: "REJECTED", rejection_reason: reason, approved_by: null, approved_at: null })
        .eq("employee_id", empId).select("*").single();
      if (error) throw error;
      return json({ data });
    }

    // HR revoke a prior approval or rejection — moves back to PENDING_APPROVAL
    if (body.action === "revoke") {
      if (!canAdmin) return json({ error: "Only HR can revoke onboarding decisions" }, 403);
      const empId = String(body.employeeId ?? "");
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      await ensureOnboarding(empId);
      const { data, error } = await admin
        .from("onboarding")
        .update({ status: "PENDING_APPROVAL", approved_by: null, approved_at: null, rejection_reason: null })
        .eq("employee_id", empId).select("*").single();
      if (error) throw error;
      await admin.from("audit_logs").insert({
        actor_user_id: userId, action: "onboarding.revoke", entity: "onboarding", entity_id: data.id,
        after: { employee_id: empId },
      });
      return json({ data });
    }

    // Admin: list all onboarding records (with progress summary)
    if (body.action === "admin_list") {
      if (!canReadAll) return json({ error: "Not allowed" }, 403);
      const cfg = await loadConfig(admin);
      const { data: emps, error } = await admin
        .from("employees")
        .select("id, first_name, last_name, employee_code, employment_type, date_of_joining, status, lifecycle_stage, rejected_at, rejection_reason_text, scheduled_deletion_at, is_legacy_employee")
        .eq("is_deleted", false)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      const { data: onbs } = await admin.from("onboarding").select("*");
      const byEmp = new Map((onbs ?? []).map((o) => [o.employee_id as string, o]));
      const out = await Promise.all(
        (emps ?? []).map(async (e) => {
          const onb = byEmp.get(e.id as string);
          const isLegacy = !!(e as { is_legacy_employee?: boolean }).is_legacy_employee;
          const videosWaived = !!(onb as { videos_waived?: boolean } | undefined)?.videos_waived;
          const progress = await computeProgress(e.id as string, e.employment_type as string, cfg, {
            videosExempt: isLegacy || videosWaived,
          });
          return {
            employee: e,
            onboarding: onb ?? { status: "NOT_STARTED", employee_id: e.id },
            progress,
          };
        }),
      );
      return json({ data: out });
    }

    // HR: waive (or restore) the video+quiz requirement for a single employee.
    if (body.action === "videos_waive") {
      if (!canAdmin) return json({ error: "Only HR can waive video training" }, 403);
      const empId = String(body.employeeId ?? "");
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      const waive = body.waive !== false; // default true
      const reason = typeof body.reason === "string" ? body.reason.slice(0, 500) : "";
      if (waive && reason.trim().length < 3) {
        return json({ error: "Please provide a reason for waiving videos" }, 400);
      }
      await ensureOnboarding(empId);
      const patch = waive
        ? {
            videos_waived: true,
            videos_waived_reason: reason.trim(),
            videos_waived_by: userId,
            videos_waived_at: new Date().toISOString(),
          }
        : {
            videos_waived: false,
            videos_waived_reason: null,
            videos_waived_by: null,
            videos_waived_at: null,
          };
      const { data, error } = await admin
        .from("onboarding")
        .update(patch)
        .eq("employee_id", empId)
        .select("*")
        .single();
      if (error) throw error;
      await admin.from("audit_logs").insert({
        actor_user_id: userId,
        action: waive ? "onboarding.videos_waive" : "onboarding.videos_restore",
        entity: "onboarding",
        entity_id: data.id,
        after: { employee_id: empId, reason: waive ? reason : null },
      });
      return json({ data });
    }

    // ---------- Training-phase HR decisions ----------
    if (body.action === "training_approve") {
      if (!canAdmin) return json({ error: "Only HR can approve training" }, 403);
      const empId = String(body.employeeId ?? "");
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      const emp = await loadEmployee(empId);
      if (!emp) return json({ error: "Employee not found" }, 404);
      if ((emp as { lifecycle_stage?: string }).lifecycle_stage !== "TRAINING") {
        return json({ error: "Employee is not in training" }, 400);
      }
      const { error: upErr } = await admin
        .from("employees")
        .update({
          lifecycle_stage: "ONBOARDING",
          rejected_at: null,
          rejection_reason_text: null,
          scheduled_deletion_at: null,
        })
        .eq("id", empId);
      if (upErr) throw upErr;
      await ensureOnboarding(empId);
      await admin.from("onboarding").update({
        training_decision: "APPROVED",
        training_decided_at: new Date().toISOString(),
        training_decided_by: userId,
        status: "IN_PROGRESS",
      }).eq("employee_id", empId);
      await admin.from("audit_logs").insert({
        actor_user_id: userId, action: "onboarding.training_approve",
        entity: "employees", entity_id: empId,
      });
      return json({ data: { ok: true } });
    }

    if (body.action === "training_reject") {
      if (!canAdmin) return json({ error: "Only HR can reject training" }, 403);
      const empId = String(body.employeeId ?? "");
      const reason = typeof body.reason === "string" ? body.reason.slice(0, 1000) : "";
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      if (!reason.trim()) return json({ error: "Rejection reason is required" }, 400);
      const emp = await loadEmployee(empId);
      if (!emp) return json({ error: "Employee not found" }, 404);
      const curStage = (emp as { lifecycle_stage?: string }).lifecycle_stage ?? "ACTIVE";
      if (curStage === "REJECTED") {
        return json({ error: "Employee is already rejected" }, 400);
      }

      // Grace days from system_config
      const { data: cfgRow } = await admin
        .from("system_config").select("value")
        .eq("scope", "GLOBAL").eq("key", "onboarding.rejection_grace_days").maybeSingle();
      const graceDays = Number(cfgRow?.value ?? 7) || 7;
      const nowIso = new Date().toISOString();
      const deletionAt = new Date(Date.now() + graceDays * 24 * 60 * 60 * 1000).toISOString();

      const { error: upErr } = await admin
        .from("employees")
        .update({
          lifecycle_stage: "REJECTED",
          rejected_at: nowIso,
          rejection_reason_text: reason,
          scheduled_deletion_at: deletionAt,
        })
        .eq("id", empId);
      if (upErr) throw upErr;

      // Revoke elevated roles immediately (keep only base EMPLOYEE so trigger doesn't barf)
      const userIds = [
        (emp as { user_id?: string | null }).user_id,
        (emp as { code_login_user_id?: string | null }).code_login_user_id,
      ].filter((v): v is string => !!v);
      for (const uid of userIds) {
        await admin.from("user_roles").delete().eq("user_id", uid).neq("role", "IC");
      }

      await ensureOnboarding(empId);
      await admin.from("onboarding").update({
        training_decision: "REJECTED",
        training_decided_at: nowIso,
        training_decided_by: userId,
        rejection_reason: reason,
        status: "REJECTED",
      }).eq("employee_id", empId);

      await admin.from("audit_logs").insert({
        actor_user_id: userId, action: "onboarding.training_reject",
        entity: "employees", entity_id: empId,
        before: { lifecycle_stage: curStage },
        after: { reason, scheduled_deletion_at: deletionAt },
      });
      return json({ data: { ok: true, scheduled_deletion_at: deletionAt } });
    }

    if (body.action === "training_undo_approval") {
      if (!canAdmin) return json({ error: "Only HR can undo approval" }, 403);
      const empId = String(body.employeeId ?? "");
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      const emp = await loadEmployee(empId);
      if (!emp) return json({ error: "Employee not found" }, 404);
      const curStage = (emp as { lifecycle_stage?: string }).lifecycle_stage ?? "ACTIVE";
      if (curStage !== "ONBOARDING" && curStage !== "ACTIVE") {
        return json({ error: "Employee is not in onboarding/active state" }, 400);
      }
      const { error: upErr } = await admin
        .from("employees")
        .update({ lifecycle_stage: "TRAINING" })
        .eq("id", empId);
      if (upErr) throw upErr;
      await admin.from("onboarding").update({
        training_decision: null,
        training_decided_at: null,
        training_decided_by: null,
        status: "NOT_STARTED",
        approved_at: null,
      }).eq("employee_id", empId);
      await admin.from("audit_logs").insert({
        actor_user_id: userId, action: "onboarding.training_undo_approval",
        entity: "employees", entity_id: empId,
        before: { lifecycle_stage: curStage },
      });
      return json({ data: { ok: true } });
    }

    if (body.action === "training_undo_rejection") {
      if (!canAdmin) return json({ error: "Only HR can undo rejection" }, 403);
      const empId = String(body.employeeId ?? "");
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      const emp = await loadEmployee(empId);
      if (!emp) return json({ error: "Employee not found" }, 404);
      if ((emp as { lifecycle_stage?: string }).lifecycle_stage !== "REJECTED") {
        return json({ error: "Employee is not in a rejected state" }, 400);
      }
      const { error: upErr } = await admin
        .from("employees")
        .update({
          lifecycle_stage: "TRAINING",
          rejected_at: null,
          rejection_reason_text: null,
          scheduled_deletion_at: null,
        })
        .eq("id", empId);
      if (upErr) throw upErr;
      await admin.from("onboarding").update({
        training_decision: null,
        training_decided_at: null,
        training_decided_by: null,
        rejection_reason: null,
        status: "NOT_STARTED",
      }).eq("employee_id", empId);
      await admin.from("audit_logs").insert({
        actor_user_id: userId, action: "onboarding.training_undo_rejection",
        entity: "employees", entity_id: empId,
      });
      return json({ data: { ok: true } });
    }



    // ---------- Admin: configuration management ----------

    if (body.action === "config_admin_get") {
      if (!canAdmin) return json({ error: "Only HR can manage configuration" }, 403);
      const cfg = await loadConfig(admin);
      return json({
        data: {
          required_docs: { NR: cfg.docsNR, R: cfg.docsR },
          essentials: { NR: cfg.essNR, R: cfg.essR },
          pass_score: cfg.passScore,
          block_message: cfg.blockMessage,
        },
      });
    }

    if (body.action === "config_admin_save") {
      if (!canAdmin) return json({ error: "Only HR can manage configuration" }, 403);
      const p = isObject(body.payload) ? body.payload : null;
      if (!p) return json({ error: "Missing payload" }, 400);

      const updates: Array<{ key: string; value: unknown }> = [];
      const validateKV = (arr: unknown, withRequired: boolean) => {
        if (!Array.isArray(arr)) throw new Error("Items must be a list");
        const seen = new Set<string>();
        return arr.map((it, idx) => {
          if (!isObject(it)) throw new Error(`Item ${idx + 1} is invalid`);
          const key = String(it.key ?? "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
          const label = String(it.label ?? "").trim();
          if (!key || !label) throw new Error(`Item ${idx + 1} needs a key and label`);
          if (seen.has(key)) throw new Error(`Duplicate key "${key}"`);
          seen.add(key);
          const out: { key: string; label: string; required?: boolean } = { key, label };
          if (withRequired) out.required = it.required !== false;
          return out;
        });
      };

      if (p.required_docs && isObject(p.required_docs)) {
        const rd = p.required_docs as Record<string, unknown>;
        if ("NR" in rd) updates.push({ key: "onboarding.required_docs.NR", value: validateKV(rd.NR, true) });
        if ("R" in rd) updates.push({ key: "onboarding.required_docs.R", value: validateKV(rd.R, true) });
      }
      if (p.essentials && isObject(p.essentials)) {
        const es = p.essentials as Record<string, unknown>;
        if ("NR" in es) updates.push({ key: "onboarding.essentials.NR", value: validateKV(es.NR, false) });
        if ("R" in es) updates.push({ key: "onboarding.essentials.R", value: validateKV(es.R, false) });
      }
      if (typeof p.pass_score === "number") {
        updates.push({ key: "onboarding.quiz_pass_score", value: Math.max(0, Math.min(100, Math.round(p.pass_score))) });
      }
      if (typeof p.block_message === "string") {
        updates.push({ key: "onboarding.block_message", value: p.block_message.slice(0, 500) });
      }
      if (updates.length === 0) return json({ error: "Nothing to update" }, 400);

      for (const u of updates) {
        const { error } = await admin
          .from("system_config")
          .upsert(
            { key: u.key, value: u.value, scope: "GLOBAL", scope_id: null, is_active: true, created_by: userId },
            { onConflict: "key,scope,scope_id" },
          );
        if (error) return json({ error: error.message }, 400);
      }
      return json({ data: { ok: true, updated: updates.map((u) => u.key) } });
    }

    if (body.action === "videos_admin_list") {
      if (!canAdmin) return json({ error: "Only HR can manage videos" }, 403);
      const { data, error } = await admin
        .from("onboarding_videos").select("*").order("sort_order", { ascending: true });
      if (error) throw error;
      return json({ data: data ?? [] });
    }

    if (body.action === "video_save") {
      if (!canAdmin) return json({ error: "Only HR can manage videos" }, 403);
      const p = isObject(body.payload) ? body.payload : null;
      if (!p) return json({ error: "Missing payload" }, 400);

      const id = typeof p.id === "string" && UUID_RE.test(p.id) ? p.id : null;
      const title = String(p.title ?? "").trim();
      const description = typeof p.description === "string" ? p.description.trim() : null;
      const storage_path = typeof p.storage_path === "string" ? p.storage_path.trim() : "";
      const sort_order = Number.isFinite(Number(p.sort_order)) ? Number(p.sort_order) : 0;
      const pass_score = Math.max(0, Math.min(100, Math.round(Number(p.pass_score ?? 70))));
      const is_active = p.is_active === undefined ? true : !!p.is_active;
      const min_watch_ratio = Math.max(0.5, Math.min(1, Number(p.min_watch_ratio ?? 0.95)));
      const languageRaw = String(p.language ?? "ta").toLowerCase();
      const language = languageRaw === "hi" ? "hi" : "ta";

      if (!title) return json({ error: "Title is required" }, 400);
      if (!storage_path) return json({ error: "Upload a video file before saving" }, 400);

      const row: Record<string, unknown> = {
        title, description, storage_path, sort_order, pass_score, is_active,
        min_watch_ratio, video_url: null, quiz: [], created_by: userId,
        language,
      };
      // Reset summary status when the file path changes (so HR re-runs analysis)
      if (id) {
        const { data: prev } = await admin.from("onboarding_videos").select("storage_path").eq("id", id).maybeSingle();
        if ((prev?.storage_path ?? null) !== storage_path) {
          row.summary_status = "pending";
          row.content_summary = null;
          row.duration_seconds = null;
        }
      } else {
        row.summary_status = "pending";
      }

      const q = id
        ? admin.from("onboarding_videos").update(row).eq("id", id).select("*").single()
        : admin.from("onboarding_videos").insert(row).select("*").single();
      const { data, error } = await q;
      if (error) return json({ error: error.message }, 400);
      return json({ data });
    }

    if (body.action === "video_delete") {
      if (!canAdmin) return json({ error: "Only HR can manage videos" }, 403);
      const id = String(body.id ?? "");
      if (!UUID_RE.test(id)) return json({ error: "Invalid id" }, 400);
      const { data: vid } = await admin.from("onboarding_videos").select("storage_path").eq("id", id).maybeSingle();
      await admin.from("onboarding_video_progress").delete().eq("video_id", id);
      const { error } = await admin.from("onboarding_videos").delete().eq("id", id);
      if (error) return json({ error: error.message }, 400);
      if (vid?.storage_path) {
        await admin.storage.from(VIDEO_BUCKET).remove([vid.storage_path as string]).catch(() => {});
      }
      return json({ data: { ok: true } });
    }


    if (body.action === "training_force_delete") {
      if (!canAdmin) return json({ error: "Only HR can delete accounts" }, 403);
      const empId = String(body.employeeId ?? "");
      if (!UUID_RE.test(empId)) return json({ error: "Invalid employee id" }, 400);
      const emp = await loadEmployee(empId);
      if (!emp) return json({ error: "Employee not found" }, 404);
      if ((emp as { lifecycle_stage?: string }).lifecycle_stage !== "REJECTED") {
        return json({ error: "Only rejected accounts can be deleted this way" }, 400);
      }
      const userIds = [
        (emp as { user_id?: string | null }).user_id,
        (emp as { code_login_user_id?: string | null }).code_login_user_id,
      ].filter((v): v is string => !!v);
      for (const uid of userIds) {
        await admin.from("user_roles").delete().eq("user_id", uid);
        const { error: delErr } = await admin.auth.admin.deleteUser(uid);
        if (delErr && !/not.*found/i.test(delErr.message)) {
          return json({ error: `Failed to delete login: ${delErr.message}` }, 500);
        }
      }
      await admin.from("employees").update({
        is_deleted: true, user_id: null, code_login_user_id: null,
      }).eq("id", empId);
      await admin.from("audit_logs").insert({
        actor_user_id: userId, action: "employees.force_delete_rejected",
        entity: "employees", entity_id: empId,
      });
      return json({ data: { ok: true } });
    }

    if (body.action === "training_run_cleanup") {
      if (!canAdmin) return json({ error: "Not allowed" }, 403);
      const { data: due } = await admin
        .from("employees")
        .select("id")
        .eq("lifecycle_stage", "REJECTED")
        .eq("is_deleted", false)
        .lte("scheduled_deletion_at", new Date().toISOString());
      return json({ data: { due: (due ?? []).length } });
    }

    return json({ error: `Unknown action: ${body.action}` }, 400);
  } catch (e) {

    console.error("[onboarding-admin]", e);
    return json({ error: (e as Error).message ?? "Server error" }, 500);
  }
});
