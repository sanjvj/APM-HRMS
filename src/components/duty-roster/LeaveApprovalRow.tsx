import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Check, X } from "lucide-react";
import type { TeamRosterRow } from "@/api/dutyRoster";

export function reportName(r: TeamRosterRow) {
  return `${r.employee?.first_name ?? ""} ${r.employee?.last_name ?? ""}`.trim() || "Employee";
}

function fmtDay(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { weekday: "short", day: "2-digit", month: "short" });
}

function isWeekend(iso: string) {
  const day = new Date(iso).getDay();
  return day === 0 || day === 6;
}

interface Props {
  row: TeamRosterRow;
  selected: boolean;
  onSelectedChange: (checked: boolean) => void;
  onApprove: () => void;
  onReject: () => void;
  busy: boolean;
}

/** One direct report's monthly leave plan, with the approve / reject controls. */
export function LeaveApprovalRow({ row, selected, onSelectedChange, onApprove, onReject, busy }: Props) {
  const name = reportName(row);
  const pending = row.status === "PENDING";

  return (
    <div className="rounded-lg border bg-card p-3 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {pending && (
            <Checkbox
              checked={selected}
              onCheckedChange={(c) => onSelectedChange(c === true)}
              aria-label={`Select ${name}`}
              className="mt-1"
            />
          )}
          <div className="min-w-0">
            <div className="font-medium text-sm truncate">{name}</div>
            <div className="text-xs text-muted-foreground truncate">
              {row.employee?.employee_code}
              {row.employee?.designation ? ` · ${row.employee.designation}` : ""}
            </div>
          </div>
        </div>
        <Badge
          variant={row.status === "APPROVED" ? "default" : row.status === "REJECTED" ? "destructive" : "secondary"}
        >
          {row.status === "APPROVED" ? "Approved" : row.status === "REJECTED" ? "Rejected" : "Pending"}
        </Badge>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {row.leave_dates.map((d) => (
          <Badge
            key={d}
            variant="outline"
            className={isWeekend(d) ? "text-xs border-accent text-accent-foreground bg-accent/10" : "text-xs"}
          >
            {fmtDay(d)}
          </Badge>
        ))}
      </div>

      <p className="text-xs text-muted-foreground">
        Submitted {new Date(row.submitted_at).toLocaleString()}
        {row.status !== "PENDING" && row.reviewed_at
          ? ` · Decided ${new Date(row.reviewed_at).toLocaleString()}`
          : ""}
      </p>

      {row.status === "REJECTED" && row.review_note && (
        <p className="text-xs text-muted-foreground">Reason: {row.review_note}</p>
      )}

      {pending && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={onApprove} disabled={busy}>
            <Check className="h-4 w-4 mr-1" /> Approve
          </Button>
          <Button size="sm" variant="outline" onClick={onReject} disabled={busy}>
            <X className="h-4 w-4 mr-1" /> Reject
          </Button>
        </div>
      )}
    </div>
  );
}
