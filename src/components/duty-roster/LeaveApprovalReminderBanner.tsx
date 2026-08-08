import { useState } from "react";
import { Link } from "@/lib/router-compat";
import { CheckCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRosterStatus } from "@/features/duty-roster/rosterStatus";

/**
 * Reminder #3 — leave plans from direct reports waiting for a decision.
 * Never blocking: it nudges the manager but doesn't hold up their own work.
 */
export function LeaveApprovalReminderBanner() {
  const { approvalTask, loading, refreshing } = useRosterStatus();
  const [dismissed, setDismissed] = useState(false);

  if (loading || refreshing) return null;
  if (!approvalTask.pending || dismissed) return null;

  const n = approvalTask.count;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-muted/40 px-4 py-3 text-sm" role="status">
      <CheckCheck className="h-4 w-4 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <span className="font-medium">Leave approvals waiting</span>
        <span className="ml-1 opacity-90">
          {n} team member{n > 1 ? "s have" : " has"} picked leave days that need your approval.
        </span>
      </div>
      <div className="flex items-center gap-1">
        <Button asChild size="sm" variant="outline">
          <Link to="/duty-roster/approvals">Review leaves</Link>
        </Button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss reminder"
          className="rounded-md p-1.5 opacity-70 transition hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
