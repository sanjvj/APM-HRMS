import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useAttendance } from "@/features/attendance";
import { formatDateIST, formatHoursFromMinutes } from "@/lib/format";
import type { AttendanceLog } from "@/types/domain";

/**
 * Color tokens per attendance status. Uses semantic tailwind utilities so
 * the calendar adapts to light/dark theme.
 */
const STATUS_DOT: Record<string, string> = {
  PRESENT: "bg-emerald-600",
  LATE: "bg-amber-500",
  HALF_DAY: "bg-orange-500",
  ABSENT: "bg-destructive",
  LEAVE: "bg-blue-600",
  HOLIDAY: "bg-muted-foreground/40",
  WFH: "bg-primary",
};

const STATUS_LABEL: Record<string, string> = {
  PRESENT: "Present",
  LATE: "Late",
  HALF_DAY: "Half day",
  ABSENT: "Absent",
  LEAVE: "Leave",
  HOLIDAY: "Holiday",
  WFH: "WFH",
};

interface Props {
  employeeId?: string;
  /** First-of-month date controlling which month is shown. */
  month?: Date;
  /** Notified when the user navigates months (controlled mode if `month` is supplied). */
  onMonthChange?: (next: Date) => void;
  /** Notified when the user clicks a day. Receives YYYY-MM-DD. */
  onDaySelect?: (date: string) => void;
  /** Currently highlighted day (YYYY-MM-DD). */
  selectedDate?: string;
  /** Render in a denser variant for the dashboard. */
  compact?: boolean;
}

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
function toIso(d: Date) {
  // Local YYYY-MM-DD (avoids UTC drift).
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function AttendanceCalendar({
  employeeId,
  month: monthProp,
  onMonthChange,
  onDaySelect,
  selectedDate,
  compact = false,
}: Props) {
  const [internalMonth, setInternalMonth] = useState<Date>(() => startOfMonth(monthProp ?? new Date()));
  const month = monthProp ? startOfMonth(monthProp) : internalMonth;

  const setMonth = (next: Date) => {
    const norm = startOfMonth(next);
    if (monthProp) onMonthChange?.(norm);
    else {
      setInternalMonth(norm);
      onMonthChange?.(norm);
    }
  };

  const fromDate = useMemo(() => toIso(month), [month]);
  const toDate = useMemo(() => {
    const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
    return toIso(last);
  }, [month]);

  const query = useAttendance({ employeeId, fromDate, toDate });

  useEffect(() => {
    if (query.error) console.error("[attendance-calendar] fetch failed", query.error);
  }, [query.error]);

  /** Map of YYYY-MM-DD → latest log (last write wins for org-wide views). */
  const byDate = useMemo(() => {
    const map = new Map<string, AttendanceLog[]>();
    for (const r of query.data ?? []) {
      const key = String(r.log_date).slice(0, 10);
      const arr = map.get(key) ?? [];
      arr.push(r);
      map.set(key, arr);
    }
    return map;
  }, [query.data]);

  /** Build a 6-row grid (Mon-first) covering the visible month. */
  const cells = useMemo(() => {
    const first = startOfMonth(month);
    const startDow = (first.getDay() + 6) % 7; // Mon=0
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const out: Array<{ date: Date | null; iso: string | null }> = [];
    for (let i = 0; i < startDow; i++) out.push({ date: null, iso: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(month.getFullYear(), month.getMonth(), d);
      out.push({ date: dt, iso: toIso(dt) });
    }
    while (out.length % 7 !== 0) out.push({ date: null, iso: null });
    return out;
  }, [month]);

  const monthLabel = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const weekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  return (
    <div className={cn("rounded-xl border border-border/60 bg-card/40 p-3", compact && "p-2")}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label="Previous month"
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <div className="text-sm font-medium tracking-tight">{monthLabel}</div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label="Next month"
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      <div className={cn("grid grid-cols-7 gap-1 text-center text-[10px] uppercase tracking-wider text-muted-foreground", compact && "text-[9px]")}>
        {weekDays.map((d) => (
          <div key={d} className="py-1">{d}</div>
        ))}
      </div>

      {query.isLoading ? (
        <div className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: 42 }).map((_, i) => (
            <Skeleton key={i} className={cn("h-10 w-full rounded-md", compact && "h-8")} />
          ))}
        </div>
      ) : query.isError ? (
        <div className="mt-3 flex flex-col items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-4 text-center text-sm text-destructive">
          <AlertCircle className="h-4 w-4" />
          <p>Couldn't load attendance for this month.</p>
          <Button size="sm" variant="outline" onClick={() => query.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((cell, idx) => {
              if (!cell.date || !cell.iso) {
                return <div key={`empty-${idx}`} className={cn("h-10 rounded-md", compact && "h-8")} />;
              }
              const logs = byDate.get(cell.iso) ?? [];
              const status = logs[0]?.status as string | undefined;
              const workedMin = (logs[0] as { worked_minutes?: number | null } | undefined)?.worked_minutes ?? null;
              const isSelected = selectedDate === cell.iso;
              const isToday = cell.iso === toIso(new Date());
              const dot = status ? STATUS_DOT[status] ?? "bg-muted-foreground/30" : null;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => onDaySelect?.(cell.iso!)}
                  title={
                    status
                      ? `${formatDateIST(cell.iso)} · ${STATUS_LABEL[status] ?? status}${workedMin != null ? ` · ${formatHoursFromMinutes(workedMin)}` : ""}${logs.length > 1 ? ` (+${logs.length - 1} more)` : ""}`
                      : formatDateIST(cell.iso)
                  }
                  className={cn(
                    "flex flex-col items-center justify-center gap-0.5 rounded-md border border-transparent text-xs transition-colors",
                    "hover:border-border hover:bg-muted/60",
                    compact ? "h-8" : "h-12",
                    isSelected && "border-primary bg-primary/10",
                    isToday && !isSelected && "border-border/80 bg-muted/40",
                    !onDaySelect && "cursor-default",
                  )}
                >
                  <span className={cn("font-medium leading-none", compact && "text-[11px]")}>
                    {cell.date.getDate()}
                  </span>
                  {dot ? (
                    <span className={cn("h-1.5 w-1.5 rounded-full", dot)} aria-hidden />
                  ) : (
                    <span className="h-1.5 w-1.5" aria-hidden />
                  )}
                  {!compact && workedMin != null && (
                    <span className="text-[9px] leading-none text-muted-foreground tabular-nums">
                      {formatHoursFromMinutes(workedMin)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {(query.data?.length ?? 0) === 0 && (
            <p className="mt-3 text-center text-xs text-muted-foreground">
              No attendance recorded in this month yet.
            </p>
          )}

          {!compact && (
            <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
              {Object.entries(STATUS_LABEL).map(([k, label]) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <span className={cn("h-2 w-2 rounded-full", STATUS_DOT[k])} />
                  {label}
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
