import { supabase } from "@/integrations/supabase/client";

async function invoke<T = any>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("statutory-admin", {
    body: { action, ...body },
  });
  if (error) throw new Error(error.message ?? "Statutory request failed");
  if (data?.error) throw new Error(String(data.error));
  return data as T;
}

export const statutoryApi = {
  getConfig: () => invoke<{ esi: any; pf: any }>("get_config"),
  listVersions: (scheme?: "ESI" | "PF") => invoke<{ versions: any[] }>("list_versions", { scheme }),
  createVersion: (payload: {
    scheme: "ESI" | "PF";
    effective_from: string;
    effective_to?: string | null;
    config_json: Record<string, unknown>;
    notes?: string;
  }) => invoke<{ version: any }>("create_version", payload),
  activateVersion: (id: string) => invoke<{ version: any }>("activate_version", { id }),

  getEmployeeStatutory: (employee_id: string) =>
    invoke<{ employee: any; settings: any; active_config: any; preview: any }>("get_employee_statutory", {
      employee_id,
    }),
  updateEmployeeStatutory: (employee_id: string, patch: Record<string, unknown>, reason?: string) =>
    invoke<{ ok: true }>("update_employee_statutory", { employee_id, patch, reason }),
  computePreview: (payload: { gross_paise: number; basic_paise?: number; employee_id?: string }) =>
    invoke<{ preview: any }>("compute_preview", payload),

  employeeDashboard: () =>
    invoke<{ employee: any; settings: any; ledger: any[] }>("employee_dashboard"),
  hrStats: () => invoke<any>("hr_stats"),
  payrollStats: (year: number, month: number) => invoke<any>("payroll_stats", { year, month }),
  executiveStats: () => invoke<any>("executive_stats"),
  history: (employee_id?: string, limit = 200) => invoke<{ history: any[] }>("history", { employee_id, limit }),
  report: (kind: string, year?: number, month?: number) =>
    invoke<{ rows: any[] }>("report", { kind, year, month }),
};
