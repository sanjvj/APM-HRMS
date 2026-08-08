import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { istDateKey } from "@/lib/format";
import { resolveGridCell, GRID_LEGEND, type GridCell } from "@/lib/attendanceGridCell";
import type { AttendanceLog, Employee, Location } from "@/types/domain";
import type { DayPunchSummary } from "@/features/attendance/hooks";

interface Props {
  month: Date;
  employees: Employee[];
  logs: AttendanceLog[];
  punchesByDay: Map<string, DayPunchSummary>;
  holidays?: Set<string>;
  onMonthChange: (next: Date) => void;
  onCellClick?: (employeeId: string, dateIso: string) => void;
  title?: string;
  subtitle?: string;
  locationId?: string;
  onLocationChange?: (locationId: string) => void;
  locations?: Location[];
}

const WEEKDAY_LETTER = ["S", "M", "T", "W", "T", "F", "S"];

const AVATAR_TONES = [
  "bg-rose-100 text-rose-700",
  "bg-amber-100 text-amber-700",
  "bg-emerald-100 text-emerald-700",
  "bg-sky-100 text-sky-700",
  "bg-violet-100 text-violet-700",
  "bg-pink-100 text-pink-700",
  "bg-teal-100 text-teal-700",
  "bg-indigo-100 text-indigo-700",
];
function avatarTone(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AVATAR_TONES[h % AVATAR_TONES.length];
}
function initials(first?: string, last?: string) {
  return `${(first ?? "").charAt(0)}${(last ?? "").charAt(0)}`.toUpperCase() || "—";
}

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
function daysInMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}
function toIso(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function AttendanceGrid({
  month,
  employees,
  logs,
  punchesByDay,
  holidays,
  onMonthChange,
  onCellClick,
  title = "Attendance",
  subtitle,
  locationId,
  onLocationChange,
  locations,
}: Props) {
  const [search, setSearch] = useState("");
  const first = startOfMonth(month);
  const nDays = daysInMonth(first);
  const todayIso = istDateKey(new Date());

  const logsByKey = useMemo(() => {
    const m = new Map<string, AttendanceLog>();
    for (const l of logs) m.set(`${l.employee_id}|${istDateKey(l.log_date)}`, l);
    return m;
  }, [logs]);

  const days = useMemo(() => {
    const out: Array<{ n: number; iso: string; weekday: number; isWeekend: boolean; isToday: boolean }> = [];
    for (let i = 1; i <= nDays; i++) {
      const d = new Date(first.getFullYear(), first.getMonth(), i);
      const iso = toIso(d);
      const wd = d.getDay();
      out.push({ n: i, iso, weekday: wd, isWeekend: wd === 0 || wd === 6, isToday: iso === todayIso });
    }
    return out;
  }, [first, nDays, todayIso]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = [...employees].sort((a, b) =>
      (a.employee_code ?? "").localeCompare(b.employee_code ?? "", undefined, { numeric: true }),
    );
    if (!q) return base;
    return base.filter((e) => {
      const name = `${e.first_name ?? ""} ${e.last_name ?? ""}`.toLowerCase();
      return name.includes(q) || (e.employee_code ?? "").toLowerCase().includes(q);
    });
  }, [employees, search]);

  const rows = useMemo(() => {
    return filteredEmployees.map((emp) => {
      const cells: GridCell[] = days.map((d) => {
        const key = `${emp.id}|${d.iso}`;
        return resolveGridCell({
          dateIso: d.iso,
          log: logsByKey.get(key) ?? null,
          punch: punchesByDay.get(key) ?? null,
          weekday: d.weekday,
          holidays,
          todayIso,
        });
      });
      const totalHours = cells.reduce((acc, c) => acc + (c.workedHours ?? 0), 0);
      return { emp, cells, totalHours };
    });
  }, [filteredEmployees, days, logsByKey, punchesByDay, holidays, todayIso]);

  const monthLabel = first.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "long",
    year: "numeric",
  });
  const prev = () => onMonthChange(new Date(first.getFullYear(), first.getMonth() - 1, 1));
  const next = () => onMonthChange(new Date(first.getFullYear(), first.getMonth() + 1, 1));

  const handleExport = () => {
    const header = ["Employee", "Code", ...days.map((d) => `${WEEKDAY_LETTER[d.weekday]} ${d.n}`), "Total"];
    const lines = [header.join(",")];
    for (const r of rows) {
      const cols = [
        `${r.emp.first_name ?? ""} ${r.emp.last_name ?? ""}`.trim(),
        r.emp.employee_code ?? "",
        ...r.cells.map((c) => c.label || ""),
        r.totalHours > 0 ? `${r.totalHours.toFixed(1)}h` : "",
      ];
      lines.push(cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>

        <div className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-1.5 py-1 shadow-xs">
          <Button
            variant="ghost"
            size="icon"
            onClick={prev}
            aria-label="Previous month"
            className="h-7 w-7 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-[120px] text-center text-sm font-semibold text-slate-900">{monthLabel}</div>
          <Button
            variant="ghost"
            size="icon"
            onClick={next}
            aria-label="Next month"
            className="h-7 w-7 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {locations && onLocationChange && (
            <Select value={locationId ?? "ALL"} onValueChange={onLocationChange}>
              <SelectTrigger className="h-9 w-[170px] rounded-lg border-slate-200 bg-white text-sm shadow-xs focus-visible:ring-slate-300">
                <SelectValue placeholder="All Branches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Branches</SelectItem>
                {locations.map((loc) => (
                  <SelectItem key={loc.id} value={loc.id}>
                    {loc.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee or code"
              className="h-9 w-[240px] rounded-lg border-slate-200 bg-white pl-8 text-sm shadow-xs placeholder:text-slate-400 focus-visible:ring-slate-300"
            />
          </div>
          <Button
            variant="outline"
            className="h-9 gap-1.5 rounded-lg border-slate-200 bg-white text-sm text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters
          </Button>
          <Button
            onClick={handleExport}
            className="h-9 gap-1.5 rounded-lg bg-slate-900 text-sm text-white shadow-xs hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </Button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-1.5">
        {GRID_LEGEND.map((l) => (
          <span
            key={l.kind}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-xs"
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", l.dot)} />
            {l.label}
          </span>
        ))}
      </div>

      {/* Grid card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-xs">
        <div className="max-h-[72vh] overflow-auto">
          <table className="w-max min-w-full border-collapse text-xs">
            <thead className="sticky top-0 z-20">
              <tr>
                <th className="sticky left-0 top-0 z-30 min-w-[220px] max-w-[240px] border-b border-r border-slate-100 bg-white px-4 py-3 text-left text-[11px] font-medium text-slate-500">
                  Employee
                </th>
                {days.map((d) => (
                  <th
                    key={d.iso}
                    className={cn(
                      "min-w-[52px] border-b border-slate-100 bg-white px-1 py-2 text-center tabular-nums",
                      d.isToday && "bg-indigo-50/60",
                    )}
                  >
                    <div
                      className={cn(
                        "text-[10px] font-medium leading-none",
                        d.isToday ? "text-indigo-500" : "text-slate-400",
                      )}
                    >
                      {WEEKDAY_LETTER[d.weekday]}
                    </div>
                    <div
                      className={cn(
                        "mt-1 text-[13px] font-semibold leading-none",
                        d.isToday ? "text-indigo-600" : "text-slate-900",
                      )}
                    >
                      {d.n}
                    </div>
                  </th>
                ))}
                <th className="min-w-[70px] border-b border-l border-slate-100 bg-white px-3 py-3 text-center text-[11px] font-medium text-slate-500">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={days.length + 2} className="p-8 text-center text-sm text-muted-foreground">
                    No employees match.
                  </td>
                </tr>
              )}
              {rows.map(({ emp, cells, totalHours }) => (
                <tr key={emp.id} className="group transition-colors hover:bg-slate-50/60">
                  <td className="sticky left-0 z-10 border-b border-r border-slate-100 bg-white px-4 py-2.5 transition-colors group-hover:bg-slate-50/60">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                          avatarTone(emp.id),
                        )}
                      >
                        {initials(emp.first_name, emp.last_name)}
                      </span>
                      <div className="flex min-w-0 flex-col leading-tight">
                        <span className="truncate text-[13px] font-medium text-slate-900">
                          {emp.first_name} {emp.last_name}
                        </span>
                        <span className="text-[10.5px] font-mono text-slate-400">{emp.employee_code}</span>
                      </div>
                    </div>
                  </td>
                  {cells.map((c, i) => {
                    const d = days[i];
                    const isPill = c.kind !== "WEEK_OFF" && c.kind !== "FUTURE" && c.kind !== "EMPTY";
                    return (
                      <td
                        key={d.iso}
                        className={cn(
                          "border-b border-slate-100 px-1 py-1.5 text-center align-middle",
                          d.isToday && "bg-indigo-50/60",
                        )}
                      >
                        <button
                          type="button"
                          title={`${d.iso} · ${c.title}`}
                          onClick={() => onCellClick?.(emp.id, d.iso)}
                          className={cn(
                            "inline-flex min-w-[38px] items-center justify-center text-[11px] tabular-nums transition",
                            isPill
                              ? "rounded-full px-2.5 py-1 font-medium hover:brightness-95"
                              : "px-1 py-1",
                            c.className,
                          )}
                        >
                          {c.label || (isPill ? "" : c.kind === "WEEK_OFF" ? "W.O" : "")}
                        </button>
                      </td>
                    );
                  })}
                  <td className="border-b border-l border-slate-100 bg-slate-50/40 px-3 py-2.5 text-right text-[12px] font-bold tabular-nums text-slate-900">
                    {totalHours > 0 ? `${totalHours.toFixed(1)}h` : <span className="text-slate-300">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
