/**
 * Resolves a single (employee, day) cell for the monthly attendance grid.
 * Pure logic — presentational classes returned alongside the code/label so
 * the grid component stays a thin renderer.
 */
import type { AttendanceLog } from "@/types/domain";
import type { DayPunchSummary } from "@/features/attendance/hooks";
import type { AttendanceComputed } from "@/api/attendance";

export type GridCellKind =
  | "PRESENT"
  | "HALF_DAY"
  | "ABSENT"
  | "LEAVE_CL"
  | "LEAVE"
  | "HOLIDAY"
  | "WEEK_OFF"
  | "FUTURE"
  | "EMPTY";

export interface GridCell {
  kind: GridCellKind;
  /** Short text shown in the cell (e.g. "8.3", "A", "CL", "W.O"). */
  label: string;
  /** Longer tooltip text. */
  title: string;
  /** Tailwind classes for the cell background/text. */
  className: string;
  /** Optional worked hours (for summing totals). */
  workedHours?: number;
}

const KIND_CLASS: Record<GridCellKind, string> = {
  PRESENT: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100",
  HALF_DAY: "bg-amber-50 text-amber-700 ring-1 ring-amber-100",
  ABSENT: "bg-rose-50 text-rose-600 ring-1 ring-rose-100",
  LEAVE_CL: "bg-violet-50 text-violet-700 ring-1 ring-violet-100",
  LEAVE: "bg-violet-50 text-violet-700 ring-1 ring-violet-100",
  HOLIDAY: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-100",
  WEEK_OFF: "text-slate-400",
  FUTURE: "text-slate-300",
  EMPTY: "text-slate-300",
};

function fmtHours(min: number | null | undefined): string {
  if (!min || min <= 0) return "0h";
  return `${(min / 60).toFixed(1)}h`;
}


export interface ResolveInput {
  /** YYYY-MM-DD (IST) for the cell's date. */
  dateIso: string;
  /** Attendance log for this employee/date, if any. */
  log?: AttendanceLog | null;
  /** Punch summary for this employee/date, if any. */
  punch?: DayPunchSummary | null;
  /** 0=Sunday..6=Saturday for the cell's date. */
  weekday: number;
  /** Optional set of weekly-off weekday numbers for this employee. Default: [0] (Sunday). */
  weekOffDays?: number[];
  /** Optional set of holiday YYYY-MM-DD strings. */
  holidays?: Set<string>;
  /** Today's YYYY-MM-DD in IST. */
  todayIso: string;
}

export function resolveGridCell(input: ResolveInput): GridCell {
  const { dateIso, log, punch, weekday, weekOffDays = [0], holidays, todayIso } = input;
  const isFuture = dateIso > todayIso;
  const isHoliday = holidays?.has(dateIso) ?? false;
  const isWeekOff = weekOffDays.includes(weekday);

  const computed: Partial<AttendanceComputed> =
    (log?.raw_payload as { computed?: AttendanceComputed } | null)?.computed ?? {};
  const status = (log?.status as string | undefined) ?? computed.status;
  const workedMin = punch?.workedMinutes ?? computed.worked_minutes ?? 0;

  if (status === "PRESENT" || status === "LATE") {
    return {
      kind: "PRESENT",
      label: fmtHours(workedMin),
      title: `Present · ${fmtHours(workedMin)}h`,
      className: KIND_CLASS.PRESENT,
      workedHours: workedMin / 60,
    };
  }
  if (status === "HALF_DAY") {
    return {
      kind: "HALF_DAY",
      label: "½P",
      title: `Half day · ${fmtHours(workedMin)}h`,
      className: KIND_CLASS.HALF_DAY,
      workedHours: workedMin / 60,
    };
  }
  if (status === "LEAVE") {
    // No leave-type join here; render generic CL badge to match reference sheet.
    return { kind: "LEAVE_CL", label: "CL", title: "Casual leave", className: KIND_CLASS.LEAVE_CL };
  }
  if (status === "HOLIDAY") {
    return { kind: "HOLIDAY", label: "G.H", title: "Government holiday", className: KIND_CLASS.HOLIDAY };
  }
  if (status === "ABSENT") {
    return { kind: "ABSENT", label: "A", title: "Absent", className: KIND_CLASS.ABSENT };
  }

  // No attendance_log row for this date — derive from punches, weekly off, holidays.
  if (punch && punch.punches.length > 0) {
    return {
      kind: "PRESENT",
      label: fmtHours(workedMin),
      title: `Present · ${fmtHours(workedMin)}h (from punches)`,
      className: KIND_CLASS.PRESENT,
      workedHours: workedMin / 60,
    };
  }
  if (isHoliday) {
    return { kind: "HOLIDAY", label: "G.H", title: "Government holiday", className: KIND_CLASS.HOLIDAY };
  }
  if (isWeekOff) {
    return { kind: "WEEK_OFF", label: "W.O", title: "Weekly off", className: KIND_CLASS.WEEK_OFF };
  }
  if (isFuture) {
    return { kind: "FUTURE", label: "", title: "", className: KIND_CLASS.FUTURE };
  }
  if (dateIso === todayIso) {
    // Today, no data yet — leave blank rather than flag ABSENT.
    return { kind: "EMPTY", label: "", title: "No data yet", className: KIND_CLASS.EMPTY };
  }
  return { kind: "ABSENT", label: "A", title: "Absent (no punches)", className: KIND_CLASS.ABSENT };
}

export const GRID_LEGEND: Array<{ kind: GridCellKind; label: string; sample: string; dot: string }> = [
  { kind: "PRESENT", label: "Present", sample: "8.3h", dot: "bg-emerald-500" },
  { kind: "HALF_DAY", label: "Half day", sample: "½P", dot: "bg-amber-400" },
  { kind: "ABSENT", label: "Absent", sample: "A", dot: "bg-rose-500" },
  { kind: "LEAVE_CL", label: "Casual leave", sample: "CL", dot: "bg-violet-500" },
  { kind: "HOLIDAY", label: "Govt holiday", sample: "G.H", dot: "bg-indigo-500" },
  { kind: "WEEK_OFF", label: "Weekly off", sample: "W.O", dot: "bg-slate-300" },
];


export { KIND_CLASS };
