import { useState } from "react";
import { Link } from "@/lib/router-compat";
import { AlertTriangle, Clock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useRosterStatus } from "@/features/duty-roster/rosterStatus";

/**
 * Reminder #2 — shift timings this user must allot to their direct reports.
 * Separate state, separate dismiss key and separate deadline from the leave
 * reminder, so the two never collide or mask each other.
 */
export function ShiftAssignmentReminderBanner() {
  const { shiftTask, pending, month, loading, refreshing } = useRosterStatus();
  const [dismissed, setDismissed] = useState(false);

  if (loading || refreshing) return null;
  if (!shiftTask.pending) return null;
  if (shiftTask.urgency === "blocking") return null; // handled by the blocking gate
  if (dismissed) return null;

  const key = `apm.roster.shift-banner.${month}.${shiftTask.urgency}`;
  if (shiftTask.urgency === "info" && typeof window !== "undefined" && localStorage.getItem(key)) {
    return null;
  }

  const warn = shiftTask.urgency === "warning";
  const n = shiftTask.count;

  const onDismiss = () => {
    setDismissed(true);
    if (shiftTask.urgency === "info") localStorage.setItem(key, "1");
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm",
        warn
          ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
          : "border-line bg-muted/40 text-foreground",
      )}
      role="status"
    >
      {warn ? <AlertTriangle className="h-4 w-4 shrink-0" /> : <Clock className="h-4 w-4 shrink-0 text-primary" />}
      <div className="min-w-0 flex-1">
        <span className="font-medium">
          {warn ? "Shift timings due in under 24 hours" : "Shift timings pending"}
        </span>
        <span className="ml-1 opacity-90">
          {n} team member{n > 1 ? "s" : ""} still need shift timings
          {pending?.weeks_in_month ? ` for all ${pending.weeks_in_month} weeks` : ""}.
          {shiftTask.deadline &&
            ` Due ${shiftTask.deadline.toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}.`}
        </span>
      </div>
      <div className="flex items-center gap-1">
        <Button asChild size="sm" variant={warn ? "default" : "outline"}>
          <Link to="/duty-roster">Assign shifts</Link>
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
