import { useEffect, useState } from "react";
import { z } from "zod";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { useCreateTask } from "@/features/tasks/hooks";
import { useProjects } from "@/features/projects/hooks";
import { toast } from "@/hooks/use-toast";
import { ALL_TASK_STATUSES, TASK_STATUS_LABEL, type TaskPriority, type TaskStatus } from "@/api/tasks";

const STATUSES: TaskStatus[] = ALL_TASK_STATUSES;
const PRIORITIES: TaskPriority[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

// On create, only these initial statuses are allowed
const CREATE_ALLOWED_STATUSES: TaskStatus[] = ["TODO", "SCHEDULED", "IN_PROGRESS", "ON_HOLD"];

const uuid = z.string().uuid();
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date");

const taskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Title must be at least 3 characters")
      .max(120, "Title must be under 120 characters"),
    description: z
      .string()
      .trim()
      .max(2000, "Description must be under 2000 characters")
      .optional()
      .transform((v) => (v ? v : null)),
    status: z.enum(["TODO", "SCHEDULED", "IN_PROGRESS", "ON_HOLD", "IN_REVIEW", "RE_WORK", "DROPPED", "COMPLETED"]).refine(
      (s) => CREATE_ALLOWED_STATUSES.includes(s as TaskStatus),
      { message: "New tasks must start as To-do, Scheduled, In Progress, or On Hold" },
    ),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
    start_date: isoDate.optional().nullable(),
    due_date: isoDate.optional().nullable(),
    project_id: uuid.nullable().optional(),
  })
  .refine(
    (v) => !v.start_date || !v.due_date || new Date(v.start_date) <= new Date(v.due_date),
    { path: ["due_date"], message: "Due date must be on or after start date" },
  );

export default function TaskDialog({
  open,
  onOpenChange,
  initialTitle,
  initialDescription,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialTitle?: string;
  initialDescription?: string;
}) {
  const [title, setTitle] = useState(initialTitle ?? "");
  const [description, setDescription] = useState(initialDescription ?? "");
  const [status, setStatus] = useState<TaskStatus>("TODO");
  const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [projectId, setProjectId] = useState<string>("none");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const create = useCreateTask();
  const { data: projects = [] } = useProjects();

  useEffect(() => {
    if (open) {
      setTitle(initialTitle ?? "");
      setDescription(initialDescription ?? "");
      setErrors({});
    }
  }, [open, initialTitle, initialDescription]);


  const reset = () => {
    setTitle(""); setDescription(""); setStatus("TODO"); setPriority("MEDIUM");
    setStartDate(""); setDueDate(""); setProjectId("none"); setErrors({});
  };

  const submit = async () => {
    setErrors({});
    const parsed = taskSchema.safeParse({
      title,
      description: description || undefined,
      status,
      priority,
      start_date: startDate || null,
      due_date: dueDate || null,
      project_id: projectId !== "none" ? projectId : null,
    });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0]?.toString() ?? "form";
        if (!map[key]) map[key] = issue.message;
      }
      setErrors(map);
      toast({ title: "Please fix the highlighted fields", variant: "destructive" });
      return;
    }
    try {
      await create.mutateAsync(parsed.data as never);
      toast({ title: "Task created" });
      reset();
      onOpenChange(false);
    } catch (e) {
      toast({ title: "Could not create task", description: (e as Error).message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>New task</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Title <span className="text-destructive">*</span></Label>
            <Input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Draft training deck" aria-invalid={!!errors.title} />
            {errors.title && <p className="text-xs text-destructive">{errors.title}</p>}
          </div>
          <div className="space-y-1.5">
            <Label>Description</Label>
            <Textarea value={description} maxLength={2000} onChange={(e) => setDescription(e.target.value)} rows={3} aria-invalid={!!errors.description} />
            {errors.description && <p className="text-xs text-destructive">{errors.description}</p>}
          </div>
          <div className="space-y-1.5">
            <Label>Project</Label>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— None —</SelectItem>
                {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as TaskStatus)}>
                <SelectTrigger aria-invalid={!!errors.status}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUSES.map((s) => (
                    <SelectItem key={s} value={s} disabled={!CREATE_ALLOWED_STATUSES.includes(s)}>
                      {TASK_STATUS_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.status && <p className="text-xs text-destructive">{errors.status}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as TaskPriority)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PRIORITIES.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Start date</Label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} aria-invalid={!!errors.start_date} />
              {errors.start_date && <p className="text-xs text-destructive">{errors.start_date}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Due date</Label>
              <Input type="date" value={dueDate} min={startDate || undefined} onChange={(e) => setDueDate(e.target.value)} aria-invalid={!!errors.due_date} />
              {errors.due_date && <p className="text-xs text-destructive">{errors.due_date}</p>}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={create.isPending}>{create.isPending ? "Creating…" : "Create"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
