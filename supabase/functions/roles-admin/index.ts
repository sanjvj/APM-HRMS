import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Roles allowed to be assigned through this endpoint. MD is gated
// further below — only an existing MD can grant MD.
const ASSIGNABLE_ROLES = new Set([
  "MD",
  "HR",
  "LEADER",
  "MANAGER",
  "SUPERVISOR",
  "IC",
]);

// Seniority order (most → least senior). Used to derive the employee's
// primary role for `employees.intended_role`.
const SENIORITY = ["MD", "LEADER", "MANAGER", "SUPERVISOR", "HR", "IC"];
const seniorityRank = (role: string) => {
  const i = SENIORITY.indexOf(role);
  return i === -1 ? SENIORITY.length : i;
};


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
  const actorId = claims?.claims?.sub;
  if (claimsErr || !actorId) return json({ error: "Please sign in again" }, 401);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: actorRoles, error: rolesErr } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", actorId);
  if (rolesErr) return json({ error: "Couldn't verify your access" }, 500);

  const roleSet = new Set((actorRoles ?? []).map((r) => r.role as string));
  const isSuper = roleSet.has("MD");
  // MD can grant/revoke any role (including MD). HR can manage non-MD roles.
  // MANAGER is intentionally excluded to avoid lateral privilege escalation.
  const isAdmin = isSuper || roleSet.has("HR");

  const body = await req.json().catch(() => null);
  if (!isObject(body) || typeof body.action !== "string")
    return json({ error: "Invalid request" }, 400);

  const writeAudit = async (action: string, entityId: string | null, before: unknown, after: unknown) => {
    await admin.from("audit_logs").insert({
      actor_user_id: actorId,
      entity: "user_roles",
      entity_id: entityId,
      action,
      before: before as never,
      after: after as never,
    });
  };

  /**
   * Keep `employees.intended_role` in sync with the user's most senior
   * remaining app role, so hierarchy-driven modules (duty roster, login
   * type badges, pickers) match what the login can actually access.
   */
  const syncIntendedRole = async (userId: string) => {
    try {
      const { data: rows } = await admin
        .from("user_roles")
        .select("role")
        .eq("user_id", userId);
      const roles = (rows ?? []).map((r) => r.role as string);
      const primary =
        roles.length > 0
          ? roles.slice().sort((a, b) => seniorityRank(a) - seniorityRank(b))[0]
          : null;
      await admin
        .from("employees")
        .update({ intended_role: primary })
        .or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`);

    } catch (err) {
      console.error("syncIntendedRole failed", err);
    }
  };



  try {
    // --- list a user's current roles + branch ---
    if (body.action === "list-user-roles") {
      if (!isAdmin) return json({ error: "Not allowed" }, 403);
      const userId = typeof body.userId === "string" ? body.userId.trim() : "";
      if (!UUID_RE.test(userId)) return json({ error: "Invalid user id" }, 400);
      const { data, error } = await admin
        .from("user_roles")
        .select("id, role, location_id, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return json({ data: data ?? [] });
    }

    // --- assign a role (optionally scoped to a branch / location) ---
    if (body.action === "assign-role") {
      if (!isAdmin) return json({ error: "Not allowed" }, 403);
      const userId = typeof body.userId === "string" ? body.userId.trim() : "";
      const role = typeof body.role === "string" ? body.role.trim() : "";
      const locationId =
        typeof body.locationId === "string" && body.locationId.trim()
          ? body.locationId.trim()
          : null;

      if (!UUID_RE.test(userId)) return json({ error: "Invalid user id" }, 400);
      if (!ASSIGNABLE_ROLES.has(role)) return json({ error: "Invalid role" }, 400);
      if (role === "MD" && !isSuper)
        return json({ error: "Only a MD can grant MD" }, 403);
      if (locationId && !UUID_RE.test(locationId))
        return json({ error: "Invalid branch" }, 400);

      // Verify auth user exists
      const { data: u, error: uErr } = await admin.auth.admin.getUserById(userId);
      if (uErr || !u.user) return json({ error: "User not found" }, 404);

      // Verify branch exists (if provided)
      if (locationId) {
        const { data: loc } = await admin
          .from("locations")
          .select("id")
          .eq("id", locationId)
          .maybeSingle();
        if (!loc) return json({ error: "Branch not found" }, 404);
      }

      // Upsert (user_id, role) — table has a unique constraint on (user_id, role).
      // We want to allow updating the location_id when re-assigning.
      const { data: existing } = await admin
        .from("user_roles")
        .select("id, role, location_id")
        .eq("user_id", userId)
        .eq("role", role)
        .maybeSingle();

      let result;
      if (existing) {
        const { data, error } = await admin
          .from("user_roles")
          .update({ location_id: locationId })
          .eq("id", existing.id)
          .select()
          .single();
        if (error) throw error;
        result = data;
        await writeAudit("update_role", existing.id, existing, data);
      } else {
        const { data, error } = await admin
          .from("user_roles")
          .insert({ user_id: userId, role, location_id: locationId, created_by: actorId })
          .select()
          .single();
        if (error) throw error;
        result = data;
        await writeAudit("assign_role", data.id, null, data);
      }

      await syncIntendedRole(userId);
      return json({ data: result });
    }

    // --- remove a role ---
    if (body.action === "remove-role") {
      if (!isAdmin) return json({ error: "Not allowed" }, 403);
      const roleRowId = typeof body.roleRowId === "string" ? body.roleRowId.trim() : "";
      if (!UUID_RE.test(roleRowId)) return json({ error: "Invalid role row id" }, 400);

      const { data: before, error: bErr } = await admin
        .from("user_roles")
        .select("id, user_id, role, location_id")
        .eq("id", roleRowId)
        .maybeSingle();
      if (bErr) throw bErr;
      if (!before) return json({ error: "Role assignment not found" }, 404);

      // Only MD can remove a MD role; the DB trigger also
      // prevents removing the last MD.
      if (before.role === "MD" && !isSuper)
        return json({ error: "Only a MD can remove MD" }, 403);

      const { error: dErr } = await admin.from("user_roles").delete().eq("id", roleRowId);
      if (dErr) {
        const msg = (dErr.message ?? "").toLowerCase();
        if (msg.includes("last super_admin"))
          return json({ error: "Cannot remove the last MD" }, 400);
        throw dErr;
      }
      await writeAudit("remove_role", roleRowId, before, null);
      await syncIntendedRole(before.user_id as string);
      return json({ data: { ok: true } });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("roles-admin failed", error);
    const msg = (error as { message?: string })?.message ?? "Something went wrong";
    return json({ error: msg }, 400);
  }
});
