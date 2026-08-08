import { supabase } from "@/integrations/supabase/client";
import { toAppError } from "@/lib/errors";

export type HelpdeskPriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type HelpdeskStatus =
  | "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "WAITING_EMPLOYEE"
  | "WAITING_MANAGER" | "MANAGER_APPROVED" | "WAITING_HR" | "HR_APPROVED"
  | "ESCALATED" | "RESOLVED" | "CLOSED" | "REJECTED" | "CANCELLED" | "REOPENED";

export interface HelpdeskCategory {
  id: string;
  name: string;
  parent_id: string | null;
  department: string | null;
  default_priority: HelpdeskPriority;
  sla_response_min: number;
  sla_resolution_min: number;
  sla_escalation_min: number;
  requires_two_gate: boolean;
  is_exit_category: boolean;
  active: boolean;
  sort_order: number;
}

export interface HelpdeskTicketRow {
  id: string;
  ticket_code: string;
  subject: string;
  description: string | null;
  priority: HelpdeskPriority;
  status_code: HelpdeskStatus;
  category_id: string | null;
  subcategory_id: string | null;
  raised_by_employee_id: string;
  assigned_to_user_id: string | null;
  assigned_department: string | null;
  sla_first_response_by: string | null;
  sla_resolution_by: string | null;
  first_response_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  sla_breached: boolean;
  escalation_level: number;
  rating: number | null;
  is_exit_ticket: boolean;
  created_at: string;
  employees?: { id: string; full_name: string; employee_code: string } | null;
  category?: { name: string; department: string | null } | null;
}

async function invoke<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke<{ [k: string]: any; error?: string }>(
    "helpdesk-admin",
    { body: { action, ...body } },
  );
  if (error) throw toAppError(error, "Couldn't reach the helpdesk service.");
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const helpdeskApi = {
  listCategories: () => invoke<{ categories: HelpdeskCategory[] }>("list_categories").then((r) => r.categories),
  saveCategory: (category: Partial<HelpdeskCategory>) => invoke<{ category: HelpdeskCategory }>("save_category", { category }),
  listStatuses: () => invoke<{ statuses: any[]; sla: any[] }>("list_statuses"),
  saveSla: (sla: any[]) => invoke("save_sla", { sla }),
  createTicket: (payload: {
    subject: string; description?: string; category_id: string;
    subcategory_id?: string; priority?: HelpdeskPriority; branch_location_id?: string;
  }) => invoke<{ ticket: HelpdeskTicketRow }>("create_ticket", payload).then((r) => r.ticket),
  listTickets: (scope: "mine" | "team" | "assigned" | "all", filters: Record<string, any> = {}) =>
    invoke<{ tickets: HelpdeskTicketRow[] }>("list_tickets", { scope, filters }).then((r) => r.tickets),
  getTicket: (id: string) => invoke<{
    ticket: HelpdeskTicketRow; comments: any[]; attachments: any[];
    events: any[]; approvals: any[]; rating: any | null;
  }>("get_ticket", { id }),
  addComment: (ticket_id: string, body: string, is_internal = false) =>
    invoke("add_comment", { ticket_id, body, is_internal }),
  changeStatus: (ticket_id: string, to_status: HelpdeskStatus, note?: string) =>
    invoke("change_status", { ticket_id, to_status, note }),
  assign: (ticket_id: string, assignee_user_id: string | null, department?: string) =>
    invoke("assign", { ticket_id, assignee_user_id, department }),
  decideApproval: (approval_id: string, decision: "APPROVED" | "REJECTED", remarks?: string) =>
    invoke("decide_approval", { approval_id, decision, remarks }),
  rate: (ticket_id: string, score: number, feedback?: string) =>
    invoke("rate_ticket", { ticket_id, score, feedback }),
  slaSweep: () => invoke<{ breached: number; escalated: number }>("sla_sweep"),
  attachSign: (ticket_id: string, filename: string, mime: string, size_bytes: number) =>
    invoke<{ url: string; token: string; path: string }>("attach_sign", { ticket_id, filename, mime, size_bytes }),
  attachFinalize: (payload: { ticket_id: string; path: string; filename: string; mime: string; size_bytes: number; is_internal?: boolean }) =>
    invoke("attach_finalize", payload),
  attachSignedUrl: (path: string) => invoke<{ url: string }>("attach_signed_url", { path }).then((r) => r.url),
  report: () => invoke<{ rows: any[] }>("report").then((r) => r.rows),
};
