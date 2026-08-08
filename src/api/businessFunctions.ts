import { supabase } from "./client";
import { toAppError } from "@/lib/errors";
import type { BusinessFunction, Tables } from "@/types/domain";

export async function listBusinessFunctions(includeInactive = false): Promise<BusinessFunction[]> {
  let q = supabase.from("business_functions").select("*").order("name");
  if (!includeInactive) q = q.eq("is_active", true);
  const { data, error } = await q;
  if (error) throw toAppError(error);
  return data ?? [];
}

export async function createBusinessFunction(
  payload: Pick<Tables["business_functions"]["Insert"], "name" | "code" | "description">,
): Promise<BusinessFunction> {
  const { data, error } = await supabase.from("business_functions").insert(payload).select("*").single();
  if (error) throw toAppError(error);
  return data;
}

export async function updateBusinessFunction(
  id: string,
  patch: Tables["business_functions"]["Update"],
): Promise<BusinessFunction> {
  const { data, error } = await supabase
    .from("business_functions")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw toAppError(error);
  return data;
}

export async function deleteBusinessFunction(id: string): Promise<void> {
  // Soft delete by deactivating.
  const { error } = await supabase.from("business_functions").update({ is_active: false }).eq("id", id);
  if (error) throw toAppError(error);
}
