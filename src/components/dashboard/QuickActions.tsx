import { useEffect, useMemo, useState } from "react";
import { Link } from "@/lib/router-compat";
import {
  UserPlus, CalendarCheck, Send, ShieldPlus, Receipt, Wallet, Sparkles,
  LifeBuoy, Trophy, ClipboardList, MessageSquare, FileText, Users,
  SlidersHorizontal, ArrowUp, ArrowDown, Plus, X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export type QuickActionKind = "link" | "dialog";
export type QuickActionDialog = "request_advance" | "appreciate";

export interface QuickActionDef {
  id: string;
  label: string;
  icon: React.ElementType;
  tint: string;
  kind: QuickActionKind;
  to?: string;
  dialog?: QuickActionDialog;
}

/** Master catalog. Every entry MUST route somewhere real or open a working dialog. */
export const QUICK_ACTION_CATALOG: QuickActionDef[] = [
  { id: "add_employee",    label: "Add Employee",     icon: UserPlus,     tint: "hsl(var(--primary))",       kind: "link", to: "/employees/new" },
  { id: "mark_attendance", label: "Mark Attendance",  icon: CalendarCheck, tint: "hsl(var(--tile-blue))",    kind: "link", to: "/attendance" },
  { id: "request_leave",   label: "Request Leave",    icon: Send,         tint: "hsl(var(--tile-green))",    kind: "link", to: "/leaves" },
  { id: "add_permission",  label: "Add Permission",   icon: ShieldPlus,   tint: "hsl(var(--accent))",        kind: "link", to: "/attendance/permissions" },
  { id: "run_payroll",     label: "Run Payroll",      icon: Receipt,      tint: "hsl(var(--tile-violet))",   kind: "link", to: "/payroll" },
  { id: "req_advance",     label: "Req. Advance",     icon: Wallet,      tint: "hsl(var(--tile-violet))",    kind: "dialog", dialog: "request_advance" },
  { id: "appreciate",      label: "Appreciate",       icon: Sparkles,    tint: "hsl(var(--accent))",         kind: "dialog", dialog: "appreciate" },
  { id: "helpdesk",        label: "Helpdesk",         icon: LifeBuoy,    tint: "hsl(var(--tile-blue))",      kind: "link", to: "/helpdesk" },
  { id: "leaderboard",     label: "Leaderboard",      icon: Trophy,      tint: "hsl(var(--accent))",         kind: "link", to: "/leaderboard" },
  { id: "chat",            label: "Team Chat",        icon: MessageSquare, tint: "hsl(var(--tile-blue))",    kind: "link", to: "/chat" },
  { id: "handbook",        label: "Handbook",         icon: FileText,    tint: "hsl(var(--muted-foreground))", kind: "link", to: "/handbook" },
  { id: "employees",       label: "Employees",        icon: Users,       tint: "hsl(var(--primary))",        kind: "link", to: "/employees" },
];

export const DEFAULT_QUICK_ACTION_IDS = [
  "add_employee", "mark_attendance", "request_leave",
  "add_permission", "run_payroll", "req_advance", "appreciate",
];

const STORAGE_KEY = "apm.dashboard.quickActions.v1";
export const QUICK_ACTIONS_MIN = 3;
export const QUICK_ACTIONS_MAX = 9;

function loadIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_QUICK_ACTION_IDS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_QUICK_ACTION_IDS;
    const valid = parsed.filter((id) => QUICK_ACTION_CATALOG.some((a) => a.id === id));
    if (valid.length < QUICK_ACTIONS_MIN) return DEFAULT_QUICK_ACTION_IDS;
    return valid.slice(0, QUICK_ACTIONS_MAX);
  } catch {
    return DEFAULT_QUICK_ACTION_IDS;
  }
}

export function useQuickActions() {
  const [ids, setIds] = useState<string[]>(() => loadIds());
  const save = (next: string[]) => {
    setIds(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* no-op */ }
  };
  const actions = useMemo(
    () => ids
      .map((id) => QUICK_ACTION_CATALOG.find((a) => a.id === id))
      .filter((a): a is QuickActionDef => !!a),
    [ids],
  );
  return { ids, actions, save };
}

interface CustomizeProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  currentIds: string[];
  onSave: (ids: string[]) => void;
}

export function QuickActionsCustomizeDialog({ open, onOpenChange, currentIds, onSave }: CustomizeProps) {
  const [draft, setDraft] = useState<string[]>(currentIds);

  useEffect(() => { if (open) setDraft(currentIds); }, [open, currentIds]);

  const selected = draft
    .map((id) => QUICK_ACTION_CATALOG.find((a) => a.id === id))
    .filter((a): a is QuickActionDef => !!a);
  const available = QUICK_ACTION_CATALOG.filter((a) => !draft.includes(a.id));

  const canAddMore = draft.length < QUICK_ACTIONS_MAX;
  const canRemove = draft.length > QUICK_ACTIONS_MIN;

  function move(idx: number, dir: -1 | 1) {
    const next = [...draft];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setDraft(next);
  }
  function remove(id: string) {
    if (!canRemove) { toast.error(`Keep at least ${QUICK_ACTIONS_MIN} quick actions.`); return; }
    setDraft(draft.filter((x) => x !== id));
  }
  function add(id: string) {
    if (!canAddMore) { toast.error(`You can pin up to ${QUICK_ACTIONS_MAX} quick actions.`); return; }
    setDraft([...draft, id]);
  }
  function reset() { setDraft(DEFAULT_QUICK_ACTION_IDS); }
  function save() {
    if (draft.length < QUICK_ACTIONS_MIN || draft.length > QUICK_ACTIONS_MAX) return;
    onSave(draft);
    onOpenChange(false);
    toast.success("Quick actions updated");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4" /> Customize quick actions
          </DialogTitle>
          <DialogDescription>
            Pin {QUICK_ACTIONS_MIN}–{QUICK_ACTIONS_MAX} shortcuts to the dashboard. Reorder to change how they
            appear. Currently pinned:{" "}
            <span className={cn(
              "font-medium",
              draft.length < QUICK_ACTIONS_MIN || draft.length > QUICK_ACTIONS_MAX ? "text-destructive" : "text-foreground",
            )}>{draft.length}</span>.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 md:grid-cols-2">
          <section>
            <div className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Pinned ({selected.length})
            </div>
            <div className="space-y-1.5">
              {selected.map((a, i) => (
                <div key={a.id}
                  className="flex items-center gap-2 rounded-lg border border-border/60 bg-background/50 p-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
                    style={{ background: `color-mix(in hsl, ${a.tint} 18%, hsl(var(--card)))`, color: a.tint }}>
                    <a.icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{a.label}</div>
                    <div className="truncate text-[10px] text-muted-foreground">
                      {a.kind === "link" ? a.to : "Opens dialog"}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <Button size="icon" variant="ghost" className="h-7 w-7"
                      disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7"
                      disabled={i === selected.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7"
                      disabled={!canRemove} onClick={() => remove(a.id)} aria-label="Remove">
                      <X className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
              {selected.length === 0 && (
                <div className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                  Add at least {QUICK_ACTIONS_MIN} shortcuts.
                </div>
              )}
            </div>
          </section>

          <section>
            <div className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Available ({available.length})
            </div>
            <div className="max-h-[320px] space-y-1.5 overflow-y-auto pr-1">
              {available.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => add(a.id)}
                  disabled={!canAddMore}
                  className="flex w-full items-center gap-2 rounded-lg border border-border/60 bg-background/40 p-2 text-left transition hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
                    style={{ background: `color-mix(in hsl, ${a.tint} 18%, hsl(var(--card)))`, color: a.tint }}>
                    <a.icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{a.label}</div>
                    <div className="truncate text-[10px] text-muted-foreground">
                      {a.kind === "link" ? a.to : "Opens dialog"}
                    </div>
                  </div>
                  <Plus className="h-4 w-4 text-muted-foreground" />
                </button>
              ))}
              {available.length === 0 && (
                <div className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                  Everything is pinned.
                </div>
              )}
            </div>
          </section>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" onClick={reset}>Reset to defaults</Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={save} disabled={draft.length < QUICK_ACTIONS_MIN || draft.length > QUICK_ACTIONS_MAX}>
              Save
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface RendererProps {
  actions: QuickActionDef[];
  chairman: boolean;
  onOpenDialog: (d: QuickActionDialog) => void;
}

export function QuickActionsGrid({ actions, chairman, onOpenDialog }: RendererProps) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {actions.map((a) => {
        const Icon = a.icon;
        const commonClass =
          "group flex flex-col items-center justify-center gap-2 rounded-2xl border border-[hsl(var(--bento-border))] px-3 py-4 text-center transition-all hover:-translate-y-0.5 hover:shadow-xs disabled:opacity-60";
        const bg = { background: `color-mix(in hsl, ${a.tint} 10%, hsl(var(--card)))` };
        const iconWrap = {
          background: `color-mix(in hsl, ${a.tint} 20%, hsl(var(--card)))`,
          color: a.tint,
        };
        const inner = (
          <>
            <span className="flex h-9 w-9 items-center justify-center rounded-full" style={iconWrap}>
              <Icon className="h-4 w-4" />
            </span>
            <span className="text-xs font-medium leading-tight">{a.label}</span>
          </>
        );
        if (a.kind === "link" && a.to) {
          return (
            <Link key={a.id} to={a.to} aria-disabled={chairman}
              onClick={(e) => { if (chairman) e.preventDefault(); }}
              className={commonClass} style={bg}>
              {inner}
            </Link>
          );
        }
        return (
          <button key={a.id} type="button" disabled={chairman}
            onClick={() => a.dialog && onOpenDialog(a.dialog)}
            className={commonClass} style={bg}>
            {inner}
          </button>
        );
      })}
    </div>
  );
}
