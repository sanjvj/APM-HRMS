import { supabase } from "@/api/client";
import { toAppError } from "@/lib/errors";

export type ProjectStatus =
  | "BACKLOG"
  | "PLANNING"
  | "IN_PROGRESS"
  | "PAUSED"
  | "DONE"
  | "CANCELLED";

export type ProjectPriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type StatusGroup = "TODO" | "IN_PROGRESS" | "COMPLETE";

export const STATUS_GROUPS: { key: StatusGroup; label: string; statuses: ProjectStatus[] }[] = [
  { key: "TODO", label: "To-do", statuses: ["BACKLOG"] },
  { key: "IN_PROGRESS", label: "In Progress", statuses: ["PLANNING", "IN_PROGRESS", "PAUSED"] },
  { key: "COMPLETE", label: "Complete", statuses: ["DONE", "CANCELLED"] },
];

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  BACKLOG: "Backlog",
  PLANNING: "Planning",
  IN_PROGRESS: "In Progress",
  PAUSED: "Paused",
  DONE: "Done",
  CANCELLED: "Cancelled",
};

export const ALL_STATUSES: ProjectStatus[] = STATUS_GROUPS.flatMap((g) => g.statuses);

export const ACTIVE_STATUSES: ProjectStatus[] = ["PLANNING", "IN_PROGRESS", "PAUSED"];

export const PRIORITIES: ProjectPriority[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

export function statusGroupOf(status: ProjectStatus): StatusGroup {
  return STATUS_GROUPS.find((g) => g.statuses.includes(status))?.key ?? "TODO";
}

export type ProjectDepartment = { id: string; name: string };
export type ProjectOwner = { id: string; first_name: string; last_name: string | null };

export type Project = {
  id: string;
  title: string;
  description: string | null;
  status: ProjectStatus;
  priority: ProjectPriority;
  start_date: string | null;
  due_date: string | null;
  assigned_to: string | null;
  department_id: string | null;
  completion: number;
  url: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  department?: ProjectDepartment | null;
  owner?: ProjectOwner | null;
};

export type ProjectInput = {
  title: string;
  description?: string | null;
  status?: ProjectStatus;
  priority?: ProjectPriority;
  start_date?: string | null;
  due_date?: string | null;
  assigned_to?: string | null;
  department_id?: string | null;
  completion?: number;
  url?: string | null;
};

const SELECT =
  "*, department:business_functions(id,name), owner:employees!projects_assigned_to_fkey(id,first_name,last_name)";

export const projectsApi = {
  async list(): Promise<Project[]> {
    const { data, error } = await supabase
      .from("projects")
      .select(SELECT)
      .order("created_at", { ascending: false });
    if (error) throw toAppError(error);
    return (data ?? []) as unknown as Project[];
  },

  async get(id: string): Promise<Project | null> {
    const { data, error } = await supabase.from("projects").select(SELECT).eq("id", id).maybeSingle();
    if (error) throw toAppError(error);
    return (data as unknown as Project) ?? null;
  },

  async create(input: ProjectInput): Promise<Project> {
    const { data: emp } = await supabase.rpc("current_employee_id" as never);
    const { data, error } = await supabase
      .from("projects")
      .insert({ ...input, created_by: (emp as unknown as string) ?? null })
      .select(SELECT)
      .single();
    if (error) throw toAppError(error);
    return data as unknown as Project;
  },

  async update(id: string, input: Partial<ProjectInput>): Promise<Project> {
    const { data, error } = await supabase
      .from("projects")
      .update(input)
      .eq("id", id)
      .select(SELECT)
      .single();
    if (error) throw toAppError(error);
    return data as unknown as Project;
  },

  async remove(id: string): Promise<void> {
    const { error } = await supabase.from("projects").delete().eq("id", id);
    if (error) throw toAppError(error);
  },
};
