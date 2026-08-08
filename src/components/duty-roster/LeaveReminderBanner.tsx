import { useState } from "react";
import { Link } from "@/lib/router-compat";
import { AlertTriangle, CalendarDays, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useRosterStatus } from "@/features/duty-roster/rosterStatus";

/**
 * Reminder #1 — the employee's OWN monthly leave days.
 * Shown only to people whose off preference is Monthly leave, and only until
 * their 4 days are submitted (or re-submitted after a rejection).
 * Completely independent from the shift-allotment reminder.
 */
export function LeaveReminderBanner() {
  const { leaveTask, leaveStatus, month, loading, refreshing } = useRosterStatus();
  const [dismissed, setDismissed] = useState(false);

  if (loading || refreshing) return null;
  if (!leaveTask.pending) return null;
  if (leaveTask.urgency === "blocking") return null; // handled by the blocking gate
  if (dismissed) return null;

  const key = `apm.roster.leave-banner.${month}.${leaveTask.urgency}`;
  if (leaveTask.urgency === "info" && typeof window !== "undefined" && localStorage.getItem(key)) {
    return null;
  }

  const rejected = leaveStatus === "REJECTED";
  const warn = leaveTask.urgency === "warning";

  const onDismiss = () => {
    setDismissed(true);
    if (leaveTask.urgency === "info") localStorage.setItem(key, "1");
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm",
        rejected || warn
          ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
          : "border-line bg-muted/40 text-foreground",
      )}
      role="status"
    >
      {rejected || warn ? (
        <AlertTriangle className="h-4 w-4 shrink-0" />
      ) : (
        <CalendarDays className="h-4 w-4 shrink-0 text-primary" />
      )}
      <div className="min-w-0 flex-1">
        <span className="font-medium">
          {rejected ? "Your leave days were rejected" : warn ? "Monthly leaves due in under 24 hours" : "Monthly leaves pending"}
        </span>
        <span className="ml-1 opacity-90">
          {rejected
            ? "Pick 4 valid leave days again for your manager to approve."
            : "Pick your 4 leave days for this month."}
          {leaveTask.deadline &&
            ` Due ${leaveTask.deadline.toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}.`}
        </span>
      </div>
      <div className="flex items-center gap-1">
        <Button asChild size="sm" variant={rejected || warn ? "default" : "outline"}>
          <Link to="/duty-roster">Pick leaves</Link>
        </Button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss reminder"
          className="rounded-md p-1.5 opacity-70 transition hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
