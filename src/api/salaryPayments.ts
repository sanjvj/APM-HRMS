import { supabase } from "@/integrations/supabase/client";

async function call<T = any>(action: string, opts: { query?: Record<string, string>; body?: any; method?: "GET" | "POST" } = {}): Promise<T> {
  const qs = new URLSearchParams({ action, ...(opts.query ?? {}) }).toString();
  const { data, error } = await supabase.functions.invoke(`salary-payment-admin?${qs}`, {
    method: opts.method ?? (opts.body ? "POST" : "GET"),
    body: opts.body,
  });
  if (error) throw new Error(error.message ?? "Salary payment request failed");
  if (data?.error) throw new Error(typeof data.error === "string" ? data.error : JSON.stringify(data.error));
  return data as T;
}

export type PaymentMode = "BANK" | "CASH" | "BOTH";

export const salaryPaymentsApi = {
  getConfig: (employee_id: string) => call<any>("getConfig", { query: { employee_id } }),
  updateConfig: (payload: any) => call<{ ok: true }>("updateConfig", { body: payload, method: "POST" }),
  listHistory: (employee_id?: string) =>
    call<{ items: any[] }>("listHistory", { query: employee_id ? { employee_id } : {} }),
  dashboard: (scope: "employee" | "hr" | "payroll" | "finance" | "executive", employee_id?: string) =>
    call<any>("dashboard", { query: { scope, ...(employee_id ? { employee_id } : {}) } }),
  listChangeRequests: () => call<{ items: any[] }>("listChangeRequests"),
  reviewChange: (id: string, decision: "APPROVED" | "REJECTED", notes?: string) =>
    call<{ ok: true }>("reviewChange", { body: { id, decision, notes }, method: "POST" }),
  report: (type: "mode" | "audit" | "history") => call<{ items: any[] }>("report", { query: { type } }),
};
