import { supabase } from "./client";
import { toAppError } from "@/lib/errors";
import type { Shift, EmployeeShift } from "@/types/domain";

export async function listShifts(): Promise<Shift[]> {
  const { data, error } = await supabase
    .from("shifts")
    .select("*")
    .eq("is_active", true)
    .order("start_time");
  if (error) throw toAppError(error);
  return data ?? [];
}

export async function listEmployeeShifts(employeeId: string): Promise<EmployeeShift[]> {
  const { data, error } = await supabase
    .from("employee_shifts")
    .select("*")
    .eq("employee_id", employeeId)
    .order("effective_from", { ascending: false });
  if (error) throw toAppError(error);
  return data ?? [];
}

export async function getCurrentEmployeeShift(employeeId: string): Promise<(EmployeeShift & { shift: Shift | null }) | null> {
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("employee_shifts")
    .select("*, shift:shift_id(*)")
    .eq("employee_id", employeeId)
    .lte("effective_from", today)
    .or(`effective_to.is.null,effective_to.gte.${today}`)
    .order("effective_from", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw toAppError(error);
  return (data as unknown as (EmployeeShift & { shift: Shift | null }) | null) ?? null;
}

export async function assignShift(input: {
  employee_id: string;
  shift_id: string;
  effective_from: string;
  effective_to?: string | null;
}): Promise<EmployeeShift> {
  const { data, error } = await supabase
    .from("employee_shifts")
    .insert(input)
    .select("*")
    .single();
  if (error) throw toAppError(error);
  return data;
}

export async function endShiftAssignment(id: string, effectiveTo: string): Promise<EmployeeShift> {
  const { data, error } = await supabase
    .from("employee_shifts")
    .update({ effective_to: effectiveTo })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw toAppError(error);
  return data;
}
