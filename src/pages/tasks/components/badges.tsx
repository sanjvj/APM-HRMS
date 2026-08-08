import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { TASK_STATUS_LABEL, type TaskPriority, type TaskStatus } from "@/api/tasks";

const STATUS_CLS: Record<TaskStatus, string> = {
  TODO: "bg-muted text-muted-foreground",
  SCHEDULED: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-300",
  IN_PROGRESS: "bg-primary/10 text-primary border-primary/20",
  ON_HOLD: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-400",
  IN_REVIEW: "bg-violet-500/10 text-violet-700 border-violet-500/20 dark:text-violet-300",
  RE_WORK: "bg-orange-500/10 text-orange-700 border-orange-500/20 dark:text-orange-300",
  DROPPED: "bg-destructive/10 text-destructive border-destructive/20",
  COMPLETED: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-400",
};

const PRIORITY_CLS: Record<TaskPriority, string> = {
  LOW: "bg-muted text-muted-foreground",
  MEDIUM: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-400",
  HIGH: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-400",
  CRITICAL: "bg-destructive/10 text-destructive border-destructive/20",
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  return <Badge variant="outline" className={cn("font-medium", STATUS_CLS[status])}>{TASK_STATUS_LABEL[status]}</Badge>;
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return <Badge variant="outline" className={cn("font-medium", PRIORITY_CLS[priority])}>{priority}</Badge>;
}
