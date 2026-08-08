import { useMemo, useState } from "react";
import { Loader2, Pencil, Plus, Trash2, ArrowUp, ArrowDown, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useEnumOptionLists, useSaveEnumOptions } from "@/features/admin/useDropdownOptions";
import { useModulePermissions } from "@/features/auth";
import type { EnumOption } from "@/api/systemConfig";

/** Lists backed by a Postgres enum type — adding new values requires a DB migration. */
const ENUM_BACKED = new Set([
  "app_role",
  "employment_type",
  "employment_status",
  "leave_type",
  "helpdesk_ticket_status",
]);

const FRIENDLY: Record<string, string> = {
  app_role: "Roles",
  employment_type: "Employment type",
  employment_status: "Employment status",
  leave_type: "Leave type",
  project_status: "Project status",
  task_status: "Task status",
  task_priority: "Task priority",
  helpdesk_category: "Helpdesk category",
  helpdesk_ticket_status: "Helpdesk ticket status",
};

const GROUPS: { title: string; description: string; names: string[] }[] = [
  {
    title: "Core HR & Employment",
    description: "Roles, statuses and leave types used across employee records.",
    names: ["app_role", "employment_status", "employment_type", "leave_type"],
  },
  {
    title: "Operations & Execution",
    description: "Statuses and priorities for projects and tasks.",
    names: ["project_status", "task_status", "task_priority"],
  },
  {
    title: "Internal Services",
    description: "Helpdesk categorisation and ticket lifecycle.",
    names: ["helpdesk_category", "helpdesk_ticket_status"],
  },
];

function friendly(name: string) {
  return FRIENDLY[name] ?? name.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function DropdownOptionsEditor() {
  const { isSuperAdmin, roles } = useModulePermissions("system_config");
  const canEdit = isSuperAdmin || roles.includes("MANAGER");
  const { data, isLoading, isError } = useEnumOptionLists();

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </div>
    );
  }
  if (isError) return <div className="text-destructive text-sm">Couldn't load dropdowns.</div>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Dropdown options</h2>
        <p className="text-sm text-muted-foreground">
          Manage the choices that appear in every dropdown across the app. Changes apply immediately.
          {!canEdit && " You have read-only access."}
        </p>
      </div>
      {(() => {
        const lists = data ?? [];
        const byName = new Map(lists.map((l) => [l.name, l]));
        const covered = new Set(GROUPS.flatMap((g) => g.names));
        const others = lists.filter((l) => !covered.has(l.name));
        const sections = [
          ...GROUPS.map((g) => ({
            title: g.title,
            description: g.description,
            items: g.names.map((n) => byName.get(n)).filter(Boolean) as typeof lists,
          })),
          ...(others.length
            ? [{ title: "Other", description: "Additional lists not yet grouped.", items: others }]
            : []),
        ];
        return sections
          .filter((s) => s.items.length > 0)
          .map((s) => (
            <section key={s.title} className="space-y-3">
              <div>
                <h3 className="text-base font-semibold">{s.title}</h3>
                <p className="text-sm text-muted-foreground">{s.description}</p>
              </div>
              <div className="space-y-4">
                {s.items.map((list) => (
                  <OptionListCard
                    key={list.name}
                    name={list.name}
                    options={list.options}
                    canEdit={canEdit}
                  />
                ))}
              </div>
            </section>
          ));
      })()}
    </div>
  );
}

interface OptionListCardProps {
  name: string;
  options: EnumOption[];
  canEdit: boolean;
}

function OptionListCard({ name, options, canEdit }: OptionListCardProps) {
  const save = useSaveEnumOptions();
  const enumBacked = ENUM_BACKED.has(name);
  const [editing, setEditing] = useState<{ mode: "add" | "edit"; option: EnumOption } | null>(null);
  const [deleting, setDeleting] = useState<EnumOption | null>(null);

  const sorted = useMemo(
    () => [...options].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.label.localeCompare(b.label)),
    [options],
  );

  function persist(next: EnumOption[], successMsg: string) {
    // Re-number sort to 10, 20, 30 … for sanity.
    const normalized = next.map((o, i) => ({ ...o, sort: (i + 1) * 10 }));
    save.mutate(
      { name, options: normalized },
      {
        onSuccess: () => toast.success(successMsg),
        onError: (e: Error) => toast.error(e.message),
      },
    );
  }

  function handleSubmit(input: EnumOption) {
    if (!editing) return;
    if (editing.mode === "add") {
      if (sorted.some((o) => o.value === input.value)) {
        toast.error(`Value "${input.value}" already exists.`);
        return;
      }
      persist([...sorted, input], "Option added");
    } else {
      persist(
        sorted.map((o) => (o.value === editing.option.value ? { ...o, label: input.label } : o)),
        "Option updated",
      );
    }
    setEditing(null);
  }

  function handleDelete(opt: EnumOption) {
    if (name === "app_role" && opt.value === "MD") {
      toast.error("Super Admin is a protected role and cannot be removed.");
      setDeleting(null);
      return;
    }
    persist(sorted.filter((o) => o.value !== opt.value), "Option removed");
    setDeleting(null);
  }

  function move(opt: EnumOption, dir: -1 | 1) {
    const idx = sorted.findIndex((o) => o.value === opt.value);
    const next = idx + dir;
    if (idx < 0 || next < 0 || next >= sorted.length) return;
    const arr = [...sorted];
    [arr[idx], arr[next]] = [arr[next], arr[idx]];
    persist(arr, "Order updated");
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">{friendly(name)}</CardTitle>
            <CardDescription className="font-mono text-xs">enum_options.{name}</CardDescription>
          </div>
          {canEdit && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setEditing({ mode: "add", option: { value: "", label: "", sort: (sorted.length + 1) * 10 } })
              }
              disabled={save.isPending}
            >
              <Plus className="mr-1.5 h-4 w-4" /> Add option
            </Button>
          )}
        </div>
        {enumBacked && canEdit && (
          <div className="mt-2 flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-2 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            <span>
              This list is backed by a database enum. You can rename, reorder or delete entries,
              but adding a brand-new code requires a database migration.
            </span>
          </div>
        )}
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="py-1 pr-2 w-10">#</th>
              <th className="py-1 pr-4">Label</th>
              <th className="py-1 pr-4">Value (code)</th>
              {canEdit && <th className="py-1 pr-2 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 && (
              <tr>
                <td colSpan={canEdit ? 4 : 3} className="py-3 text-muted-foreground">
                  No options yet.
                </td>
              </tr>
            )}
            {sorted.map((o, i) => (
              <tr key={o.value} className="border-t">
                <td className="py-2 pr-2 text-muted-foreground">{i + 1}</td>
                <td className="py-2 pr-4 font-medium">{o.label}</td>
                <td className="py-2 pr-4 font-mono text-xs text-muted-foreground">{o.value}</td>
                {canEdit && (
                  <td className="py-2 pr-2">
                    <div className="flex items-center justify-end gap-1">
                      <Button size="icon" variant="ghost" disabled={i === 0 || save.isPending} onClick={() => move(o, -1)}>
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" disabled={i === sorted.length - 1 || save.isPending} onClick={() => move(o, 1)}>
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" disabled={save.isPending} onClick={() => setEditing({ mode: "edit", option: o })}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" disabled={save.isPending} onClick={() => setDeleting(o)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>

      {editing && (
        <OptionDialog
          mode={editing.mode}
          initial={editing.option}
          valueLocked={editing.mode === "edit" || enumBacked}
          onCancel={() => setEditing(null)}
          onSubmit={handleSubmit}
        />
      )}

      {deleting && (
        <AlertDialog open onOpenChange={(o) => !o && setDeleting(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove “{deleting.label}”?</AlertDialogTitle>
              <AlertDialogDescription>
                It will disappear from this dropdown immediately. Existing records still using this
                value (<span className="font-mono">{deleting.value}</span>) will keep their data,
                but the option won't be selectable for new entries.
                {enumBacked && (
                  <span className="mt-2 block text-amber-700 dark:text-amber-300">
                    The underlying database enum value isn't removed — only the dropdown entry.
                  </span>
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => handleDelete(deleting)}>Remove</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </Card>
  );
}

interface OptionDialogProps {
  mode: "add" | "edit";
  initial: EnumOption;
  valueLocked: boolean;
  onCancel: () => void;
  onSubmit: (o: EnumOption) => void;
}

function OptionDialog({ mode, initial, valueLocked, onCancel, onSubmit }: OptionDialogProps) {
  const [label, setLabel] = useState(initial.label);
  const [value, setValue] = useState(initial.value);

  function submit() {
    const cleanLabel = label.trim();
    const cleanValue = value.trim();
    if (!cleanLabel) return toast.error("Label is required.");
    if (!cleanValue) return toast.error("Value (code) is required.");
    if (!/^[A-Z0-9_]+$/.test(cleanValue)) {
      return toast.error("Value must be UPPER_SNAKE_CASE (A-Z, 0-9, _).");
    }
    onSubmit({ value: cleanValue, label: cleanLabel, sort: initial.sort });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "add" ? "Add option" : "Edit option"}</DialogTitle>
          <DialogDescription>
            Label is what users see. Value is the stable code stored in the database.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="opt-label">Label</Label>
            <Input id="opt-label" value={label} onChange={(e) => setLabel(e.target.value)} autoFocus />
          </div>
          <div className="space-y-1">
            <Label htmlFor="opt-value">Value (code)</Label>
            <Input
              id="opt-value"
              value={value}
              onChange={(e) => setValue(e.target.value.toUpperCase())}
              disabled={valueLocked}
              placeholder="EXAMPLE_CODE"
              className="font-mono"
            />
            {valueLocked && (
              <p className="text-xs text-muted-foreground">
                {mode === "edit"
                  ? "Value can't be changed — it's referenced by existing records."
                  : "This list is backed by a database enum. Ask engineering to add a new code first."}
              </p>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button onClick={submit} disabled={valueLocked && mode === "add"}>
            {mode === "add" ? "Add" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
