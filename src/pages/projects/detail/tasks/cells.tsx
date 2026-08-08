import { useEffect, useRef, useState } from "react";
import { CalendarIcon, UserRound } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { useUpdateTask } from "@/features/tasks/hooks";
import { useEmployees, useBusinessFunctions } from "@/features/employees/hooks";
import {
  TASK_PRIORITIES,
  TASK_STATUS_GROUPS,
  TASK_STATUS_LABEL,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from "@/api/tasks";
import { PriorityBadge, StatusBadge } from "@/pages/tasks/components/badges";
import { assigneeName } from "../helpers";

const triggerCls =
  "inline-flex min-h-9 max-w-full touch-manipulation items-center rounded-md px-1.5 py-1 text-left transition-colors hover:bg-muted active:bg-muted";

const popoverCls = "max-h-[60vh] overflow-y-auto overscroll-contain";

function useSave(task: Task, canEdit: boolean) {
  const update = useUpdateTask(task.project_id ?? undefined);
  return async (input: Record<string, unknown>) => {
    if (!canEdit) return;
    try {
      await update.mutateAsync({ id: task.id, input: input as never });
    } catch (e) {
      toast({
        title: "Could not save change",
        description: (e as Error).message,
        variant: "destructive",
      });
    }
  };
}

export function TaskStatusCell({ task, canEdit }: { task: Task; canEdit: boolean }) {
  const save = useSave(task, canEdit);
  const [open, setOpen] = useState(false);
  if (!canEdit) return <StatusBadge status={task.status} />;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={triggerCls}>
          <StatusBadge status={task.status} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12} className={cn("w-[min(14rem,calc(100vw-2rem))] p-1", popoverCls)}>
        {TASK_STATUS_GROUPS.map((g) => (
          <div key={g.key} className="py-1">
            <p className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {g.label}
            </p>
            {g.statuses.map((s: TaskStatus) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setOpen(false);
                  if (s !== task.status) void save({ status: s });
                }}
                className={cn(
                  "flex w-full items-center gap-2 min-h-9 rounded-md px-2 py-1.5 text-sm hover:bg-muted",
                  s === task.status && "bg-muted",
                )}
              >
                {TASK_STATUS_LABEL[s]}
              </button>
            ))}
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export function TaskPriorityCell({ task, canEdit }: { task: Task; canEdit: boolean }) {
  const save = useSave(task, canEdit);
  const [open, setOpen] = useState(false);
  if (!canEdit) return <PriorityBadge priority={task.priority} />;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={triggerCls}>
          <PriorityBadge priority={task.priority} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12} className={cn("w-[min(11rem,calc(100vw-2rem))] p-1", popoverCls)}>
        {TASK_PRIORITIES.map((p: TaskPriority) => (
          <button
            key={p}
            type="button"
            onClick={() => {
              setOpen(false);
              if (p !== task.priority) void save({ priority: p });
            }}
            className={cn(
              "flex w-full items-center min-h-9 rounded-md px-2 py-1.5 text-sm capitalize hover:bg-muted",
              p === task.priority && "bg-muted",
            )}
          >
            {p.toLowerCase()}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export function TaskDepartmentCell({ task, canEdit }: { task: Task; canEdit: boolean }) {
  const save = useSave(task, canEdit);
  const [open, setOpen] = useState(false);
  const { data: departments = [] } = useBusinessFunctions();
  const label = task.department?.name ?? null;

  const badge = label ? (
    <Badge variant="outline" className="font-medium">
      {label}
    </Badge>
  ) : (
    <span className="text-sm text-muted-foreground">—</span>
  );

  if (!canEdit) return badge;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={triggerCls}>
          {badge}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12} className={cn("w-[min(16rem,calc(100vw-2rem))] p-1", popoverCls)}>
        {departments.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => {
              setOpen(false);
              if (d.id !== task.department_id) void save({ department_id: d.id });
            }}
            className={cn(
              "flex w-full items-center min-h-9 rounded-md px-2 py-1.5 text-sm hover:bg-muted",
              d.id === task.department_id && "bg-muted",
            )}
          >
            {d.name}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export function TaskAssigneeCell({ task, canEdit }: { task: Task; canEdit: boolean }) {
  const save = useSave(task, canEdit);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const { data: employees = [] } = useEmployees({});
  const name = assigneeName(task);

  const content = name ? (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <UserRound className="h-3.5 w-3.5 opacity-60" />
      {name}
    </span>
  ) : (
    <span className="text-sm text-muted-foreground">Unassigned</span>
  );

  if (!canEdit) return content;

  // Only people from the task's own department can be assigned here.
  // Cross-department help goes through "Collaborate".
  const inDept = task.department_id
    ? employees.filter(
        (e) =>
          (e as { business_function_id?: string | null }).business_function_id ===
          task.department_id,
      )
    : [];

  const filtered = inDept.filter((e) =>
    `${e.first_name} ${e.last_name ?? ""} ${e.employee_code ?? ""}`
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );


  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={triggerCls}>
          {content}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12} className={cn("w-[min(18rem,calc(100vw-2rem))] p-2", popoverCls)}>
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search employee…"
          className="h-8 text-sm"
        />
        <div className="mt-2 max-h-60 overflow-y-auto">
          {filtered.slice(0, 60).map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => {
                setOpen(false);
                if (e.id !== task.assigned_to) void save({ assigned_to: e.id });
              }}
              className={cn(
                "flex w-full items-center justify-between min-h-9 rounded-md px-2 py-1.5 text-sm hover:bg-muted",
                e.id === task.assigned_to && "bg-muted",
              )}
            >
              <span>{`${e.first_name} ${e.last_name ?? ""}`.trim()}</span>
              <span className="text-xs text-muted-foreground">{e.employee_code}</span>
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="px-2 py-3 text-sm text-muted-foreground">
              {task.department_id ? "No employees in this department." : "Choose a department first."}
            </p>
          )}

        </div>
      </PopoverContent>
    </Popover>
  );
}

function toDate(value: string | null): Date | undefined {
  if (!value) return undefined;
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function toISO(d: Date) {
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function TaskDateCell({
  task,
  canEdit,
  field = "due_date",
  placeholder = "No due date set",
}: {
  task: Task;
  canEdit: boolean;
  field?: "due_date" | "start_date";
  placeholder?: string;
}) {
  const save = useSave(task, canEdit);
  const [open, setOpen] = useState(false);
  const value = task[field];
  const label = value ? new Date(`${value}T00:00:00`).toLocaleString(undefined, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }) : placeholder;

  if (!canEdit)
    return <span className="whitespace-nowrap text-sm text-muted-foreground">{label}</span>;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            triggerCls,
            "gap-1.5 whitespace-nowrap text-sm",
            value ? "text-foreground" : "text-muted-foreground",
          )}
        >
          <CalendarIcon className="h-3.5 w-3.5 opacity-60" />
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12} className={cn("w-auto p-0", popoverCls)}>
        <Calendar
          mode="single"
          selected={toDate(value)}
          onSelect={(d) => {
            setOpen(false);
            void save({ [field]: d ? toISO(d) : null });
          }}
          initialFocus
        />
        {value && (
          <div className="border-t p-2">
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => {
                setOpen(false);
                void save({ [field]: null });
              }}
            >
              Clear date
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function TaskTitleCell({ task, canEdit }: { task: Task; canEdit: boolean }) {
  const save = useSave(task, canEdit);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.title);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const commit = () => {
    setEditing(false);
    const next = draft.trim();
    if (!next) return;
    if (next !== task.title) void save({ title: next });
  };

  if (!canEdit) return <span className="font-medium">{task.title}</span>;

  if (editing)
    return (
      <Input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setDraft(task.title);
            setEditing(false);
          }
        }}
        className="h-8 min-w-[160px] text-sm"
      />
    );

  return (
    <button
      type="button"
      onClick={() => {
        setDraft(task.title);
        setEditing(true);
      }}
      className={cn(triggerCls, "font-medium")}
    >
      {task.title}
    </button>
  );
}
