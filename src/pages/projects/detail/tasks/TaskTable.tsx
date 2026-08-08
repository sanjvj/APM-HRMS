import { useEffect, useState } from "react";
import { CornerDownRight, Paperclip, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { tasksApi, type Task } from "@/api/tasks";
import type { Project } from "@/api/projects";
import { useDeleteTask, useProjectTasks } from "@/features/tasks/hooks";
import { useBusinessFunctions } from "@/features/employees/hooks";
import { useMyDepartmentId, useTaskRights } from "../permissions";
import {
  TaskAssigneeCell,
  TaskDateCell,
  TaskDepartmentCell,
  TaskPriorityCell,
  TaskStatusCell,
  TaskTitleCell,
} from "./cells";
import CollaborateDialog from "./CollaborateDialog";
import { taskDuration } from "../helpers";

async function openAttachment(path: string) {
  const url = await tasksApi.signedUrl(path);
  if (url) window.open(url, "_blank", "noopener,noreferrer");
}

function CollaborateButton({ task, className }: { task: Task; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Ask another department to collaborate"
        title="Collaborate"
        className={cn("h-9 w-9 text-muted-foreground hover:text-primary", className)}
        onClick={() => setOpen(true)}
      >
        <Users className="h-4 w-4" />
      </Button>
      {open && <CollaborateDialog open={open} onOpenChange={setOpen} task={task} />}
    </>
  );
}

function DeleteTaskButton({ task, className }: { task: Task; className?: string }) {
  const del = useDeleteTask();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Delete task"
          className={cn("h-9 w-9 text-muted-foreground hover:text-destructive", className)}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this task?</AlertDialogTitle>
          <AlertDialogDescription>
            “{task.title}” will be removed permanently. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={del.isPending}
            onClick={() =>
              del.mutate(task.id, {
                onSuccess: () => toast.success("Task deleted"),
                onError: (e) => toast.error((e as Error).message || "Could not delete task"),
              })
            }
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export default function TaskTable({
  tasks,
  collaborations = [],
  isLoading,
  project,
  showDepartment = true,
  emptyLabel = "No tasks yet.",
  highlightTaskId,
}: {
  tasks: Task[];
  /** All collaboration sub-tasks in scope; rendered nested under their parent. */
  collaborations?: Task[];
  isLoading?: boolean;
  project?: Project | null;
  showDepartment?: boolean;
  emptyLabel?: string;
  highlightTaskId?: string | null;
}) {
  const cols = showDepartment ? 8 : 7;
  const rightsFor = useTaskRights(project);
  const myDeptId = useMyDepartmentId();
  const { data: departments = [] } = useBusinessFunctions();
  const { data: allTasks = [] } = useProjectTasks(project?.id);

  useEffect(() => {
    if (!highlightTaskId || isLoading) return;
    const el = document.querySelector(`[data-task-id="${highlightTaskId}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightTaskId, isLoading, tasks.length]);

  const childrenOf = (parentId: string) =>
    collaborations.filter((c) => c.parent_task_id === parentId);

  const deptName = (id?: string | null) =>
    id ? (departments.find((d) => d.id === id)?.name ?? null) : null;

  /**
   * Department this collaboration is "with": for a nested child row it is the
   * helping department; for an incoming collaboration it is the requesting
   * (parent task's) department.
   */
  const partnerDeptName = (t: Task, child: boolean) => {
    if (!t.is_collaboration) return null;
    if (child) return deptName(t.department_id);
    const parent =
      allTasks.find((p) => p.id === t.parent_task_id) ??
      tasks.find((p) => p.id === t.parent_task_id);
    return deptName(parent?.department_id ?? t.department_id);
  };

  // Flat render list: each parent followed by its collaboration sub-tasks.
  const flat: { task: Task; child: boolean }[] = tasks.flatMap((t) => [
    { task: t, child: false },
    ...childrenOf(t.id).map((c) => ({ task: c, child: true })),
  ]);

  return (
    <>
      {/* Mobile: stacked cards */}
      <div className="space-y-3 md:hidden">
        {isLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
        ) : flat.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{emptyLabel}</p>
        ) : (
          flat.map(({ task: t, child }) => {
            const { canEdit, canReassign, canDelete } = rightsFor(t);
            const duration = taskDuration(t);
            const dimmed = !!myDeptId && !!t.department_id && t.department_id !== myDeptId;
            return (
              <Card
                key={t.id}
                data-task-id={t.id}
                className={cn(
                  "p-3 transition-shadow",
                  child && "ml-4 border-l-4 border-l-primary/40",
                  dimmed && "opacity-40",
                  highlightTaskId === t.id && "ring-2 ring-primary",
                )}
              >
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1 text-sm font-medium">
                    {t.is_collaboration && (
                      <Badge variant="secondary" className="mb-1 gap-1 text-[10px]">
                        <CornerDownRight className="h-3 w-3" /> Collaboration
                        {partnerDeptName(t, child) ? ` · with ${partnerDeptName(t, child)}` : ""}
                      </Badge>
                    )}
                    <TaskTitleCell task={t} canEdit={canEdit} />
                  </div>
                  <div className="flex shrink-0 items-center">
                    {canEdit && !t.is_collaboration && (
                      <CollaborateButton task={t} className="-mt-1" />
                    )}
                    {canDelete && <DeleteTaskButton task={t} className="-mr-1 -mt-1" />}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <TaskStatusCell task={t} canEdit={canEdit} />
                  <TaskPriorityCell task={t} canEdit={canEdit} />
                  {showDepartment && <TaskDepartmentCell task={t} canEdit={canReassign} />}
                </div>
                <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>Assignee</span>
                  <span className="min-w-0 justify-self-start">
                    <TaskAssigneeCell task={t} canEdit={canReassign} />
                  </span>
                  <span>Due</span>
                  <span className="min-w-0 justify-self-start">
                    <TaskDateCell task={t} canEdit={canEdit} />
                  </span>
                  <span>Duration</span>
                  <span className={cn(duration.overdue && "text-destructive")}>{duration.label}</span>
                </div>
                {!!t.attachments?.length && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {t.attachments.map((a) => (
                      <Button
                        key={a.path}
                        variant="ghost"
                        size="sm"
                        className="h-7 gap-1 px-2 text-xs"
                        onClick={() => void openAttachment(a.path)}
                      >
                        <Paperclip className="h-3 w-3" />
                        <span className="max-w-[140px] truncate">{a.name}</span>
                      </Button>
                    ))}
                  </div>
                )}
              </Card>
            );
          })
        )}
      </div>

      {/* Desktop: table */}
      <Card className="hidden md:block">
        <div className="overflow-x-auto">
          <Table>

          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[220px]">Task name</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Priority</TableHead>
              {showDepartment && <TableHead>Department</TableHead>}
              <TableHead>Assignee</TableHead>
              <TableHead className="whitespace-nowrap">Created date</TableHead>
              <TableHead className="whitespace-nowrap">Due date</TableHead>
              <TableHead className="whitespace-nowrap">Task duration</TableHead>
              <TableHead className="whitespace-nowrap">Files &amp; media</TableHead>
              <TableHead className="w-20 text-right"><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={cols + 1} className="py-8 text-center text-sm text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            ) : flat.length === 0 ? (
              <TableRow>
                <TableCell colSpan={cols + 1} className="py-8 text-center text-sm text-muted-foreground">
                  {emptyLabel}
                </TableCell>
              </TableRow>
            ) : (
              flat.map(({ task: t, child }) => {
                const duration = taskDuration(t);
                const { canEdit, canReassign, canDelete } = rightsFor(t);
                const dimmed = !!myDeptId && !!t.department_id && t.department_id !== myDeptId;
                return (
                  <TableRow
                    key={t.id}
                    data-task-id={t.id}
                    className={cn(
                      dimmed && "opacity-40",
                      child && "bg-muted/30",
                      highlightTaskId === t.id && "bg-primary/10 ring-2 ring-inset ring-primary",
                    )}
                  >
                    <TableCell className="max-w-[24rem] align-top">
                      <div className={cn("flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1", child && "pl-5")}>
                        {child && (
                          <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        )}
                        <span className="min-w-0 max-w-full break-words">
                          <TaskTitleCell task={t} canEdit={canEdit} />
                        </span>
                        {t.is_collaboration && (
                          <Badge
                            variant="secondary"
                            className="max-w-full shrink-0 whitespace-normal break-words text-[10px] leading-tight"
                          >
                            Collaboration
                            {partnerDeptName(t, child) ? ` · with ${partnerDeptName(t, child)}` : ""}
                          </Badge>
                        )}
                      </div>
                    </TableCell>

                    <TableCell><TaskStatusCell task={t} canEdit={canEdit} /></TableCell>
                    <TableCell><TaskPriorityCell task={t} canEdit={canEdit} /></TableCell>
                    {showDepartment && (
                      <TableCell><TaskDepartmentCell task={t} canEdit={canReassign} /></TableCell>
                    )}
                    <TableCell><TaskAssigneeCell task={t} canEdit={canReassign} /></TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {new Date(t.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell><TaskDateCell task={t} canEdit={canEdit} /></TableCell>
                    <TableCell
                      className={cn(
                        "whitespace-nowrap text-sm",
                        duration.overdue ? "text-destructive" : "text-muted-foreground",
                      )}
                    >
                      {duration.label}
                    </TableCell>
                    <TableCell>
                      {t.attachments?.length ? (
                        <div className="flex flex-wrap gap-1">
                          {t.attachments.map((a) => (
                            <Button
                              key={a.path}
                              variant="ghost"
                              size="sm"
                              className="h-7 gap-1 px-2 text-xs"
                              onClick={() => void openAttachment(a.path)}
                            >
                              <Paperclip className="h-3 w-3" />
                              <span className="max-w-[120px] truncate">{a.name}</span>
                            </Button>
                          ))}
                        </div>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end">
                        {canEdit && !t.is_collaboration && <CollaborateButton task={t} />}
                        {canDelete ? <DeleteTaskButton task={t} /> : null}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
          </Table>
        </div>
      </Card>
    </>
  );
}
