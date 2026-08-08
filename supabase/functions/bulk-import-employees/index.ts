// One-shot admin endpoint that bulk-creates employees with Code+PIN logins.
// Gated by a shared BULK_IMPORT_TOKEN header — meant for a HR migration run,
// not for regular app traffic.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-bulk-import-token",
};

const PIN_SUFFIX = "·APM-Pin-Guard#7qZ!2";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function randomPin(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

interface RowInput {
  first_name: string;
  last_name: string;
  phone?: string | null;
  biometric_user_id?: string | null;
  designation?: string | null;
  employment_type?: "NR" | "R";
  intended_role?: "IC" | "MANAGER" | "LEADER";
  location_id?: string | null;
  business_function_id?: string | null;
  date_of_joining?: string | null;
  date_of_birth?: string | null;
  is_legacy_employee?: boolean;
  metadata?: Record<string, unknown>;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const expected = Deno.env.get("BULK_IMPORT_TOKEN") ?? "";
    const got = req.headers.get("x-bulk-import-token") ?? "";
    if (!expected || got !== expected) return json({ error: "Unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const rows: RowInput[] = Array.isArray(body?.rows) ? body.rows : [];
    if (rows.length === 0) return json({ error: "No rows" }, 400);

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );
    const vaultKey = Deno.env.get("CREDENTIAL_VAULT_KEY") ?? "";

    // Build a one-shot lookup of existing synthetic auth users so reruns are idempotent.
    const existingByEmail = new Map<string, string>();
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
      if (error) break;
      const users = data?.users ?? [];
      for (const u of users) {
        if (u.email?.toLowerCase().endsWith("@apm-login.local")) {
          existingByEmail.set(u.email.toLowerCase(), u.id);
        }
      }
      if (users.length < 200) break;
    }

    const results: Array<Record<string, unknown>> = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      try {
        const insertPayload = {
          first_name: r.first_name,
          last_name: r.last_name || ".",
          phone: r.phone ?? null,
          biometric_user_id: r.biometric_user_id ?? null,
          designation: r.designation ?? null,
          employment_type: r.employment_type ?? "NR",
          intended_role: r.intended_role ?? "IC",
          location_id: r.location_id ?? null,
          business_function_id: r.business_function_id ?? null,
          date_of_joining: r.date_of_joining ?? new Date().toISOString().slice(0, 10),
          date_of_birth: r.date_of_birth ?? null,
          is_legacy_employee: r.is_legacy_employee ?? true,
          lifecycle_stage: "TRAINING",
          status: "ACTIVE",
          metadata: r.metadata ?? {},
        };
        const { data: emp, error: insErr } = await admin
          .from("employees")
          .insert(insertPayload)
          .select("id, employee_code, first_name, last_name")
          .single();
        if (insErr) throw insErr;

        const pin = randomPin();
        const syntheticEmail = `${emp.employee_code.toLowerCase()}@apm-login.local`;
        let authUserId = existingByEmail.get(syntheticEmail) ?? null;

        if (authUserId) {
          await admin.auth.admin.updateUserById(authUserId, {
            password: `${pin}${PIN_SUFFIX}`,
          });
        } else {
          const { data: created, error: createErr } = await admin.auth.admin.createUser({
            email: syntheticEmail,
            password: `${pin}${PIN_SUFFIX}`,
            email_confirm: true,
            user_metadata: { synthetic_pin_login: true, employee_id: emp.id },
          });
          if (createErr) throw createErr;
          authUserId = created.user?.id ?? null;
        }
        if (!authUserId) throw new Error("Could not provision auth user");

        let pinEncrypted: string | null = null;
        if (vaultKey) {
          const { data: enc } = await admin.rpc("vault_encrypt", { _plain: pin, _key: vaultKey });
          if (typeof enc === "string") pinEncrypted = enc;
        }

        const { error: linkErr } = await admin
          .from("employees")
          .update({
            code_login_enabled: true,
            code_login_user_id: authUserId,
            pin_set_at: new Date().toISOString(),
          })
          .eq("id", emp.id);
        if (linkErr) throw linkErr;
        if (pinEncrypted) {
          await admin.from("employee_credentials")
            .upsert({ employee_id: emp.id, pin_encrypted: pinEncrypted, updated_at: new Date().toISOString() },
              { onConflict: "employee_id" });
        }

        results.push({
          ok: true,
          row: i,
          employee_code: emp.employee_code,
          name: `${emp.first_name} ${emp.last_name}`.trim(),
          pin,
        });
      } catch (err) {
        results.push({
          ok: false,
          row: i,
          name: `${r.first_name} ${r.last_name ?? ""}`.trim(),
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const ok = results.filter((r) => r.ok).length;
    return json({ total: rows.length, imported: ok, failed: rows.length - ok, results });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});
