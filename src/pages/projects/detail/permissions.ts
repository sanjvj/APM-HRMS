import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/api/client";
import { useCurrentEmployee } from "@/features/auth/useCurrentEmployee";
import { useHasRole } from "@/features/auth/useRoles";
import type { Project } from "@/api/projects";
import type { Task } from "@/api/tasks";

/** Project creator (or MD) can create tasks and edit them inline. */
export function useCanManageTasks(project?: Project | null): boolean {
  const isMd = useHasRole(["MD"]);
  const { data: me } = useCurrentEmployee();
  if (isMd) return true;
  if (!project || !me) return false;
  return project.created_by === me.id;
}

export type TaskEditRights = { canEdit: boolean; canReassign: boolean; canDelete: boolean };

/**
 * Per-task rights. Creator/MD can edit everything; an assignee can edit their
 * own task but cannot change the assignee or department. Deleting is allowed
 * for the project creator/MD and for a LEADER of the task's own department.
 */
export function useTaskRights(project?: Project | null) {
  const isMd = useHasRole(["MD"]);
  const isLeader = useHasRole(["LEADER"]);
  const { data: me } = useCurrentEmployee();
  const isManager = !!project && !!me && project.created_by === me.id;
  const full = isMd || isManager;
  const myDept = (me as { business_function_id?: string | null } | null)?.business_function_id ?? null;

  return (task: Task): TaskEditRights => {
    const leaderOfDept =
      isLeader && !!myDept && !!task.department_id && task.department_id === myDept;
    if (full) return { canEdit: true, canReassign: true, canDelete: true };
    if (me && task.assigned_to === me.id)
      return { canEdit: true, canReassign: false, canDelete: leaderOfDept };
    return { canEdit: false, canReassign: false, canDelete: leaderOfDept };
  };
}

/** Business department of the signed-in employee (null for MD/HR focus-free view). */
export function useMyDepartmentId(): string | null {
  const isAdmin = useHasRole(["MD", "HR"]);
  const { data: me } = useCurrentEmployee();
  if (isAdmin) return null;
  return (me as { business_function_id?: string | null } | null)?.business_function_id ?? null;
}

/** Signed-in employee id plus every employee reporting under them (recursive). */
export function useMyTeamEmployeeIds(): Set<string> {
  const { data } = useQuery({
    queryKey: ["my-team-employee-ids"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_team_employee_ids" as never);
      if (error) return [] as string[];
      const rows = (data ?? []) as unknown as Array<string | { my_team_employee_ids: string }>;
      return rows.map((r) => (typeof r === "string" ? r : r.my_team_employee_ids));
    },
  });
  return new Set(data ?? []);
}

/**
 * Departments the signed-in user may open on a project.
 * Returns null for MD/HR (every department is open). Otherwise: own department
 * plus any department where a collaboration item is assigned to them or to
 * someone in their reporting tree.
 */
export function useAccessibleDepartmentIds(tasks: Task[]): Set<string> | null {
  const myDeptId = useMyDepartmentId();
  const teamIds = useMyTeamEmployeeIds();
  if (!myDeptId) return null;
  const ids = new Set<string>([myDeptId]);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  for (const t of tasks) {
    if (!t.is_collaboration || !t.assigned_to) continue;
    if (!teamIds.has(t.assigned_to)) continue;
    if (t.department_id) ids.add(t.department_id);
    const parent = t.parent_task_id ? byId.get(t.parent_task_id) : undefined;
    if (parent?.department_id) ids.add(parent.department_id);
  }
  return ids;
}
