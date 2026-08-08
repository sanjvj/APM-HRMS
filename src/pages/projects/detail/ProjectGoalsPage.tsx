import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { ArrowLeft, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useProject } from "@/features/projects/useProject";
import { useProjectTasks } from "@/features/tasks/hooks";
import { useBusinessFunctions } from "@/features/employees/hooks";
import { isCompleteStatus, isInProgressStatus } from "@/api/tasks";
import { StatusCell, PriorityCell, DateCell, UrlCell, TextCell } from "../components/inline/cells";
import { useCanManageProjects } from "../permissions";
import { useCanManageTasks, useAccessibleDepartmentIds } from "./permissions";
import { cn } from "@/lib/utils";
import { departmentSlug } from "./helpers";
import AssignTaskDialog from "./tasks/AssignTaskDialog";
import ProjectLeaderboard from "./leaderboard/ProjectLeaderboard";

export default function ProjectGoalsPage() {
  const { projectId } = useParams({ from: "/_app/_gate/project/$projectId/" });
  const search = useSearch({ strict: false }) as { task?: string };
  const navigate = useNavigate();
  const { data: project, isLoading } = useProject(projectId);
  const { data: tasks = [] } = useProjectTasks(projectId);
  const { data: departments = [] } = useBusinessFunctions();
  const canEditProject = useCanManageProjects();
  const canManageTasks = useCanManageTasks(project);
  const accessibleDeptIds = useAccessibleDepartmentIds(tasks);
  const [assignOpen, setAssignOpen] = useState(false);

  // Deep link from a notification: hop to the task's department page.
  const deepLinkTaskId = search?.task ?? null;
  useEffect(() => {
    if (!deepLinkTaskId) return;
    const task = tasks.find((t) => t.id === deepLinkTaskId);
    if (!task?.department_id) return;
    const dept = departments.find((d) => d.id === task.department_id);
    if (!dept) return;
    void navigate({
      to: "/project/$projectId/$dept",
      params: { projectId, dept: departmentSlug(dept.name) },
      search: { task: deepLinkTaskId } as never,
      replace: true,
    });
  }, [deepLinkTaskId, tasks, departments, navigate, projectId]);


  const today = new Date().toISOString().slice(0, 10);

  const stats = useMemo(() => {
    const map = new Map<
      string,
      { total: number; completed: number; inProgress: number; overdue: number }
    >();
    for (const d of departments) map.set(d.id, { total: 0, completed: 0, inProgress: 0, overdue: 0 });
    for (const t of tasks) {
      if (!t.department_id) continue;
      const row = map.get(t.department_id);
      if (!row) continue;
      row.total += 1;
      if (isCompleteStatus(t.status)) row.completed += 1;
      else if (isInProgressStatus(t.status)) row.inProgress += 1;
      if (t.due_date && t.due_date < today && !isCompleteStatus(t.status)) row.overdue += 1;
    }
    return map;
  }, [departments, tasks, today]);

  if (isLoading) {
    return <p className="p-6 text-sm text-muted-foreground">Loading project…</p>;
  }

  if (!project) {
    return (
      <div className="space-y-4 p-6">
        <p className="text-sm text-muted-foreground">
          This project doesn’t exist or you don’t have access to it.
        </p>
        <Button variant="outline" asChild>
          <Link to="/projects/table">Back to projects</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <div className="min-w-0 space-y-2">
          <Button variant="ghost" size="sm" className="-ml-2 gap-1" asChild>
            <Link to="/projects/table">
              <ArrowLeft className="h-4 w-4" /> Projects
            </Link>
          </Button>
          <h1 className="min-w-0 text-xl font-semibold tracking-tight sm:text-2xl">
            <TextCell project={project} field="title" className="text-xl font-semibold sm:text-2xl" />
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <StatusCell project={project} />
            <PriorityCell project={project} />
            <DateCell project={project} field="start_date" placeholder="Start" />
            <DateCell project={project} field="due_date" placeholder="Due" />
            <UrlCell project={project} />
          </div>
        </div>
        {canManageTasks && (
          <Button onClick={() => setAssignOpen(true)} className="w-full gap-2 sm:w-auto">
            <Plus className="h-4 w-4" /> Assign task
          </Button>
        )}
      </div>

      {project.description && (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            <TextCell project={project} field="description" />
          </CardContent>
        </Card>
      )}

      <ProjectLeaderboard tasks={tasks} departments={departments} />

      <div>
        <h2 className="mb-3 text-lg font-semibold">Department goals</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {departments.map((d) => {
            const s = stats.get(d.id) ?? { total: 0, completed: 0, inProgress: 0, overdue: 0 };
            const locked = !!accessibleDeptIds && !accessibleDeptIds.has(d.id);
            const open = () =>
              navigate({
                to: "/project/$projectId/$dept",
                params: { projectId, dept: departmentSlug(d.name) },
              });
            return (
              <Card
                key={d.id}
                {...(locked
                  ? {
                      "aria-disabled": true,
                      title: "This department belongs to another team — view only",
                    }
                  : {
                      role: "button",
                      tabIndex: 0,
                      onClick: open,
                      onKeyDown: (e: React.KeyboardEvent) => {
                        if (e.key === "Enter") open();
                      },
                    })}
                className={cn(
                  "transition-shadow",
                  locked
                    ? "cursor-not-allowed opacity-40 select-none"
                    : cn("cursor-pointer hover:shadow-md", !!accessibleDeptIds && "ring-1 ring-primary/40"),
                )}
              >

                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between gap-2 text-base">
                    <span className="min-w-0 truncate">{d.name} goals</span>
                    <Badge variant="secondary" className="shrink-0">{s.total}</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span>{s.completed} completed</span>
                  <span>{s.inProgress} in progress</span>
                  {s.overdue > 0 && <span className="text-destructive">{s.overdue} overdue</span>}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {canManageTasks && (
        <AssignTaskDialog open={assignOpen} onOpenChange={setAssignOpen} projectId={projectId} />
      )}
      {!canEditProject && null}
    </div>
  );
}
