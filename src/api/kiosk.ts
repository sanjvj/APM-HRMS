import { supabase } from "./client";
import { toAppError } from "@/lib/errors";

async function call<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T & { error?: string }>("kiosk-pin", {
    body: { action, ...payload },
  });
  if (error) throw toAppError(error, "Kiosk PIN request failed");
  if (data && typeof data === "object" && "error" in data && (data as { error?: string }).error) {
    throw new Error((data as { error: string }).error);
  }
  return data as T;
}

export const kioskPinApi = {
  status: () => call<{ configured: boolean }>("status"),
  verify: (pin: string) => call<{ ok: boolean; error?: string; session_token?: string; expires_at?: string }>("verify", { pin }),
  set: (pin: string) => call<{ ok: boolean }>("set", { pin }),
};
