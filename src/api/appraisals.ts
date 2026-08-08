import { supabase } from "./client";
import { toAppError } from "@/lib/errors";

export type AppraisalStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "WITHDRAWN";

export interface AppraisalGoal {
  title: string;
  detail?: string;
}

export interface AppraisalRow {
  id: string;
  employee_id: string;
  cycle: string;
  reviewer_id: string | null;
  rating: number | null;
  kra_score: number | null;
  skills_score: number | null;
  attitude_score: number | null;
  summary: string | null;
  goals: AppraisalGoal[] | null;
  status: AppraisalStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppraisalWithEmployee extends AppraisalRow {
  employee_name: string;
  employee_code: string;
  reviewer_name: string | null;
}

export interface CreateAppraisalInput {
  employee_ids: string[];
  cycle: string;
  rating: number | null;
  kra_score?: number | null;
  skills_score?: number | null;
  attitude_score?: number | null;
  summary: string;
  goals: AppraisalGoal[];
  status: "PENDING" | "APPROVED";
}

async function currentEmployeeId(): Promise<string | null> {
  const { data, error } = await supabase.rpc("current_employee_id");
  if (error) return null;
  return (data as unknown as string) ?? null;
}

export const appraisalsApi = {
  async list(filters: { cycle?: string; status?: AppraisalStatus | null } = {}): Promise<AppraisalWithEmployee[]> {
    let query = supabase
      .from("appraisals")
      .select(
        "*, employee:employees!appraisals_employee_id_fkey(first_name,last_name,employee_code), reviewer:employees!appraisals_reviewer_id_fkey(first_name,last_name)",
      )
      .order("updated_at", { ascending: false });
    if (filters.cycle) query = query.eq("cycle", filters.cycle);
    if (filters.status) query = query.eq("status", filters.status);
    const { data, error } = await query;
    if (error) throw toAppError(error, "Couldn't load appraisals.");
    return (data ?? []).map((r) => {
      const row = r as unknown as AppraisalRow & {
        employee?: { first_name?: string; last_name?: string; employee_code?: string };
        reviewer?: { first_name?: string; last_name?: string };
      };
      const e = row.employee;
      const rv = row.reviewer;
      return {
        ...row,
        employee_name: [e?.first_name, e?.last_name].filter(Boolean).join(" ") || "—",
        employee_code: e?.employee_code ?? "",
        reviewer_name: rv ? [rv.first_name, rv.last_name].filter(Boolean).join(" ") : null,
      } as AppraisalWithEmployee;
    });
  },

  async listMine(): Promise<AppraisalWithEmployee[]> {
    const empId = await currentEmployeeId();
    if (!empId) return [];
    const { data, error } = await supabase
      .from("appraisals")
      .select(
        "*, employee:employees!appraisals_employee_id_fkey(first_name,last_name,employee_code), reviewer:employees!appraisals_reviewer_id_fkey(first_name,last_name)",
      )
      .eq("employee_id", empId)
      .order("updated_at", { ascending: false });
    if (error) throw toAppError(error, "Couldn't load your appraisals.");
    return (data ?? []).map((r) => {
      const row = r as unknown as AppraisalRow & {
        employee?: { first_name?: string; last_name?: string; employee_code?: string };
        reviewer?: { first_name?: string; last_name?: string };
      };
      const e = row.employee;
      const rv = row.reviewer;
      return {
        ...row,
        employee_name: [e?.first_name, e?.last_name].filter(Boolean).join(" ") || "—",
        employee_code: e?.employee_code ?? "",
        reviewer_name: rv ? [rv.first_name, rv.last_name].filter(Boolean).join(" ") : null,
      } as AppraisalWithEmployee;
    });
  },

  async createMany(input: CreateAppraisalInput): Promise<AppraisalRow[]> {
    if (!input.employee_ids.length) throw new Error("Select at least one employee");
    if (!input.cycle.trim()) throw new Error("Cycle is required");
    if (input.summary.trim().length < 5) throw new Error("Add a short summary/remarks");
    const reviewerEmp = await currentEmployeeId();
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id ?? null;

    const rows = input.employee_ids.map((eid) => ({
      employee_id: eid,
      cycle: input.cycle.trim(),
      reviewer_id: reviewerEmp,
      rating: input.rating,
      kra_score: input.kra_score ?? null,
      skills_score: input.skills_score ?? null,
      attitude_score: input.attitude_score ?? null,
      summary: input.summary.trim(),
      goals: input.goals as unknown as never,
      status: input.status,
      created_by: userId,
    }));

    const { data, error } = await supabase.from("appraisals").insert(rows).select("*");
    if (error) throw toAppError(error, "Couldn't create appraisal.");

    // Fire-and-forget notifications for approved records
    const created = (data ?? []) as unknown as AppraisalRow[];
    const approved = created.filter((r) => r.status === "APPROVED");
    if (approved.length) {
      try {
        // Fetch user_ids for those employees
        const empIds = approved.map((r) => r.employee_id);
        const { data: emps } = await supabase
          .from("employees")
          .select("id,user_id")
          .in("id", empIds);
        const notifs = (emps ?? [])
          .filter((e) => (e as { user_id?: string | null }).user_id)
          .map((e) => ({
            recipient_user_id: (e as { user_id: string }).user_id,
            category: "appraisal",
            title: "New Appraisal",
            body: `You've received an appraisal for cycle ${input.cycle.trim()}.`,
            link: "/performance/appraisal",
          }));
        if (notifs.length) {
          await supabase.from("notifications").insert(notifs as never);
        }
      } catch {
        // non-blocking
      }
    }
    return created;
  },

  async approve(id: string): Promise<void> {
    const { error } = await supabase.from("appraisals").update({ status: "APPROVED" }).eq("id", id);
    if (error) throw toAppError(error, "Couldn't approve appraisal.");
  },

  async reject(id: string): Promise<void> {
    const { error } = await supabase.from("appraisals").update({ status: "REJECTED" }).eq("id", id);
    if (error) throw toAppError(error, "Couldn't reject appraisal.");
  },

  async remove(id: string): Promise<void> {
    const { error } = await supabase.from("appraisals").delete().eq("id", id);
    if (error) throw toAppError(error, "Couldn't delete appraisal.");
  },
};
