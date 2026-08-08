import { useEffect, useRef, useState } from "react";
import { CalendarIcon, ExternalLink } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { useUpdateProject } from "@/features/projects/hooks";
import {
  PRIORITIES,
  STATUS_GROUPS,
  STATUS_LABEL,
  type Project,
  type ProjectPriority,
  type ProjectStatus,
} from "@/api/projects";
import { PriorityBadge, StatusBadge, statusDotClass } from "../badges";
import { useCanManageProjects } from "../../permissions";

function useSave(project: Project) {
  const update = useUpdateProject();
  return async (input: Record<string, unknown>) => {
    try {
      await update.mutateAsync({ id: project.id, input: input as never });
    } catch (e) {
      toast({
        title: "Could not save change",
        description: (e as Error).message,
        variant: "destructive",
      });
    }
  };
}

const triggerCls =
  "inline-flex max-w-full items-center rounded-md px-1 py-0.5 text-left transition-colors hover:bg-muted";

export function StatusCell({ project }: { project: Project }) {
  const canEdit = useCanManageProjects();
  const save = useSave(project);
  const [open, setOpen] = useState(false);

  if (!canEdit) return <StatusBadge status={project.status} />;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={triggerCls} onClick={(e) => e.stopPropagation()}>
          <StatusBadge status={project.status} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-52 p-1" onClick={(e) => e.stopPropagation()}>
        {STATUS_GROUPS.map((g) => (
          <div key={g.key} className="py-1">
            <p className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {g.label}
            </p>
            {g.statuses.map((s: ProjectStatus) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setOpen(false);
                  if (s !== project.status) void save({ status: s });
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted",
                  s === project.status && "bg-muted",
                )}
              >
                <span className={cn("h-2 w-2 rounded-full", statusDotClass(s))} />
                {STATUS_LABEL[s]}
              </button>
            ))}
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export function PriorityCell({ project }: { project: Project }) {
  const canEdit = useCanManageProjects();
  const save = useSave(project);
  const [open, setOpen] = useState(false);

  if (!canEdit) return <PriorityBadge priority={project.priority} />;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={triggerCls} onClick={(e) => e.stopPropagation()}>
          <PriorityBadge priority={project.priority} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-40 p-1" onClick={(e) => e.stopPropagation()}>
        {PRIORITIES.map((p: ProjectPriority) => (
          <button
            key={p}
            type="button"
            onClick={() => {
              setOpen(false);
              if (p !== project.priority) void save({ priority: p });
            }}
            className={cn(
              "flex w-full items-center rounded-md px-2 py-1.5 text-sm capitalize hover:bg-muted",
              p === project.priority && "bg-muted",
            )}
          >
            {p.toLowerCase()}
          </button>
        ))}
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

export function DateCell({
  project,
  field,
  placeholder = "Set date",
}: {
  project: Project;
  field: "start_date" | "due_date";
  placeholder?: string;
}) {
  const canEdit = useCanManageProjects();
  const save = useSave(project);
  const [open, setOpen] = useState(false);
  const value = project[field];

  const label = value ? new Date(`${value}T00:00:00`).toLocaleDateString() : placeholder;

  if (!canEdit)
    return <span className="text-sm text-muted-foreground">{value ? label : "—"}</span>;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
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
      <PopoverContent align="start" className="w-auto p-0" onClick={(e) => e.stopPropagation()}>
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

export function UrlCell({ project }: { project: Project }) {
  const canEdit = useCanManageProjects();
  const save = useSave(project);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(project.url ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const commit = () => {
    setEditing(false);
    const next = draft.trim() || null;
    if (next !== (project.url ?? null)) void save({ url: next });
  };

  if (editing) {
    return (
      <Input
        ref={inputRef}
        value={draft}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setDraft(project.url ?? "");
            setEditing(false);
          }
        }}
        placeholder="https://"
        className="h-8 min-w-[140px] text-sm"
      />
    );
  }

  if (!canEdit)
    return project.url ? (
      <a
        href={project.url}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
      >
        Link <ExternalLink className="h-3.5 w-3.5" />
      </a>
    ) : (
      <span className="text-sm text-muted-foreground">—</span>
    );

  return (
    <div className="flex items-center gap-1">
      {project.url ? (
        <a
          href={project.url}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
        >
          Link <ExternalLink className="h-3.5 w-3.5" />
        </a>
      ) : null}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setDraft(project.url ?? "");
          setEditing(true);
        }}
        className={cn(triggerCls, "text-sm text-muted-foreground")}
      >
        {project.url ? "Edit" : "Add URL"}
      </button>
    </div>
  );
}

export function TextCell({
  project,
  field,
  className,
  placeholder = "Untitled",
  multiline = false,
}: {
  project: Project;
  field: "title" | "description";
  className?: string;
  placeholder?: string;
  multiline?: boolean;
}) {
  const canEdit = useCanManageProjects();
  const save = useSave(project);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(project[field] ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const current = project[field] ?? "";

  const commit = () => {
    setEditing(false);
    const next = draft.trim();
    if (field === "title" && !next) return;
    const value = field === "title" ? next : next || null;
    if (value !== (current || (field === "title" ? "" : null))) void save({ [field]: value });
  };

  if (!canEdit)
    return (
      <span className={cn(className, !current && "text-muted-foreground")}>
        {current || (multiline ? "" : "—")}
      </span>
    );

  if (editing)
    return (
      <Input
        ref={inputRef}
        value={draft}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setDraft(current);
            setEditing(false);
          }
        }}
        className="h-8 text-sm"
      />
    );

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setDraft(current);
        setEditing(true);
      }}
      className={cn(triggerCls, "block w-full truncate", className, !current && "text-muted-foreground")}
    >
      {current || placeholder}
    </button>
  );
}
