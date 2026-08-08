import { useState } from "react";
import { CalendarClock, X } from "lucide-react";
import { useCurrentEmployee } from "@/features/auth";

/**
 * Non-intrusive reminder shown while HR hasn't recorded the employee's
 * off preference (weekly off vs monthly leave). Only HR/MD can set it, so
 * this banner just nudges the employee to ask — it never blocks the app.
 */
export function OffPreferenceBanner() {
  const [dismissed, setDismissed] = useState(false);
  const empQ = useCurrentEmployee();
  const emp = empQ.data as (typeof empQ.data & { off_preference?: string | null }) | null | undefined;

  if (dismissed || !emp) return null;
  if (emp.off_preference) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/40 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
      <div className="flex items-center gap-2">
        <CalendarClock className="h-4 w-4 shrink-0" />
        <span>
          Your off preference (weekly off or monthly leave) isn't recorded yet. Ask HR to set it on your profile.
        </span>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="rounded-sm p-1 hover:bg-amber-500/10"
        aria-label="Dismiss"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
