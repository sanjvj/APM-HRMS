import { supabase } from "./client";
import { toAppError } from "@/lib/errors";

export interface EnumOption {
  value: string;
  label: string;
  sort?: number;
}

export interface SystemConfigRow {
  id: string;
  key: string;
  value: unknown;
  scope: string;
  scope_id: string | null;
  description: string | null;
  is_active: boolean;
  updated_at: string;
}

/**
 * Fetch a list of selectable options stored in `system_config` under
 * `enum_options.<name>` (GLOBAL scope).
 */
export async function getEnumOptions(name: string): Promise<EnumOption[]> {
  const key = `enum_options.${name}`;
  const { data, error } = await supabase
    .from("system_config")
    .select("value")
    .eq("scope", "GLOBAL")
    .eq("key", key)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw toAppError(error);
  const raw = (data?.value ?? []) as unknown;
  if (!Array.isArray(raw)) return [];
  return (raw as EnumOption[])
    .filter((o) => o && typeof o.value === "string")
    .map((o) => ({ value: o.value, label: o.label ?? o.value, sort: o.sort ?? 0 }))
    .sort((a, b) => (a.sort! - b.sort!) || a.label.localeCompare(b.label));
}

/** List all GLOBAL config rows whose key starts with the given prefix. */
export async function listConfigByPrefix(prefix: string): Promise<SystemConfigRow[]> {
  const { data, error } = await supabase
    .from("system_config")
    .select("*")
    .eq("scope", "GLOBAL")
    .like("key", `${prefix}%`)
    .order("key");
  if (error) throw toAppError(error);
  return (data ?? []) as SystemConfigRow[];
}

/**
 * Upsert a single GLOBAL config value.
 *
 * Implemented as a select-then-update/insert because PostgREST's `onConflict`
 * cannot target the partial unique index that enforces uniqueness when
 * `scope_id IS NULL`. The partial index still guards against races at the DB
 * level.
 */
export async function upsertGlobalConfig(key: string, value: unknown, description?: string): Promise<void> {
  const existing = await supabase
    .from("system_config")
    .select("id")
    .eq("scope", "GLOBAL")
    .is("scope_id", null)
    .eq("key", key)
    .maybeSingle();
  if (existing.error) throw toAppError(existing.error, "Couldn't save setting. Please try again.");

  if (existing.data?.id) {
    const { error } = await supabase
      .from("system_config")
      .update({
        value: value as never,
        is_active: true,
        ...(description !== undefined ? { description } : {}),
      })
      .eq("id", existing.data.id);
    if (error) throw toAppError(error, "Couldn't save setting. Please try again.");
    return;
  }

  const { error } = await supabase
    .from("system_config")
    .insert({
      key,
      value: value as never,
      scope: "GLOBAL",
      scope_id: null,
      is_active: true,
      description: description ?? null,
    });
  if (error) throw toAppError(error, "Couldn't save setting. Please try again.");
}

/** Bulk upsert. Each entry written individually to keep RLS clear. */
export async function upsertManyGlobalConfig(entries: Array<{ key: string; value: unknown }>): Promise<void> {
  for (const e of entries) {
    await upsertGlobalConfig(e.key, e.value);
  }
}
