import { useMemo, useState } from "react";
import { Link, useParams, useSearch } from "@tanstack/react-router";
import { ArrowLeft, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useProject } from "@/features/projects/useProject";
import { useProjectTasks } from "@/features/tasks/hooks";
import { useBusinessFunctions } from "@/features/employees/hooks";
import { useCanManageTasks, useAccessibleDepartmentIds } from "./permissions";
import { departmentSlug } from "./helpers";
import TaskTable from "./tasks/TaskTable";
import AssignTaskDialog from "./tasks/AssignTaskDialog";

export default function DepartmentTasksPage() {
  const { projectId, dept } = useParams({ from: "/_app/_gate/project/$projectId/$dept" });
  const search = useSearch({ strict: false }) as { task?: string };
  const highlightTaskId = search?.task ?? null;
  const { data: project } = useProject(projectId);
  const { data: tasks = [], isLoading } = useProjectTasks(projectId);
  const { data: departments = [] } = useBusinessFunctions();
  const canManageTasks = useCanManageTasks(project);
  const accessibleDeptIds = useAccessibleDepartmentIds(tasks);
  const [assignOpen, setAssignOpen] = useState(false);

  const department = departments.find((d) => departmentSlug(d.name) === dept);
  const collaborations = useMemo(() => tasks.filter((t) => t.is_collaboration), [tasks]);
  const deptTasks = useMemo(() => {
    if (!department) return [];
    const own = tasks.filter((t) => t.department_id === department.id && !t.is_collaboration);
    // Collaboration items assigned to this department whose parent lives elsewhere
    const incoming = collaborations.filter(
      (c) => c.department_id === department.id && !own.some((p) => p.id === c.parent_task_id),
    );
    return [...own, ...incoming];
  }, [tasks, collaborations, department]);

  const locked =
    !isLoading && !!department && !!accessibleDeptIds && !accessibleDeptIds.has(department.id);


  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <div className="min-w-0 space-y-2">
          <Button variant="ghost" size="sm" className="-ml-2 gap-1" asChild>
            <Link to="/project/$projectId" params={{ projectId }}>
              <ArrowLeft className="h-4 w-4" /> {project?.title ?? "Project"}
            </Link>
          </Button>
          <h1 className="flex min-w-0 items-center gap-2 text-xl font-semibold tracking-tight sm:text-2xl">
            <span className="min-w-0 truncate">
              {department ? `${department.name} goals` : "Department"}
            </span>
            <Badge variant="secondary" className="shrink-0">{deptTasks.length}</Badge>
          </h1>
        </div>
        {canManageTasks && department && !locked && (
          <Button onClick={() => setAssignOpen(true)} className="w-full gap-2 sm:w-auto">
            <Plus className="h-4 w-4" /> Assign task
          </Button>
        )}
      </div>

      {!department ? (
        <p className="text-sm text-muted-foreground">Unknown department.</p>
      ) : locked ? (
        <p className="text-sm text-muted-foreground">
          {department.name} goals belong to another team. You can see the summary on the project
          page, but not the tasks.
        </p>
      ) : (
        <TaskTable
          tasks={deptTasks}
          collaborations={collaborations}

          isLoading={isLoading}
          project={project}
          showDepartment={false}
          highlightTaskId={highlightTaskId}
          emptyLabel={`No ${department.name} tasks in this project yet.`}
        />
      )}

      {canManageTasks && department && (
        <AssignTaskDialog
          open={assignOpen}
          onOpenChange={setAssignOpen}
          projectId={projectId}
          lockedDepartmentId={department.id}
        />
      )}
    </div>
  );
}
