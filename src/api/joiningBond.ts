import { supabase } from "@/integrations/supabase/client";

async function call<T = any>(action: string, body: Record<string, any> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("joining-bond-admin", {
    body: { action, ...body },
  });
  if (error) throw new Error(error.message ?? "Joining Bond request failed");
  if (data?.error) throw new Error(typeof data.error === "string" ? data.error : JSON.stringify(data.error));
  return (data?.data ?? data) as T;
}

export type BondStatus = "ACTIVE" | "RELEASED" | "FORFEITED";
export type AgreementStatus = "PENDING" | "GENERATED" | "PRINTED" | "SIGNED" | "UPLOADED" | "VERIFIED";

export interface JoiningBond {
  id: string;
  employee_id: string;
  agreement_number: string;
  monthly_salary_paise: number;
  daily_rate_paise: number;
  multiplier_days: number;
  multiplier_factor: number;
  bond_amount_paise: number;
  policy_type: string | null;
  employee_type: string | null;
  start_date: string;
  end_date: string | null;
  status: BondStatus;
  agreement_status: AgreementStatus;
  signed_date: string | null;
  witness_name: string | null;
  signed_doc_path: string | null;
  refund_conditions: string[];
  release_conditions: string[];
  forfeiture_conditions: string[];
  released_at: string | null;
  release_reason: string | null;
  forfeited_at: string | null;
  forfeit_reason: string | null;
  refund_amount_paise: number;
  refund_paid_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface BondEvent {
  id: string;
  bond_id: string;
  event_type: string;
  old_status: string | null;
  new_status: string | null;
  actor: string | null;
  reason: string | null;
  payload: Record<string, any>;
  created_at: string;
}

export interface HrLetter {
  id: string;
  employee_id: string;
  letter_type: string;
  letter_number: string;
  title: string;
  body_html: string | null;
  pdf_path: string | null;
  signed_path: string | null;
  status: string;
  qr_token: string | null;
  linked_bond_id: string | null;
  created_at: string;
  employees?: { employee_code: string; first_name: string; last_name: string };
}

export const joiningBondApi = {
  get: (employee_id?: string) =>
    call<{ bond: JoiningBond | null; events: BondEvent[]; letters: HrLetter[] }>("bond_get", { employee_id }),
  list: (filters: Record<string, any> = {}) => call<any[]>("bond_list", { filters }),
  create: (payload: {
    employee_id: string;
    monthly_salary_paise: number;
    policy_type?: string | null;
    employee_type?: string | null;
    start_date?: string;
    end_date?: string | null;
    notes?: string | null;
  }) => call<JoiningBond>("bond_create", { payload }),
  amend: (bond_id: string, monthly_salary_paise: number, reason: string) =>
    call<JoiningBond>("bond_amend", { bond_id, monthly_salary_paise, reason }),
  generateAgreement: (bond_id: string) =>
    call<{ letter: HrLetter; html: string }>("agreement_generate", { bond_id }),
  markPrinted: (bond_id: string) => call<{ ok: true }>("agreement_mark_printed", { bond_id }),
  uploadSigned: (payload: { bond_id: string; file_b64: string; mime_type: string; original_name: string; witness_name?: string; signed_date?: string }) =>
    call<{ ok: true }>("agreement_upload_signed", payload),
  verify: (bond_id: string) => call<{ ok: true }>("agreement_verify", { bond_id }),
  release: (bond_id: string, reason: string) => call<JoiningBond>("bond_release", { bond_id, reason }),
  forfeit: (bond_id: string, reason: string) => call<JoiningBond>("bond_forfeit", { bond_id, reason }),
  refundPaid: (bond_id: string, amount_paise?: number) => call<{ ok: true }>("bond_refund_paid", { bond_id, amount_paise }),
  dashboard: () => call<any>("dashboard_stats"),
  signedUrl: (path: string) => call<{ signedUrl: string }>("signed_url", { path }),
  export: () => call<{ csv: string; filename: string }>("report_export"),
  letters: () => call<HrLetter[]>("letters_list"),
};
