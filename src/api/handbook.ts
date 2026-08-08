import { supabase } from "./client";

export type HandbookLanguage = "EN" | "HI" | "TA";
export type HandbookSourceKind = "PDF" | "DOCX";
export type HandbookStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export interface HandbookVersion {
  id: string;
  version_label: string;
  language: HandbookLanguage;
  source_kind: HandbookSourceKind;
  storage_path: string;
  html_path: string | null;
  page_count: number | null;
  change_summary: string | null;
  status: HandbookStatus;
  published_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface HandbookAck {
  id: string;
  employee_id: string;
  version_id: string;
  language: HandbookLanguage;
  signed_name: string;
  signed_at: string;
}

async function call<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("handbook-admin", {
    body: { action, ...body },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const handbookApi = {
  list: () => call<{ versions: HandbookVersion[] }>("list"),
  myAcks: () => call<{ acks: HandbookAck[] }>("my_acks"),
  readSignedUrl: (version_id: string) =>
    call<{ url: string; kind: HandbookSourceKind; path: string }>("read_signed_url", { version_id }),
  recordAck: (version_id: string, signed_name: string, signature_svg: string) =>
    call<{ ack: HandbookAck }>("record_ack", { version_id, signed_name, signature_svg }),
  uploadInit: (
    filename: string,
    source_kind: HandbookSourceKind,
    language: HandbookLanguage,
    version_label: string,
  ) => call<{ path: string; token: string; url: string }>("upload_init", { filename, source_kind, language, version_label }),
  finalize: (v: {
    version_label: string;
    language: HandbookLanguage;
    source_kind: HandbookSourceKind;
    storage_path: string;
    change_summary?: string;
    page_count?: number;
  }) => call<{ version: HandbookVersion }>("finalize", v),
  publish: (version_id: string) => call<{ version: HandbookVersion }>("publish", { version_id }),
  archive: (version_id: string) => call<{ version: HandbookVersion }>("archive", { version_id }),
  delete: (version_id: string) => call<{ ok: true }>("delete_version", { version_id }),
  ackReport: (version_id?: string) =>
    call<{ items: any[]; coverage: { total_employees: number; acknowledged: number } | null }>("ack_report", { version_id }),
};
