import { useEffect, useState, type ReactElement } from "react";
import { CheckCircle2, Circle, Clock, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ExitRequest, ExitChecklistItem } from "@/api/exit";
import { formatDateIST } from "@/lib/format";

interface Props {
  exit: ExitRequest;
  gate1ApproverName?: string | null;
  hrName?: string | null;
  checklist?: ExitChecklistItem[];
  fnfStatus?: "DRAFT" | "APPROVED" | "PAID" | null;
  letterIssuedAt?: string | null;
}

type StageState = "pending" | "in_progress" | "completed";
interface Stage {
  key: string;
  name: string;
  assignee: string;
  state: StageState;
  completedAt?: string | null;
  hint?: string;
}

function stateBadge(s: StageState) {
  const map: Record<StageState, { label: string; cls: string; icon: ReactElement }> = {
    pending: { label: "Pending", cls: "bg-muted text-muted-foreground", icon: <Circle className="h-3 w-3" /> },
    in_progress: { label: "In Progress", cls: "bg-amber-100 text-amber-800", icon: <Clock className="h-3 w-3" /> },
    completed: { label: "Completed", cls: "bg-emerald-100 text-emerald-800", icon: <CheckCircle2 className="h-3 w-3" /> },
  };
  const m = map[s];
  return <Badge className={m.cls + " hover:" + m.cls + " gap-1"}>{m.icon}{m.label}</Badge>;
}

export function noticeRemaining(exit: ExitRequest): number {
  if (!exit.resignation_date) return 0;
  const lwd = new Date(exit.resignation_date);
  lwd.setDate(lwd.getDate() + (exit.notice_days_required ?? 0));
  const diff = Math.ceil((lwd.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}

export default function ResignationTracker({
  exit, gate1ApproverName, hrName, checklist = [], fnfStatus, letterIssuedAt,
}: Props) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  const rem = noticeRemaining(exit);
  const checklistDone = checklist.length > 0 && checklist.every((c) => c.status === "DONE" || c.status === "NA");
  const checklistCount = checklist.length ? `${checklist.filter((c) => c.status === "DONE" || c.status === "NA").length}/${checklist.length}` : "0/9";

  const stages: Stage[] = [
    {
      key: "submitted",
      name: "Resignation Submitted",
      assignee: "You",
      state: "completed",
      completedAt: exit.resignation_date,
    },
    {
      key: "gate1",
      name: exit.gate1_status === "skipped" ? "Manager Approval (Skipped)" : `${gate1ApproverName ?? "Manager"} Approval`,
      assignee: exit.gate1_status === "skipped" ? "N/A (MD self-exit)" : (gate1ApproverName ?? "Immediate Manager"),
      state: exit.gate1_status === "accepted" || exit.gate1_status === "skipped"
        ? "completed"
        : exit.gate1_status === "flagged"
        ? "in_progress"
        : (exit.status === "DRAFT" ? "pending" : "in_progress"),
      completedAt: exit.gate1_decided_at,
      hint: exit.gate1_status === "flagged" ? "Flagged for discussion" : undefined,
    },
    {
      key: "hr_review",
      name: "HR Review",
      assignee: hrName ?? "HR",
      state: exit.gate2_started_at ? "completed"
        : exit.status === "PENDING_HR" ? "in_progress"
        : "pending",
      completedAt: exit.gate2_started_at,
    },
    {
      key: "checklist",
      name: `Exit Checklist (${checklistCount})`,
      assignee: hrName ?? "HR",
      state: checklistDone ? "completed"
        : exit.gate2_started_at ? "in_progress"
        : "pending",
      completedAt: exit.checklist_completed_at,
    },
    {
      key: "fnf",
      name: "F&F Settlement",
      assignee: hrName ?? "HR / Finance",
      state: fnfStatus === "APPROVED" || fnfStatus === "PAID" ? "completed"
        : fnfStatus === "DRAFT" ? "in_progress"
        : "pending",
    },
    {
      key: "letter",
      name: "Experience Letter Issued",
      assignee: hrName ?? "HR",
      state: letterIssuedAt ? "completed" : "pending",
      completedAt: letterIssuedAt,
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between rounded-lg border bg-muted/30 p-3">
        <div className="text-sm">
          <div className="font-semibold text-primary">{rem} days of notice remaining</div>
          <div className="text-xs text-muted-foreground">
            Resigned {formatDateIST(exit.resignation_date)} · Required {exit.notice_days_required}d
            {exit.gate1_confirmed_lwd && <> · Confirmed LWD {formatDateIST(exit.gate1_confirmed_lwd)}</>}
          </div>
        </div>
        {exit.caution_deposit_forfeited && (
          <Badge className="bg-rose-100 text-rose-800 hover:bg-rose-100">Caution deposit forfeited</Badge>
        )}
      </div>

      <ol className="relative border-l border-border ml-3 space-y-3">
        {stages.map((s) => (
          <li key={s.key} className="ml-4">
            <span className={`absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border ${
              s.state === "completed" ? "bg-emerald-500 border-emerald-600"
              : s.state === "in_progress" ? "bg-amber-400 border-amber-500"
              : "bg-muted border-border"
            }`} />
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2.5">
              <div>
                <div className="text-sm font-medium">{s.name}</div>
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <User className="h-3 w-3" /> {s.assignee}
                  {s.completedAt && <> · {formatDateIST(s.completedAt)}</>}
                  {s.hint && <> · {s.hint}</>}
                </div>
              </div>
              {stateBadge(s.state)}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
