import { supabase } from "./client";
import { toAppError } from "@/lib/errors";
import type { Location, Tables } from "@/types/domain";

export async function listLocations(includeInactive = false): Promise<Location[]> {
  let q = supabase.from("locations").select("*").order("name");
  if (!includeInactive) q = q.eq("is_active", true);
  const { data, error } = await q;
  if (error) throw toAppError(error);
  return data ?? [];
}

export async function createLocation(
  payload: Pick<Tables["locations"]["Insert"], "name" | "code" | "city" | "state" | "address">,
): Promise<Location> {
  const { data, error } = await supabase.from("locations").insert(payload).select("*").single();
  if (error) throw toAppError(error);
  return data;
}

export async function updateLocation(
  id: string,
  patch: Tables["locations"]["Update"],
): Promise<Location> {
  const { data, error } = await supabase.from("locations").update(patch).eq("id", id).select("*").single();
  if (error) throw toAppError(error);
  return data;
}

export async function deleteLocation(id: string): Promise<void> {
  // Soft delete by deactivating to preserve referential integrity with employees.
  const { error } = await supabase.from("locations").update({ is_active: false }).eq("id", id);
  if (error) throw toAppError(error);
}
