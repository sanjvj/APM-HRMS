import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ADMIN_ROLES = new Set(["MD", "LEADER", "MANAGER", "HR"]);
const READ_ALL_ROLES = new Set(["MD", "LEADER", "MANAGER", "HR"]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TEMP_PASSWORD_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";

function generateTemporaryPassword(length = 18) {
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  const randomPart = Array.from(bytes, (byte) => TEMP_PASSWORD_CHARS[byte % TEMP_PASSWORD_CHARS.length]).join("");
  return `Apm!${new Date().getUTCFullYear()}-${randomPart}`;
}

function friendlyPasswordError(message: string) {
  if (/weak|easy to guess|known.*password|pwned|breach/i.test(message)) {
    return "Password is too weak. Please use the generated temporary password or choose a stronger, unique password.";
  }
  return message;
}

// Safe column list — everything on employees EXCEPT the encrypted-credential
// columns (pin_encrypted, login_password_encrypted). Those must only ever be
// touched by the dedicated reveal-pin / reveal-password / set-* actions,
// never returned in list/get/update responses.
const EMPLOYEE_SAFE_COLS =
  "id, user_id, employee_code, first_name, last_name, email, phone, date_of_birth, date_of_joining, date_of_exit, designation, location_id, business_function_id, reporting_manager_id, status, ctc_paise, metadata, is_deleted, created_at, updated_at, created_by, employment_type, intended_role, code_login_enabled, code_login_user_id, pin_set_at, pin_set_by, lifecycle_stage, rejected_at, rejection_reason_text, scheduled_deletion_at, employee_segment, policy_type, religion, off_preference, probation_end_date, is_legacy_employee, observation_status, observation_until, login_password_set_at, login_password_set_by, must_change_password";

function normalizeEmployeeRow<T extends Record<string, unknown> | null>(row: T): T {
  if (!row) return row;
  const meta = (row.metadata ?? {}) as Record<string, unknown>;
  const bioId = (row.biometric_user_id as string | undefined) ?? (meta.biometric_user_id as string | undefined) ?? null;
  return { ...row, biometric_user_id: bioId } as T;
}

// Reporting hierarchy: a manager must be exactly one level above the employee,
// falling back further up the chain when nobody holds the immediate level.
const MANAGER_CHAIN: Record<string, string[]> = {
  IC: ["SUPERVISOR", "MANAGER", "LEADER", "MD"],
  SUPERVISOR: ["MANAGER", "LEADER", "MD"],
  MANAGER: ["LEADER", "MD"],
  LEADER: ["MD"],
  HR: ["MD"],
  MD: [],
};
const ROLE_LABEL: Record<string, string> = {
  MD: "MD", LEADER: "Leader", MANAGER: "Manager", SUPERVISOR: "Supervisor", IC: "IC", HR: "HR",
};

/**
 * Returns an error string when the requested reporting manager isn't valid for
 * the employee's role, or null when the pairing is allowed.
 */
async function validateManagerAssignment(
  admin: ReturnType<typeof createClient>,
  employeeRole: string | null | undefined,
  managerId: string | null | undefined,
): Promise<string | null> {
  if (!managerId) return null;
  if (!employeeRole) return null;
  const chain = MANAGER_CHAIN[employeeRole];
  if (!chain) return null;
  if (chain.length === 0) {
    return "MD cannot have a reporting manager.";
  }
  const { data: mgr } = await admin
    .from("employees")
    .select("intended_role")
    .eq("id", managerId)
    .maybeSingle();
  if (!mgr) return "Selected manager does not exist.";
  const mgrRole = (mgr as { intended_role: string | null }).intended_role;
  if (!mgrRole || !chain.includes(mgrRole)) {
    return `A ${ROLE_LABEL[employeeRole] ?? employeeRole}'s reporting manager must be a ${ROLE_LABEL[chain[0]] ?? chain[0]}.`;
  }
  return null;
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

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: claimsData, error: claimsError } = await authClient.auth.getClaims(token);
  const userId = claimsData?.claims?.sub;
  if (claimsError || !userId) return json({ error: "Please sign in again" }, 401);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: roleRows, error: rolesError } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  if (rolesError) return json({ error: "Couldn't verify your access" }, 500);

  const roles = new Set((roleRows ?? []).map((row) => row.role as string));
  const canReadAll = [...roles].some((role) => READ_ALL_ROLES.has(role));
  const canAdmin = [...roles].some((role) => ADMIN_ROLES.has(role));

  const body = await req.json().catch(() => null);
  if (!isObject(body) || typeof body.action !== "string") return json({ error: "Invalid request" }, 400);

  // MD/HR keep company-wide administration. MANAGER/LEADER may only act on
  // employees inside their own reporting line, and never on org-wide actions.
  const isExecAdmin = roles.has("MD") || roles.has("HR");
  const SCOPED_TARGET_ACTIONS: Record<string, string> = {
    "update": "id",
    "soft-delete": "id",
    "restore": "id",
    "link": "id",
    "unlink": "id",
    "set-pin": "id",
    "reveal-pin": "id",
    "set-password": "id",
    "set-email": "id",
    "reveal-password": "id",
    "disable-code-login": "id",
    "bulk-provision-login": "id",
    "create-auth-user": "employeeId",
  };
  const EXEC_ONLY_ACTIONS = new Set([
    "create",
    "delete-auth-user",
    "clear-all-unlinked",
    "list-unlinked-users",
    "lookup-user",
  ]);

  if (canAdmin && !isExecAdmin) {
    if (EXEC_ONLY_ACTIONS.has(body.action)) {
      return json({ error: "Only HR or MD can perform this action" }, 403);
    }
    const targetKey = SCOPED_TARGET_ACTIONS[body.action];
    if (targetKey) {
      const targetId = typeof body[targetKey] === "string" ? (body[targetKey] as string) : "";
      if (!targetId) return json({ error: "Employee id is required" }, 400);
      const { data: manages, error: managesErr } = await admin.rpc("manages_employee_recursive", {
        _manager_user: userId,
        _employee_id: targetId,
      });
      if (managesErr) return json({ error: "Couldn't verify your access" }, 500);
      const { data: selfRow } = await admin
        .from("employees")
        .select("id")
        .eq("id", targetId)
        .or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`)
        .maybeSingle();
      if (manages !== true && !selfRow) {
        return json({ error: "You can only manage employees who report to you" }, 403);
      }
    }
  }


  const writeAudit = async (action: string, entityId: string | null, before: unknown, after: unknown) => {
    await admin.from("audit_logs").insert({
      actor_user_id: userId,
      entity: "employees",
      entity_id: entityId,
      action,
      before: before as never,
      after: after as never,
    });
  };

  try {
    if (body.action === "list") {
      const filters = isObject(body.filters) ? body.filters : {};
      const wantsArchived = filters.includeArchived === true;
      // Only MD may view archived employees.
      if (wantsArchived && !roles.has("MD")) {
        return json({ error: "Only Super Admins can view archived employees" }, 403);
      }
      let query = admin
        .from("employees")
        .select(EMPLOYEE_SAFE_COLS)
        .eq("is_deleted", wantsArchived)
        .order("created_at", { ascending: false })
        .limit(500);

      if (!canReadAll) query = query.eq("user_id", userId);
      if (typeof filters.locationId === "string") query = query.eq("location_id", filters.locationId);
      if (typeof filters.intendedRole === "string") query = query.eq("intended_role", filters.intendedRole);
      if (typeof filters.status === "string") query = query.eq("status", filters.status);
      if (typeof filters.search === "string" && filters.search.trim()) {
        const search = `%${filters.search.trim()}%`;
        query = query.or(`first_name.ilike.${search},last_name.ilike.${search},email.ilike.${search},employee_code.ilike.${search}`);
      }

      const { data, error } = await query;
      if (error) throw error;
      return json({ data: (data ?? []).map(normalizeEmployeeRow) });
    }

    if (body.action === "get") {
      if (typeof body.id !== "string") return json({ error: "Employee id is required" }, 400);
      let query = admin.from("employees").select(EMPLOYEE_SAFE_COLS).eq("id", body.id).eq("is_deleted", false);
      if (!canReadAll) query = query.eq("user_id", userId);
      const { data, error } = await query.maybeSingle();
      if (error) throw error;
      return json({ data: normalizeEmployeeRow(data ?? null) });
    }

    if (body.action === "create") {
      if (!canAdmin) return json({ error: "You don't have permission to create employees" }, 403);
      if (!isObject(body.payload)) return json({ error: "Employee details are required" }, 400);

      {
        const p = body.payload as { intended_role?: string | null; reporting_manager_id?: string | null };
        const hierarchyError = await validateManagerAssignment(admin, p.intended_role, p.reporting_manager_id);
        if (hierarchyError) return json({ error: hierarchyError }, 400);
      }



      // If an employee with this email already exists, reuse it when possible
      // (unlinked or soft-deleted from a previous failed attempt) to avoid a
      // hard 409 on the unique email constraint.
      const payloadEmail = typeof (body.payload as { email?: unknown }).email === "string"
        ? ((body.payload as { email: string }).email).trim().toLowerCase()
        : "";
      if (payloadEmail) {
        const { data: existing } = await admin
          .from("employees")
          .select("id, user_id, is_deleted")
          .ilike("email", payloadEmail)
          .maybeSingle();
        if (existing) {
          if (existing.user_id && !existing.is_deleted) {
            return json({ error: "An employee with this email already exists" }, 409);
          }
          const { data: updated, error: updErr } = await admin
            .from("employees")
            .update({ ...body.payload, is_deleted: false })
            .eq("id", existing.id)
            .select(EMPLOYEE_SAFE_COLS)
            .single();
          if (updErr) throw updErr;
          await writeAudit("create_reuse", updated.id, null, updated);
          return json({ data: updated });
        }
      }

      const payload = { ...(body.payload as Record<string, unknown>) };
      if ("biometric_user_id" in payload) {
        const bioId = payload.biometric_user_id;
        const curMeta = isObject(payload.metadata) ? (payload.metadata as Record<string, unknown>) : {};
        payload.metadata = { ...curMeta, biometric_user_id: bioId };
      }

      let data: Record<string, unknown> | null = null;
      let error: unknown = null;

      const res1 = await admin.from("employees").insert(payload).select(EMPLOYEE_SAFE_COLS).single();
      if (res1.error && (res1.error.code === "42703" || res1.error.message?.includes("biometric_user_id"))) {
        delete payload.biometric_user_id;
        const res2 = await admin.from("employees").insert(payload).select(EMPLOYEE_SAFE_COLS).single();
        data = res2.data as Record<string, unknown> | null;
        error = res2.error;
      } else {
        data = res1.data as Record<string, unknown> | null;
        error = res1.error;
      }
      if (error) throw error;
      if (!data) return json({ error: "Failed to create employee" }, 500);
      await writeAudit("create", (data as { id: string }).id, null, data);
      return json({ data: normalizeEmployeeRow(data) });
    }


    if (body.action === "create-auth-user") {
      // Admin creates the login (auth user) for an existing, unlinked employee.
      // Password is generated per user; employee is forced to change on first sign-in.
      // The handle_new_user trigger will auto-link by email.
      if (!canAdmin) return json({ error: "You don't have permission to create logins" }, 403);
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      const employeeId = typeof body.employeeId === "string" ? body.employeeId.trim() : "";
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json({ error: "Please enter a valid email" }, 400);
      }

      // Verify the email matches an existing unlinked employee (so trigger will link).
      let empQuery = admin
        .from("employees")
        .select("id, email, user_id")
        .eq("is_deleted", false)
        .ilike("email", email);
      if (employeeId) empQuery = empQuery.eq("id", employeeId);
      const { data: emp, error: empErr } = await empQuery.maybeSingle();
      if (empErr) throw empErr;
      if (!emp) return json({ error: "No employee found with this email. Create the employee first." }, 404);
      if (emp.user_id) return json({ error: "This employee already has a login" }, 409);

      const temporaryPassword = generateTemporaryPassword();
      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password: temporaryPassword,
        email_confirm: true,
      });
      if (createErr || !created.user) {
        const msg = createErr?.message ?? "Couldn't create the login";
        return json({ error: /already.*registered|exists/i.test(msg) ? "An account with this email already exists" : friendlyPasswordError(msg) }, 400);
      }

      const vaultKey = Deno.env.get("CREDENTIAL_VAULT_KEY") ?? "";
      let encPassword: string | null = null;
      if (vaultKey) {
        const { data: enc } = await admin.rpc("vault_encrypt", { _plain: temporaryPassword, _key: vaultKey });
        if (typeof enc === "string") encPassword = enc;
      }

      // Force password change on first login.
      await admin
        .from("employees")
        .update({
          must_change_password: true,
          login_password_set_at: new Date().toISOString(),
          login_password_set_by: userId,
        })
        .eq("id", emp.id);
      if (encPassword) {
        await admin.from("employee_credentials")
          .upsert({ employee_id: emp.id, login_password_encrypted: encPassword, updated_at: new Date().toISOString() },
            { onConflict: "employee_id" });
      }

      await writeAudit("create_auth_user", emp.id, null, { user_id: created.user.id, email });
      return json({ data: { id: created.user.id, email: created.user.email ?? email, employee_id: emp.id, temporary_password: temporaryPassword } });
    }


    if (body.action === "update") {
      if (!canAdmin) return json({ error: "You don't have permission to update employees" }, 403);
      if (typeof body.id !== "string" || !isObject(body.patch)) return json({ error: "Invalid employee update" }, 400);

      // Block silent re-link via the generic update path. Use the dedicated
      // `link`/`unlink` actions instead so we audit and validate properly.
      if ("user_id" in body.patch) {
        return json({ error: "Use the link or unlink action to change the login" }, 400);
      }

      const { data: before } = await admin.from("employees").select(EMPLOYEE_SAFE_COLS).eq("id", body.id).maybeSingle();

      if ("reporting_manager_id" in body.patch || "intended_role" in body.patch) {
        const patch = body.patch as { intended_role?: string | null; reporting_manager_id?: string | null };
        const nextRole = "intended_role" in patch
          ? patch.intended_role
          : (before as { intended_role?: string | null } | null)?.intended_role;
        const nextManager = "reporting_manager_id" in patch
          ? patch.reporting_manager_id
          : (before as { reporting_manager_id?: string | null } | null)?.reporting_manager_id;
        const hierarchyError = await validateManagerAssignment(admin, nextRole, nextManager);
        if (hierarchyError) return json({ error: hierarchyError }, 400);
      }

      const patch = { ...(body.patch as Record<string, unknown>) };
      if ("biometric_user_id" in patch) {
        const bioId = patch.biometric_user_id;
        const curMeta = isObject(before?.metadata) ? (before.metadata as Record<string, unknown>) : {};
        patch.metadata = { ...curMeta, ...(isObject(patch.metadata) ? (patch.metadata as Record<string, unknown>) : {}), biometric_user_id: bioId };
      }

      let data: Record<string, unknown> | null = null;
      let error: unknown = null;

      const res1 = await admin
        .from("employees")
        .update(patch)
        .eq("id", body.id)
        .select(EMPLOYEE_SAFE_COLS)
        .single();

      if (res1.error && (res1.error.code === "42703" || res1.error.message?.includes("biometric_user_id"))) {
        delete patch.biometric_user_id;
        const res2 = await admin
          .from("employees")
          .update(patch)
          .eq("id", body.id)
          .select(EMPLOYEE_SAFE_COLS)
          .single();
        data = res2.data as Record<string, unknown> | null;
        error = res2.error;
      } else {
        data = res1.data as Record<string, unknown> | null;
        error = res1.error;
      }
      if (error) throw error;
      if (!data) return json({ error: "Failed to update employee" }, 500);

      // Keep the login's actual app role in sync with the HR-assigned role.
      // Without this the user keeps their old permissions everywhere.
      const prevRole = (before as { intended_role?: string | null } | null)?.intended_role ?? null;
      const newRole = (data as { intended_role?: string | null }).intended_role ?? null;
      const linkedUserId = (data as { user_id?: string | null }).user_id ?? null;
      if (linkedUserId && newRole && newRole !== prevRole) {
        if (prevRole === "MD") {
          const { count } = await admin
            .from("user_roles")
            .select("*", { count: "exact", head: true })
            .eq("role", "MD");
          if ((count ?? 0) <= 1) {
            return json({ error: "Cannot change the role of the last Super Admin" }, 400);
          }
        }
        await admin.from("user_roles").delete().eq("user_id", linkedUserId);
        const { error: roleErr } = await admin
          .from("user_roles")
          .insert({ user_id: linkedUserId, role: newRole });
        if (roleErr) throw roleErr;
        await writeAudit("sync_user_role", (data as { id: string }).id, { role: prevRole }, { role: newRole });
      }

      await writeAudit("update", (data as { id: string }).id, before, data);
      return json({ data: normalizeEmployeeRow(data) });
    }


    if (body.action === "soft-delete") {
      if (!canAdmin) return json({ error: "You don't have permission to delete employees" }, 403);
      if (typeof body.id !== "string") return json({ error: "Employee id is required" }, 400);
      const { data: before } = await admin.from("employees").select(EMPLOYEE_SAFE_COLS).eq("id", body.id).maybeSingle();
      if (!before) return json({ error: "Employee not found" }, 404);
      const { error } = await admin.from("employees").update({ is_deleted: true }).eq("id", body.id);
      if (error) throw error;
      await writeAudit("soft_delete", body.id, before, { ...before, is_deleted: true });
      return json({ data: { id: body.id } });
    }

    if (body.action === "register-device") {
      if (!canAdmin) return json({ error: "You don't have permission to manage biometric devices" }, 403);
      const sn = typeof body.serial_number === "string" ? body.serial_number.trim() : "";
      const label = typeof body.label === "string" ? body.label.trim() : "";
      if (!sn || !label) return json({ error: "Serial number and label are required" }, 400);

      const apiKey = typeof body.api_key === "string" ? body.api_key : `adms_${sn}`;
      const hash = await sha256Hex(apiKey);
      const prefix = `apm_${sn.slice(0, 8)}`;

      const { data, error } = await admin
        .from("biometric_devices")
        .upsert(
          {
            serial_number: sn,
            label,
            location_id: typeof body.location_id === "string" ? body.location_id : null,
            vendor: typeof body.vendor === "string" ? body.vendor.trim() : "eSSL",
            notes: typeof body.notes === "string" ? body.notes.trim() : null,
            api_key_hash: hash,
            api_key_prefix: prefix,
            status: "ACTIVE",
          },
          { onConflict: "serial_number" }
        )
        .select("id, serial_number, label, location_id, vendor, api_key_prefix, status, last_seen_at, last_seen_ip, notes, created_at, updated_at")
        .single();

      if (error) return json({ error: error.message }, 400);
      return json({ data: { device: data, api_key: apiKey } });
    }

    if (body.action === "list-devices") {
      const { data, error } = await admin
        .from("biometric_devices")
        .select("id, serial_number, label, location_id, vendor, api_key_prefix, status, last_seen_at, last_seen_ip, notes, created_at, updated_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return json({ data: data ?? [] });
    }

    if (body.action === "update-device-status") {
      if (!canAdmin) return json({ error: "Unauthorized" }, 403);
      const { error } = await admin
        .from("biometric_devices")
        .update({ status: body.status })
        .eq("id", body.id);
      if (error) throw error;
      return json({ data: { ok: true } });
    }

    if (body.action === "delete-device") {
      if (!canAdmin) return json({ error: "Unauthorized" }, 403);
      const { error } = await admin.from("biometric_devices").delete().eq("id", body.id);
      if (error) throw error;
      return json({ data: { ok: true } });
    }

    if (body.action === "restore") {
      // Only MD can restore an archived employee.
      if (!roles.has("MD")) {
        return json({ error: "Only Super Admins can restore archived employees" }, 403);
      }
      if (typeof body.id !== "string") return json({ error: "Employee id is required" }, 400);
      const { data: before } = await admin.from("employees").select(EMPLOYEE_SAFE_COLS).eq("id", body.id).maybeSingle();
      if (!before) return json({ error: "Employee not found" }, 404);
      if (!before.is_deleted) return json({ error: "Employee is not archived" }, 400);
      const { data, error } = await admin
        .from("employees")
        .update({ is_deleted: false })
        .eq("id", body.id)
        .select(EMPLOYEE_SAFE_COLS)
        .single();
      if (error) throw error;
      await writeAudit("restore", body.id, before, data);
      return json({ data });
    }

    if (body.action === "lookup-user") {
      // Resolve a single auth user — used in the profile UI to show the linked
      // email and to support manual selection by email.
      const byId = typeof body.userId === "string" ? body.userId.trim() : "";
      const byEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

      // Non-admins may only look up their own auth user (so the profile page
      // can display their linked email without a 403 blank screen).
      const isSelfLookup = byId && byId === userId;
      if (!canAdmin && !isSelfLookup) {
        return json({ error: "You don't have permission to look up users" }, 403);
      }

      if (byId) {
        if (!UUID_RE.test(byId)) return json({ error: "Invalid user id format" }, 400);
        const { data, error } = await admin.auth.admin.getUserById(byId);
        if (error || !data.user) return json({ data: null });
        return json({ data: { id: data.user.id, email: data.user.email ?? null } });
      }

      if (byEmail) {
        const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
        if (error) return json({ data: null });
        const match = data.users.find((u) => (u.email ?? "").toLowerCase() === byEmail);
        return json({ data: match ? { id: match.id, email: match.email ?? null } : null });
      }

      return json({ error: "Provide a user id or email" }, 400);
    }

    if (body.action === "list-unlinked-users") {
      // Return auth users who don't yet have an employee record linked.
      // Used by HR to triage random signups and link them to an employee.
      if (!canAdmin) return json({ error: "Not allowed" }, 403);
      const { data: linkedRows } = await admin
        .from("employees")
        .select("user_id")
        .not("user_id", "is", null)
        .eq("is_deleted", false);
      const linked = new Set((linkedRows ?? []).map((r) => r.user_id as string));

      const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
      if (error) throw error;
      const unlinked = data.users
        .filter((u) => !linked.has(u.id))
        .map((u) => ({
          id: u.id,
          email: u.email ?? null,
          created_at: u.created_at,
        }))
        .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
      return json({ data: unlinked });
    }


    if (body.action === "link") {
      if (!canAdmin) return json({ error: "You don't have permission to link logins" }, 403);
      if (typeof body.id !== "string") return json({ error: "Employee id is required" }, 400);
      const newUserId = typeof body.userId === "string" ? body.userId.trim() : "";
      if (!UUID_RE.test(newUserId)) return json({ error: "Invalid user" }, 400);
      // Admins may explicitly link a user whose login email differs from the
      // HR record (e.g. personal Gmail signup vs. work email on file). The
      // auto-link on signup still requires an exact email match — this
      // override is admin-only and audited.
      const allowEmailMismatch = body.allowEmailMismatch === true;

      // 1. Load employee
      const { data: emp, error: empErr } = await admin
        .from("employees")
        .select("id, email, user_id")
        .eq("id", body.id)
        .eq("is_deleted", false)
        .maybeSingle();
      if (empErr) throw empErr;
      if (!emp) return json({ error: "Employee not found" }, 404);

      // 2. Already linked? (one employee → one user)
      if (emp.user_id) {
        if (emp.user_id === newUserId) {
          return json({ data: emp });
        }
        return json({ error: "Employee already linked. Unlink first to change the login." }, 409);
      }

      // 3. Verify auth user exists
      const { data: authLookup, error: authErr } = await admin.auth.admin.getUserById(newUserId);
      if (authErr || !authLookup.user) return json({ error: "Invalid user" }, 400);
      const authUser = authLookup.user;

      // 4. One user → one employee (unique constraint protects too, but check
      //    first so we can return a friendly message).
      const { data: existing } = await admin
        .from("employees")
        .select("id")
        .eq("user_id", newUserId)
        .eq("is_deleted", false)
        .maybeSingle();
      if (existing) return json({ error: "User already linked to another employee" }, 409);

      // 5. Email match check (skippable by admins via allowEmailMismatch)
      const emailsMatch =
        !!emp.email &&
        (authUser.email ?? "").toLowerCase() === emp.email.toLowerCase();
      if (!emailsMatch && !allowEmailMismatch) {
        return json({
          error: "EMAIL_MISMATCH",
          details: {
            employee_email: emp.email,
            auth_email: authUser.email ?? null,
          },
        }, 409);
      }

      // 6. Link
      const { data: updated, error: updErr } = await admin
        .from("employees")
        .update({ user_id: newUserId })
        .eq("id", body.id)
        .select(EMPLOYEE_SAFE_COLS)
        .single();
      if (updErr) throw updErr;

      await writeAudit("link_user", body.id, { user_id: null, employee_email: emp.email }, {
        user_id: newUserId,
        auth_email: authUser.email,
        email_mismatch_override: !emailsMatch,
      });
      return json({ data: updated });
    }

    if (body.action === "delete-auth-user") {
      // MD only — permanently deletes the login (auth user) and
      // unlinks any employee record pointing to it. Employee row is kept.
      if (!roles.has("MD")) {
        return json({ error: "Only Super Admins can delete users" }, 403);
      }
      const targetUserId = typeof body.userId === "string" ? body.userId.trim() : "";
      if (!UUID_RE.test(targetUserId)) return json({ error: "Invalid user id" }, 400);
      if (targetUserId === userId) {
        return json({ error: "You can't delete your own account" }, 400);
      }

      // Block deleting the last MD
      const { data: targetRoles } = await admin
        .from("user_roles")
        .select("role")
        .eq("user_id", targetUserId);
      const targetIsSuper = (targetRoles ?? []).some((r) => r.role === "MD");
      if (targetIsSuper) {
        const { count } = await admin
          .from("user_roles")
          .select("*", { count: "exact", head: true })
          .eq("role", "MD");
        if ((count ?? 0) <= 1) {
          return json({ error: "Cannot delete the last Super Admin" }, 400);
        }
      }

      // Unlink any employees pointing at this user (no FK cascade for employees.user_id)
      await admin.from("employees").update({ user_id: null }).eq("user_id", targetUserId);

      const { error: delErr } = await admin.auth.admin.deleteUser(targetUserId);
      if (delErr) return json({ error: delErr.message ?? "Couldn't delete user" }, 400);

      await writeAudit("delete_auth_user", null, { user_id: targetUserId }, null);
      return json({ data: { id: targetUserId } });
    }

    if (body.action === "unlink") {
      if (!canAdmin) return json({ error: "You don't have permission to unlink logins" }, 403);
      if (typeof body.id !== "string") return json({ error: "Employee id is required" }, 400);

      const { data: before, error: beforeErr } = await admin
        .from("employees")
        .select("id, user_id")
        .eq("id", body.id)
        .maybeSingle();
      if (beforeErr) throw beforeErr;
      if (!before) return json({ error: "Employee not found" }, 404);
      if (!before.user_id) return json({ error: "Employee is not linked" }, 400);

      const { data: updated, error: updErr } = await admin
        .from("employees")
        .update({ user_id: null })
        .eq("id", body.id)
        .select(EMPLOYEE_SAFE_COLS)
        .single();
      if (updErr) throw updErr;

      await writeAudit("unlink_user", body.id, { user_id: before.user_id }, { user_id: null });
      return json({ data: updated });
    }

    if (body.action === "set-pin") {
      // HR sets or resets the code+PIN login for an employee.
      // Creates a synthetic auth user (email = <code>@apm-login.local) on
      // first call, updates its password on subsequent calls.
      if (!canAdmin) return json({ error: "You don't have permission to set PINs" }, 403);
      if (typeof body.id !== "string") return json({ error: "Employee id is required" }, 400);

      const rawPin = typeof body.pin === "string" ? body.pin.trim() : "";
      let pin = rawPin;
      if (pin && !/^\d{4,6}$/.test(pin)) {
        return json({ error: "PIN must be 4–6 digits" }, 400);
      }
      if (!pin) {
        // Generate a random 6-digit PIN (avoid leading zero for clarity).
        pin = String(Math.floor(100000 + Math.random() * 900000));
      }
      // Stored Supabase password = PIN + fixed suffix so HIBP doesn't reject
      // short numeric PINs. Same suffix is appended client-side on sign-in.
      const storedPassword = `${pin}·APM-Pin-Guard#7qZ!2`;

      const { data: emp, error: empErr } = await admin
        .from("employees")
        .select("id, employee_code, code_login_user_id, is_deleted")
        .eq("id", body.id)
        .maybeSingle();
      if (empErr) throw empErr;
      if (!emp || emp.is_deleted) return json({ error: "Employee not found" }, 404);
      if (!emp.employee_code) return json({ error: "Employee has no employee code" }, 400);

      const syntheticEmail = `${emp.employee_code.toLowerCase()}@apm-login.local`;
      let codeLoginUserId = emp.code_login_user_id as string | null;

      async function findUserByEmail(email: string): Promise<string | null> {
        // Paginate auth users to find the synthetic account if it already exists
        // (e.g. from an earlier set-pin run where the employees row update failed,
        // or a disable-code-login that couldn't delete the auth user).
        for (let page = 1; page <= 20; page++) {
          const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
          if (error) throw error;
          const hit = data.users.find((u) => (u.email ?? "").toLowerCase() === email.toLowerCase());
          if (hit) return hit.id;
          if (data.users.length < 200) break;
        }
        return null;
      }

      if (!codeLoginUserId) {
        const { data: created, error: createErr } = await admin.auth.admin.createUser({
          email: syntheticEmail,
          password: storedPassword,
          email_confirm: true,
        });
        if (createErr || !created?.user) {
          // Likely "already been registered" — reuse the existing synthetic user.
          const existingId = await findUserByEmail(syntheticEmail);
          if (!existingId) {
            return json({ error: createErr?.message ?? "Couldn't create login" }, 400);
          }
          const { error: updErr } = await admin.auth.admin.updateUserById(existingId, {
            password: storedPassword,
          });
          if (updErr) return json({ error: updErr.message ?? "Couldn't update PIN" }, 400);
          codeLoginUserId = existingId;
        } else {
          codeLoginUserId = created.user.id;
        }
      } else {
        const { error: updErr } = await admin.auth.admin.updateUserById(codeLoginUserId, {
          password: storedPassword,
        });
        if (updErr) return json({ error: updErr.message ?? "Couldn't update PIN" }, 400);
      }

      // Encrypt PIN for admin reveal (best-effort — reveal is graceful if key missing)
      const vaultKey = Deno.env.get("CREDENTIAL_VAULT_KEY") ?? "";
      let pinEncrypted: string | null = null;
      if (vaultKey) {
        const { data: enc } = await admin.rpc("vault_encrypt", { _plain: pin, _key: vaultKey });
        if (typeof enc === "string") pinEncrypted = enc;
      }

      const { error: empUpdErr } = await admin
        .from("employees")
        .update({
          code_login_enabled: true,
          code_login_user_id: codeLoginUserId,
          pin_set_at: new Date().toISOString(),
          pin_set_by: userId,
        })
        .eq("id", body.id);
      if (empUpdErr) throw empUpdErr;
      if (pinEncrypted) {
        await admin.from("employee_credentials")
          .upsert({ employee_id: body.id, pin_encrypted: pinEncrypted, updated_at: new Date().toISOString() },
            { onConflict: "employee_id" });
      }

      await writeAudit("set_pin", body.id, null, { code_login_user_id: codeLoginUserId });
      return json({ data: { pin } });
    }

    if (body.action === "reveal-pin") {
      if (!canAdmin) return json({ error: "You don't have permission" }, 403);
      if (typeof body.id !== "string") return json({ error: "Employee id is required" }, 400);
      const vaultKey = Deno.env.get("CREDENTIAL_VAULT_KEY") ?? "";
      if (!vaultKey) return json({ error: "Credential vault not configured" }, 500);

      const { data: emp, error: empErr } = await admin
        .from("employees")
        .select("id, employee_code, code_login_enabled")
        .eq("id", body.id)
        .maybeSingle();
      if (empErr) throw empErr;
      if (!emp) return json({ error: "Employee not found" }, 404);
      const { data: cred } = await admin
        .from("employee_credentials")
        .select("pin_encrypted")
        .eq("employee_id", body.id)
        .maybeSingle();
      if (!emp.code_login_enabled || !cred?.pin_encrypted) {
        return json({ data: { pin: null, reason: "no_pin_on_file" } });
      }
      const { data: plain, error: decErr } = await admin.rpc("vault_decrypt", {
        _cipher: cred.pin_encrypted,
        _key: vaultKey,
      });
      if (decErr) return json({ error: "Couldn't decrypt PIN" }, 500);
      await writeAudit("reveal_pin", body.id, null, { employee_code: emp.employee_code });
      return json({ data: { pin: plain ?? null } });
    }

    if (body.action === "set-email") {
      // Change the email address the employee signs in with.
      if (!canAdmin) return json({ error: "You don't have permission" }, 403);
      if (typeof body.id !== "string") return json({ error: "Employee id is required" }, 400);
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) {
        return json({ error: "Enter a valid email address" }, 400);
      }

      const { data: emp, error: empErr } = await admin
        .from("employees")
        .select("id, user_id")
        .eq("id", body.id)
        .maybeSingle();
      if (empErr) throw empErr;
      if (!emp) return json({ error: "Employee not found" }, 404);
      if (!emp.user_id) return json({ error: "Employee has no email login linked" }, 400);

      const { error: authErr } = await admin.auth.admin.updateUserById(emp.user_id, {
        email,
        email_confirm: true,
      });
      if (authErr) {
        const msg = (authErr.message ?? "").toLowerCase();
        return json(
          { error: msg.includes("already") ? "That email is already in use by another login." : "Couldn't update the login email" },
          400,
        );
      }

      await admin.from("employees").update({ email }).eq("id", body.id);
      await writeAudit("set_email", body.id, null, { user_id: emp.user_id, email });
      return json({ data: { ok: true, email } });
    }

    if (body.action === "set-password") {
      // HR sets/resets the email login password for the linked auth user, and
      // stores an encrypted copy in the vault so admins can view it later.
      if (!canAdmin) return json({ error: "You don't have permission" }, 403);
      if (typeof body.id !== "string") return json({ error: "Employee id is required" }, 400);
      const password = typeof body.password === "string" ? body.password : "";
      if (password.length < 6) return json({ error: "Password must be at least 6 characters" }, 400);

      const { data: emp, error: empErr } = await admin
        .from("employees")
        .select("id, user_id")
        .eq("id", body.id)
        .maybeSingle();
      if (empErr) throw empErr;
      if (!emp) return json({ error: "Employee not found" }, 404);
      if (!emp.user_id) return json({ error: "Employee has no email login linked" }, 400);

      const { error: authErr } = await admin.auth.admin.updateUserById(emp.user_id, { password });
      if (authErr) return json({ error: friendlyPasswordError(authErr.message ?? "Couldn't update password") }, 400);

      const vaultKey = Deno.env.get("CREDENTIAL_VAULT_KEY") ?? "";
      let encPassword: string | null = null;
      if (vaultKey) {
        const { data: enc } = await admin.rpc("vault_encrypt", { _plain: password, _key: vaultKey });
        if (typeof enc === "string") encPassword = enc;
      }

      await admin
        .from("employees")
        .update({
          login_password_set_at: new Date().toISOString(),
          login_password_set_by: userId,
        })
        .eq("id", body.id);
      if (encPassword) {
        await admin.from("employee_credentials")
          .upsert({ employee_id: body.id, login_password_encrypted: encPassword, updated_at: new Date().toISOString() },
            { onConflict: "employee_id" });
      }

      await writeAudit("set_password", body.id, null, { user_id: emp.user_id });
      return json({ data: { ok: true } });
    }

    if (body.action === "reveal-password") {
      if (!canAdmin) return json({ error: "You don't have permission" }, 403);
      if (typeof body.id !== "string") return json({ error: "Employee id is required" }, 400);
      const vaultKey = Deno.env.get("CREDENTIAL_VAULT_KEY") ?? "";
      if (!vaultKey) return json({ error: "Credential vault not configured" }, 500);

      const { data: emp, error: empErr } = await admin
        .from("employees")
        .select("id, user_id")
        .eq("id", body.id)
        .maybeSingle();
      if (empErr) throw empErr;
      if (!emp) return json({ error: "Employee not found" }, 404);
      if (!emp.user_id) return json({ data: { password: null, reason: "no_login" } });
      const { data: cred } = await admin
        .from("employee_credentials")
        .select("login_password_encrypted")
        .eq("employee_id", body.id)
        .maybeSingle();
      if (!cred?.login_password_encrypted) {
        return json({ data: { password: null, reason: "not_on_file" } });
      }
      const { data: plain, error: decErr } = await admin.rpc("vault_decrypt", {
        _cipher: cred.login_password_encrypted,
        _key: vaultKey,
      });
      if (decErr) return json({ error: "Couldn't decrypt password" }, 500);
      await writeAudit("reveal_password", body.id, null, { user_id: emp.user_id });
      return json({ data: { password: plain ?? null } });
    }

    if (body.action === "disable-code-login") {
      if (!canAdmin) return json({ error: "You don't have permission" }, 403);
      if (typeof body.id !== "string") return json({ error: "Employee id is required" }, 400);

      const { data: emp, error: empErr } = await admin
        .from("employees")
        .select("id, code_login_user_id")
        .eq("id", body.id)
        .maybeSingle();
      if (empErr) throw empErr;
      if (!emp) return json({ error: "Employee not found" }, 404);

      // Delete the synthetic auth user so the PIN immediately stops working.
      if (emp.code_login_user_id) {
        await admin.auth.admin.deleteUser(emp.code_login_user_id).catch(() => {});
      }

      const { data: updated, error: updErr } = await admin
        .from("employees")
        .update({
          code_login_enabled: false,
          code_login_user_id: null,
          pin_set_at: null,
          pin_set_by: null,
        })
        .eq("id", body.id)
        .select(EMPLOYEE_SAFE_COLS)
        .single();
      if (updErr) throw updErr;

      await writeAudit("disable_code_login", body.id, { code_login_user_id: emp.code_login_user_id }, null);
      return json({ data: updated });
    }

    if (body.action === "clear-all-unlinked") {
      // MD only — hard-deletes every auth user that is not linked to an
      // employee. Used to wipe stale pending signups before a bulk upload.
      if (!roles.has("MD")) return json({ error: "Only Super Admins can clear pending signups" }, 403);

      const { data: linkedRows } = await admin
        .from("employees")
        .select("user_id, code_login_user_id")
        .eq("is_deleted", false);
      const linked = new Set<string>();
      for (const r of linkedRows ?? []) {
        if (r.user_id) linked.add(r.user_id as string);
        if (r.code_login_user_id) linked.add(r.code_login_user_id as string);
      }

      let deleted = 0;
      const failed: Array<{ id: string; error: string }> = [];
      for (let page = 1; page <= 20; page++) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
        if (error) throw error;
        for (const u of data.users) {
          if (linked.has(u.id) || u.id === userId) continue;
          try {
            await admin.from("user_roles").delete().eq("user_id", u.id);
          } catch (_) { /* ignore */ }
          const { error: delErr } = await admin.auth.admin.deleteUser(u.id);
          if (delErr) failed.push({ id: u.id, error: delErr.message });
          else deleted += 1;
        }
        if (data.users.length < 200) break;
      }
      await writeAudit("clear_all_unlinked", null, null, { deleted, failed: failed.length });
      return json({ data: { deleted, failed } });
    }

    if (body.action === "bulk-provision-login") {
      // Create (or update) a synthetic auth user for a freshly bulk-uploaded
      // employee so they can sign in with APM code + a shared default 4-digit
      // PIN. The PIN is stored as `<pin> + APM guard suffix` in Supabase Auth
      // (same trick as set-pin) so short numeric PINs pass min-length/HIBP.
      // Marks employees.must_change_password so the app forces the employee to
      // pick their own PIN on first login.
      if (!canAdmin) return json({ error: "You don't have permission" }, 403);
      if (typeof body.id !== "string") return json({ error: "Employee id is required" }, 400);
      const pin = typeof body.password === "string" ? body.password.trim() : "";
      if (!/^\d{4,6}$/.test(pin)) return json({ error: "PIN must be 4–6 digits" }, 400);
      const storedPassword = `${pin}·APM-Pin-Guard#7qZ!2`;

      const { data: emp, error: empErr } = await admin
        .from("employees")
        .select("id, employee_code, code_login_user_id, is_deleted")
        .eq("id", body.id)
        .maybeSingle();
      if (empErr) throw empErr;
      if (!emp || emp.is_deleted) return json({ error: "Employee not found" }, 404);
      if (!emp.employee_code) return json({ error: "Employee has no employee code" }, 400);

      const syntheticEmail = `${emp.employee_code.toLowerCase()}@apm-login.local`;
      let codeLoginUserId = emp.code_login_user_id as string | null;

      async function findUserByEmail(email: string): Promise<string | null> {
        for (let page = 1; page <= 20; page++) {
          const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
          if (error) throw error;
          const hit = data.users.find((u) => (u.email ?? "").toLowerCase() === email.toLowerCase());
          if (hit) return hit.id;
          if (data.users.length < 200) break;
        }
        return null;
      }

      if (!codeLoginUserId) {
        const { data: created, error: createErr } = await admin.auth.admin.createUser({
          email: syntheticEmail,
          password: storedPassword,
          email_confirm: true,
        });
        if (createErr || !created?.user) {
          const existingId = await findUserByEmail(syntheticEmail);
          if (!existingId) return json({ error: createErr?.message ?? "Couldn't create login" }, 400);
          const { error: updErr } = await admin.auth.admin.updateUserById(existingId, { password: storedPassword });
          if (updErr) return json({ error: updErr.message ?? "Couldn't set PIN" }, 400);
          codeLoginUserId = existingId;
        } else {
          codeLoginUserId = created.user.id;
        }
      } else {
        const { error: updErr } = await admin.auth.admin.updateUserById(codeLoginUserId, { password: storedPassword });
        if (updErr) return json({ error: updErr.message ?? "Couldn't set PIN" }, 400);
      }

      // Encrypt PIN for admin reveal (best-effort — reveal is graceful if key missing).
      const vaultKey = Deno.env.get("CREDENTIAL_VAULT_KEY") ?? "";
      let pinEncrypted: string | null = null;
      if (vaultKey) {
        const { data: enc } = await admin.rpc("vault_encrypt", { _plain: pin, _key: vaultKey });
        if (typeof enc === "string") pinEncrypted = enc;
      }

      const { error: empUpdErr } = await admin
        .from("employees")
        .update({
          code_login_enabled: true,
          code_login_user_id: codeLoginUserId,
          must_change_password: true,
          pin_set_at: new Date().toISOString(),
          pin_set_by: userId,
        })
        .eq("id", body.id);
      if (empUpdErr) throw empUpdErr;
      if (pinEncrypted) {
        await admin.from("employee_credentials")
          .upsert({ employee_id: body.id, pin_encrypted: pinEncrypted, updated_at: new Date().toISOString() },
            { onConflict: "employee_id" });
      }

      await writeAudit("bulk_provision_login", body.id, null, { code_login_user_id: codeLoginUserId });
      return json({ data: { identifier: emp.employee_code, secret: pin } });
    }

    if (body.action === "set-my-pin") {
      // Self-service — the currently signed-in code-login user picks their own
      // 4-6 digit PIN. Rewrites the synthetic auth password to
      // `<pin>+guard suffix`, encrypts the plain PIN for admin reveal, and
      // clears the must_change_password flag.
      const pin = typeof body.pin === "string" ? body.pin.trim() : "";
      if (!/^\d{4,6}$/.test(pin)) return json({ error: "PIN must be 4–6 digits" }, 400);

      const { data: emp, error: empErr } = await admin
        .from("employees")
        .select("id, code_login_user_id, must_change_password")
        .eq("code_login_user_id", userId)
        .eq("is_deleted", false)
        .maybeSingle();
      if (empErr) throw empErr;
      if (!emp || !emp.code_login_user_id) {
        return json({ error: "PIN reset is only available for APM-code logins" }, 400);
      }

      const storedPassword = `${pin}·APM-Pin-Guard#7qZ!2`;
      const { error: updErr } = await admin.auth.admin.updateUserById(emp.code_login_user_id, {
        password: storedPassword,
      });
      if (updErr) return json({ error: updErr.message ?? "Couldn't update PIN" }, 400);

      const vaultKey = Deno.env.get("CREDENTIAL_VAULT_KEY") ?? "";
      let pinEncrypted: string | null = null;
      if (vaultKey) {
        const { data: enc } = await admin.rpc("vault_encrypt", { _plain: pin, _key: vaultKey });
        if (typeof enc === "string") pinEncrypted = enc;
      }

      const { error: empUpdErr } = await admin
        .from("employees")
        .update({
          must_change_password: false,
          pin_set_at: new Date().toISOString(),
          pin_set_by: userId,
        })
        .eq("id", emp.id);
      if (empUpdErr) throw empUpdErr;
      if (pinEncrypted) {
        await admin.from("employee_credentials")
          .upsert({ employee_id: emp.id, pin_encrypted: pinEncrypted, updated_at: new Date().toISOString() },
            { onConflict: "employee_id" });
      }

      await writeAudit("set_my_pin", emp.id, null, { self: true });
      return json({ data: { ok: true } });
    }

    if (body.action === "clear-must-change-password") {
      // Self-service — clears the flag for the caller's own employee row.
      // Used by the email-login change-password flow.
      const { data: emp } = await admin
        .from("employees")
        .select("id")
        .or(`user_id.eq.${userId},code_login_user_id.eq.${userId}`)
        .eq("is_deleted", false)
        .maybeSingle();
      if (!emp) return json({ error: "No employee record" }, 404);
      const { error: updErr } = await admin
        .from("employees")
        .update({ must_change_password: false })
        .eq("id", emp.id);
      if (updErr) throw updErr;
      return json({ data: { ok: true } });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("employees-admin failed", error);
    return json({ error: friendlyError(error) }, 400);
  }
});

function friendlyError(error: unknown): string {
  const err = error as { message?: string; code?: string; details?: string } | undefined;
  const msg = (err?.message ?? "").toLowerCase();
  const details = (err?.details ?? "").toLowerCase();
  const haystack = `${msg} ${details}`;

  if (haystack.includes("employees_email_active_uidx") ||
      haystack.includes("employees_email_key") ||
      (haystack.includes("duplicate key") && haystack.includes("email"))) {
    return "Employee already exists";
  }
  if (haystack.includes("employees_user_id_key") ||
      (haystack.includes("duplicate key") && haystack.includes("user_id"))) {
    return "User already linked to another employee";
  }
  if (haystack.includes("employees_employee_code_active_uidx") ||
      haystack.includes("employees_employee_code_key")) {
    return "This employee code is already in use";
  }
  if (haystack.includes("own manager") || haystack.includes("cannot be their own manager")) {
    return "Employee cannot be their own manager";
  }
  if (haystack.includes("own reporting tree") || haystack.includes("cycle")) {
    return "Cannot assign a manager from this employee's own reporting line";
  }
  if (haystack.includes("manager does not exist") || haystack.includes("foreign_key")) {
    return "Invalid reporting manager";
  }
  if (haystack.includes("cannot be re-linked")) {
    return "Employee is already linked. Unlink first.";
  }
  return "Something went wrong. Try again.";
}
