import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { STATUS_LABEL, type ProjectPriority, type ProjectStatus } from "@/api/projects";

const STATUS_CLS: Record<ProjectStatus, string> = {
  BACKLOG: "bg-muted text-muted-foreground border-border",
  PLANNING: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-300",
  IN_PROGRESS: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300",
  PAUSED: "bg-violet-500/10 text-violet-700 border-violet-500/20 dark:text-violet-300",
  DONE: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300",
  CANCELLED: "bg-rose-500/10 text-rose-700 border-rose-500/20 dark:text-rose-300",
};

export function statusDotClass(status: ProjectStatus) {
  return {
    BACKLOG: "bg-muted-foreground",
    PLANNING: "bg-sky-500",
    IN_PROGRESS: "bg-amber-500",
    PAUSED: "bg-violet-500",
    DONE: "bg-emerald-500",
    CANCELLED: "bg-rose-500",
  }[status];
}

const PRIORITY_CLS: Record<ProjectPriority, string> = {
  LOW: "bg-muted text-muted-foreground border-border",
  MEDIUM: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-300",
  HIGH: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300",
  CRITICAL: "bg-rose-500/10 text-rose-700 border-rose-500/20 dark:text-rose-300",
};

export function StatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <Badge variant="outline" className={cn("gap-1.5 font-medium", STATUS_CLS[status])}>
      <span className={cn("h-1.5 w-1.5 rounded-full", statusDotClass(status))} />
      {STATUS_LABEL[status]}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: ProjectPriority }) {
  return (
    <Badge variant="outline" className={cn("font-medium capitalize", PRIORITY_CLS[priority])}>
      {priority.toLowerCase()}
    </Badge>
  );
}
