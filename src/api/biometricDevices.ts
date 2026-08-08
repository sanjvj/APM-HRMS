import { supabase } from "./client";
import { toAppError } from "@/lib/errors";

export interface BiometricDevice {
  id: string;
  serial_number: string;
  label: string;
  location_id: string | null;
  vendor: string | null;
  api_key_prefix: string;
  status: "ACTIVE" | "PAUSED" | "REVOKED";
  last_seen_at: string | null;
  last_seen_ip: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateDeviceInput {
  serial_number: string;
  label: string;
  location_id?: string | null;
  vendor?: string | null;
  notes?: string | null;
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function generateApiKey(): string {
  // 32-byte url-safe random string
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function listDevices(): Promise<BiometricDevice[]> {
  const { data, error } = await supabase
    .from("biometric_devices")
    .select("id, serial_number, label, location_id, vendor, api_key_prefix, status, last_seen_at, last_seen_ip, notes, created_at, updated_at")
    .order("created_at", { ascending: false });
  if (error) throw toAppError(error);
  return (data ?? []) as BiometricDevice[];
}

/** Returns the raw API key ONCE so it can be shown to the user. */
export async function createDevice(
  input: CreateDeviceInput,
): Promise<{ device: BiometricDevice; api_key: string }> {
  const sn = input.serial_number.trim();
  const apiKey = `adms_${sn}`;
  const hash = await sha256Hex(apiKey);
  const prefix = `apm_${sn.slice(0, 8)}`;
  const { data, error } = await supabase
    .from("biometric_devices")
    .insert({
      serial_number: sn,
      label: input.label.trim(),
      location_id: input.location_id ?? null,
      vendor: input.vendor?.trim() || null,
      notes: input.notes?.trim() || null,
      api_key_hash: hash,
      api_key_prefix: prefix,
    })
    .select()
    .single();
  if (error) throw toAppError(error, "Couldn't register device.");
  return { device: data as BiometricDevice, api_key: apiKey };
}

export async function updateDeviceStatus(
  id: string,
  status: BiometricDevice["status"],
): Promise<void> {
  const { data: dev } = await supabase
    .from("biometric_devices")
    .select("serial_number")
    .eq("id", id)
    .maybeSingle();

  const patch: Record<string, unknown> = { status };
  if (dev?.serial_number) {
    const apiKey = `adms_${dev.serial_number}`;
    patch.api_key_hash = await sha256Hex(apiKey);
  }

  const { error } = await supabase
    .from("biometric_devices")
    .update(patch)
    .eq("id", id);
  if (error) throw toAppError(error);
}

export async function deleteDevice(id: string): Promise<void> {
  const { error } = await supabase.from("biometric_devices").delete().eq("id", id);
  if (error) throw toAppError(error);
}

/** Issues a new key and returns it. Old key stops working immediately. */
export async function rotateDeviceKey(id: string): Promise<string> {
  const apiKey = generateApiKey();
  const hash = await sha256Hex(apiKey);
  const prefix = `apm_${apiKey.slice(0, 8)}`;
  const { error } = await supabase
    .from("biometric_devices")
    .update({ api_key_hash: hash, api_key_prefix: prefix })
    .eq("id", id);
  if (error) throw toAppError(error);
  return apiKey;
}

export interface RecentPunch {
  id: string;
  serial_number: string;
  employee_code: string;
  employee_id: string | null;
  punch_time: string;
  direction: "IN" | "OUT" | "UNKNOWN";
  processed: boolean;
  process_error: string | null;
  received_at: string;
}

export async function listRecentPunches(limit = 50): Promise<RecentPunch[]> {
  const { data, error } = await supabase
    .from("biometric_punches_raw")
    .select("id, serial_number, employee_code, employee_id, punch_time, direction, processed, process_error, received_at")
    .order("received_at", { ascending: false })
    .limit(limit);
  if (error) throw toAppError(error);
  return (data ?? []) as RecentPunch[];
}
