import { useNavigate, useLocation } from "@/lib/router-compat";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";
import { useRosterStatus } from "@/features/duty-roster/rosterStatus";

/**
 * Last-resort blocking modal.
 * Shown ONLY inside the final hours before a deadline and only for the task
 * category that is actually outstanding for this user — leaves and shift
 * timings are evaluated separately, so finishing one clears its own gate.
 * Approvals never block.
 */
export function MonthlyRosterGate() {
  const navigate = useNavigate();
  const location = useLocation();
  const { pending, leaveTask, shiftTask, leaveStatus, loading, refreshing } = useRosterStatus();

  // Never show on the roster page itself so users can actually finish the task.
  if (location.pathname.startsWith("/duty-roster")) return null;
  // Never flash back while the pending check is being re-verified after work is done.
  if (loading || refreshing) return null;
  if (!pending) return null;

  const leaveBlocking = leaveTask.pending && leaveTask.urgency === "blocking";
  const shiftBlocking = shiftTask.pending && shiftTask.urgency === "blocking";
  if (!leaveBlocking && !shiftBlocking) return null;

  // One task at a time — the more urgent deadline wins.
  const useLeave =
    leaveBlocking &&
    (!shiftBlocking ||
      (leaveTask.hoursLeft ?? Infinity) <= (shiftTask.hoursLeft ?? Infinity));
  const task = useLeave ? leaveTask : shiftTask;

  const monthLabel = new Date(pending.month).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const hrs = task.hoursLeft !== null ? Math.max(0, Math.round(task.hoursLeft)) : null;
  const overdue = task.hoursLeft !== null && task.hoursLeft <= 0;
  const title = useLeave ? "Monthly leaves" : "Shift timings";

  return (
    <Dialog open onOpenChange={() => { /* non-dismissible */ }}>
      <DialogContent
        className="sm:max-w-lg [&>button]:hidden"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <div className="mx-auto rounded-full bg-amber-500/15 p-3 mb-2">
            <AlertTriangle className="h-6 w-6 text-amber-600 dark:text-amber-400" />
          </div>
          <DialogTitle className="text-center">
            {overdue ? `${title} overdue — ${monthLabel}` : `${title} due in ${hrs} hour${hrs === 1 ? "" : "s"}`}
          </DialogTitle>
          <DialogDescription className="text-center pt-2">
            {overdue
              ? "The deadline has passed. Finish now — points are deducted once the grace window closes."
              : `Finish before ${task.deadline?.toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })} to keep your on-time points.`}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border bg-muted/40 p-3 text-sm">
          <div className="font-medium mb-1">Outstanding for {monthLabel}</div>
          <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
            {useLeave ? (
              <li>
                {leaveStatus === "REJECTED"
                  ? "Your leave days were rejected — pick 4 valid days again."
                  : "Pick your 4 leave days for the month."}
              </li>
            ) : (
              <li>
                {shiftTask.count} team member{shiftTask.count > 1 ? "s" : ""} still need shift timings for all {pending.weeks_in_month} weeks.
              </li>
            )}
          </ul>
        </div>

        <DialogFooter>
          <Button className="w-full" onClick={() => navigate("/duty-roster")}>
            Open Duty Roster
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
