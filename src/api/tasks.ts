import { supabase } from "@/api/client";
import { toAppError } from "@/lib/errors";

export type TaskStatus =
  | "TODO"
  | "SCHEDULED"
  | "IN_PROGRESS"
  | "ON_HOLD"
  | "IN_REVIEW"
  | "RE_WORK"
  | "DROPPED"
  | "COMPLETED";

export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: "To-do",
  SCHEDULED: "Scheduled",
  IN_PROGRESS: "In Progress",
  ON_HOLD: "On Hold",
  IN_REVIEW: "In Review",
  RE_WORK: "Re-Work",
  DROPPED: "Dropped",
  COMPLETED: "Completed",
};

export const TASK_STATUS_GROUPS: { key: string; label: string; statuses: TaskStatus[] }[] = [
  { key: "TODO", label: "To-do", statuses: ["TODO", "SCHEDULED"] },
  { key: "IN_PROGRESS", label: "In progress", statuses: ["IN_PROGRESS", "ON_HOLD", "IN_REVIEW", "RE_WORK"] },
  { key: "COMPLETE", label: "Complete", statuses: ["DROPPED", "COMPLETED"] },
];

export const ALL_TASK_STATUSES: TaskStatus[] = TASK_STATUS_GROUPS.flatMap((g) => g.statuses);

export const TASK_PRIORITIES: TaskPriority[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

export function isCompleteStatus(s: TaskStatus) {
  return s === "COMPLETED" || s === "DROPPED";
}

export function isInProgressStatus(s: TaskStatus) {
  return ["IN_PROGRESS", "ON_HOLD", "IN_REVIEW", "RE_WORK"].includes(s);
}

export type TaskAttachment = {
  path: string;
  name: string;
  type: string | null;
  size: number | null;
};

export type TaskDepartment = { id: string; name: string };
export type TaskAssignee = {
  id: string;
  first_name: string;
  last_name: string | null;
  employee_code: string | null;
};

export type Task = {
  id: string;
  project_id: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  start_date: string | null;
  due_date: string | null;
  assigned_to: string | null;
  department_id: string | null;
  parent_task_id: string | null;
  is_collaboration: boolean;
  attachments: TaskAttachment[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  department?: TaskDepartment | null;
  assignee?: TaskAssignee | null;
};

export type TaskInput = {
  title: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  start_date?: string | null;
  due_date?: string | null;
  assigned_to?: string | null;
  department_id?: string | null;
  project_id?: string | null;
  parent_task_id?: string | null;
  is_collaboration?: boolean;
  attachments?: TaskAttachment[];
};


const SELECT =
  "*, department:business_functions(id,name), assignee:employees!tasks_assigned_to_fkey(id,first_name,last_name,employee_code)";

export const TASK_BUCKET = "task-files";

export const tasksApi = {
  async list(): Promise<Task[]> {
    const { data, error } = await supabase
      .from("tasks")
      .select(SELECT)
      .order("created_at", { ascending: false });
    if (error) throw toAppError(error);
    return (data ?? []) as unknown as Task[];
  },

  async listByProject(projectId: string): Promise<Task[]> {
    const { data, error } = await supabase
      .from("tasks")
      .select(SELECT)
      .eq("project_id", projectId)
      .order("created_at", { ascending: false });
    if (error) throw toAppError(error);
    return (data ?? []) as unknown as Task[];
  },

  async create(input: TaskInput): Promise<Task> {
    const { data: emp } = await supabase.rpc("current_employee_id" as never);
    const { data, error } = await supabase
      .from("tasks")
      .insert({ ...input, created_by: (emp as unknown as string) ?? null } as never)
      .select(SELECT)
      .single();
    if (error) throw toAppError(error);
    return data as unknown as Task;
  },

  async update(id: string, input: Partial<TaskInput>): Promise<Task> {
    const { data, error } = await supabase
      .from("tasks")
      .update(input as never)
      .eq("id", id)
      .select(SELECT)
      .single();
    if (error) throw toAppError(error);
    return data as unknown as Task;
  },

  async remove(id: string): Promise<void> {
    const { error } = await supabase.from("tasks").delete().eq("id", id);
    if (error) throw toAppError(error);
  },

  async uploadAttachment(projectId: string, file: File): Promise<TaskAttachment> {
    const safe = file.name.replace(/[^\w.\-]+/g, "_");
    const path = `${projectId}/${crypto.randomUUID()}-${safe}`;
    const { error } = await supabase.storage.from(TASK_BUCKET).upload(path, file, {
      cacheControl: "3600",
      upsert: false,
    });
    if (error) throw toAppError(error);
    return { path, name: file.name, type: file.type || null, size: file.size ?? null };
  },

  async signedUrl(path: string): Promise<string | null> {
    const { data, error } = await supabase.storage.from(TASK_BUCKET).createSignedUrl(path, 60 * 10);
    if (error) return null;
    return data?.signedUrl ?? null;
  },
};
