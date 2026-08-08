import { supabase } from "./client";
import { toAppError } from "@/lib/errors";

/**
 * Resolves an employee code + PIN to the synthetic auth email used for
 * Supabase password sign-in. The 4-6 digit PIN is transformed with the guard
 * suffix before sign-in (matches the way set-pin / bulk-provision-login
 * store the password). Bulk-provisioned accounts start with the default PIN
 * "2026" and are forced to pick their own on first login.
 */
const PIN_RE = /^\d{4,6}$/;

export async function signInWithCodeAndPin(code: string, secret: string): Promise<void> {
  const { data, error } = await supabase.functions.invoke<{
    email?: string;
    mode?: "pin" | "password";
    error?: string;
  }>("code-login-resolve", { body: { code, pin: secret } });
  if (error) throw toAppError(error, "Invalid employee code or password");
  if (!data?.email) throw new Error(data?.error ?? "Invalid employee code or password");

  const isPin = PIN_RE.test(secret);
  const password = isPin ? `${secret}·APM-Pin-Guard#7qZ!2` : secret;

  const { error: signInErr } = await supabase.auth.signInWithPassword({
    email: data.email,
    password,
  });
  if (signInErr) throw new Error("Invalid employee code or password");
}
