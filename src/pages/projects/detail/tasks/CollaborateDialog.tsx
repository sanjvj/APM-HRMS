import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Paperclip, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { useBusinessFunctions, useEmployees } from "@/features/employees/hooks";
import { useCreateTask } from "@/features/tasks/hooks";
import {
  ALL_TASK_STATUSES,
  TASK_PRIORITIES,
  TASK_STATUS_LABEL,
  tasksApi,
  type Task,
  type TaskAttachment,
  type TaskPriority,
  type TaskStatus,
} from "@/api/tasks";

const schema = z.object({
  title: z.string().trim().min(2, "Task name is required").max(160),
  department_id: z.string().uuid("Choose a department"),
  assigned_to: z.string().uuid("Choose a collaborator"),
  status: z.enum(ALL_TASK_STATUSES as [TaskStatus, ...TaskStatus[]]),
  priority: z.enum(TASK_PRIORITIES as [TaskPriority, ...TaskPriority[]]),
  due_date: z.string().optional(),
  description: z.string().max(2000).optional(),
});

type FormValues = z.infer<typeof schema>;

export default function CollaborateDialog({
  open,
  onOpenChange,
  task,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  task: Task;
}) {
  const { data: departments = [] } = useBusinessFunctions();
  const { data: employees = [] } = useEmployees({});
  const createTask = useCreateTask();
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);

  const defaults: FormValues = {
    title: `Collaboration: ${task.title}`,
    department_id: "",
    assigned_to: "",
    status: "TODO",
    priority: task.priority,
    due_date: task.due_date ?? "",
    description: "",
  };

  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: defaults });

  const selectedDepartmentId = form.watch("department_id");
  const departmentEmployees = useMemo(
    () =>
      employees.filter(
        (e) =>
          (e as { business_function_id?: string | null }).business_function_id ===
          selectedDepartmentId,
      ),
    [employees, selectedDepartmentId],
  );

  const onSubmit = async (values: FormValues) => {
    try {
      setUploading(true);
      const attachments: TaskAttachment[] = [];
      for (const file of files) {
        attachments.push(await tasksApi.uploadAttachment(task.project_id ?? "shared", file));
      }
      await createTask.mutateAsync({
        title: values.title,
        description: values.description || null,
        status: values.status,
        priority: values.priority,
        due_date: values.due_date || null,
        assigned_to: values.assigned_to,
        department_id: values.department_id,
        project_id: task.project_id,
        parent_task_id: task.id,
        is_collaboration: true,
        attachments,
      });
      toast({
        title: "Collaboration requested",
        description: "The collaborator and their reporting chain have been notified.",
      });
      form.reset(defaults);
      setFiles([]);
      onOpenChange(false);
    } catch (e) {
      toast({
        title: "Could not request collaboration",
        description: (e as Error).message,
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const busy = uploading || createTask.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Ask another department to collaborate</DialogTitle>
          <DialogDescription>
            Creates a linked sub-task under “{task.title}”. The collaborator sees it in their own
            department view.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="department_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Department</FormLabel>
                  <Select
                    value={field.value}
                    onValueChange={(v) => {
                      field.onChange(v);
                      form.setValue("assigned_to", "", { shouldValidate: false });
                    }}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select department" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {departments.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {selectedDepartmentId && (
              <FormField
                control={form.control}
                name="assigned_to"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Collaborator</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select employee" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="max-h-72">
                        {departmentEmployees.length === 0 ? (
                          <p className="px-2 py-3 text-sm text-muted-foreground">
                            No employees in this department.
                          </p>
                        ) : (
                          departmentEmployees.map((e) => (
                            <SelectItem key={e.id} value={e.id}>
                              {`${e.first_name} ${e.last_name ?? ""}`.trim()} · {e.employee_code}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Task name</FormLabel>
                  <FormControl>
                    <Input placeholder="What help is needed?" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {ALL_TASK_STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {TASK_STATUS_LABEL[s]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="priority"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Priority</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {TASK_PRIORITIES.map((p) => (
                          <SelectItem key={p} value={p} className="capitalize">
                            {p.toLowerCase()}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="due_date"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Due date</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="What support do you need?" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-2">
              <FormLabel>Files &amp; media</FormLabel>
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground hover:bg-muted">
                <Paperclip className="h-4 w-4" />
                Attach files
                <input
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => setFiles((prev) => [...prev, ...Array.from(e.target.files ?? [])])}
                />
              </label>
              {files.map((f, i) => (
                <div
                  key={`${f.name}-${i}`}
                  className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-1.5 text-sm"
                >
                  <span className="truncate">{f.name}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Send collaboration request
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
