import { Fragment, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "@/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import {
  Plus,
  CalendarDays,
  UserRound,
  Radio,
  LogIn,
  LogOut,
  Briefcase,
  Coffee,
  BadgeCheck,
  Clock,
  MoreVertical,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AsyncBoundary } from "@/components/common/AsyncBoundary";
import { OptionsSelect } from "@/components/common/OptionsSelect";
import { useAttendance, useAttendanceConfig, useFacePunches, summarizeDayPunches } from "@/features/attendance";
import { useEmployees } from "@/features/employees";
import { useModulePermissions } from "@/features/auth";
import { HrExceptionsDashboard } from "@/components/attendance/HrExceptionsDashboard";
import { Badge } from "@/components/ui/badge";
import { locationsApi } from "@/api";
import type { Location } from "@/types/domain";

import { FineStateCard } from "@/components/attendance/FineStateCard";
import { AttendanceCalendar } from "@/components/attendance/AttendanceCalendar";
import { AttendanceGrid } from "@/components/attendance/AttendanceGrid";
import { OnboardingGateBanner } from "@/components/onboarding/OnboardingGateBanner";
import { readComputed } from "@/api/attendance";
import { paiseToRupees, formatTimeIST, formatHoursFromMinutes, istDateKey } from "@/lib/format";

type StatusTone = { dot: string; pill: string };
const STATUS_TONE: Record<string, StatusTone> = {
  PRESENT: { dot: "bg-emerald-300", pill: "bg-emerald-50/70 text-emerald-700 ring-1 ring-emerald-100" },
  LATE: { dot: "bg-amber-300", pill: "bg-amber-50/70 text-amber-700 ring-1 ring-amber-100" },
  HALF_DAY: { dot: "bg-orange-300", pill: "bg-orange-50/70 text-orange-700 ring-1 ring-orange-100" },
  ABSENT: { dot: "bg-rose-300", pill: "bg-rose-50/70 text-rose-700 ring-1 ring-rose-100" },
  LEAVE: { dot: "bg-sky-300", pill: "bg-sky-50/70 text-sky-700 ring-1 ring-sky-100" },
  HOLIDAY: { dot: "bg-slate-300", pill: "bg-slate-50 text-slate-600 ring-1 ring-slate-100" },
  WFH: { dot: "bg-violet-300", pill: "bg-violet-50/70 text-violet-700 ring-1 ring-violet-100" },
};

const AVATAR_TONES = [
  "bg-red-100 text-red-700",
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

function defaultRange() {
  const today = new Date();
  const start = new Date(today);
  start.setDate(today.getDate() - 13);
  return {
    from: start.toISOString().slice(0, 10),
    to: today.toISOString().slice(0, 10),
  };
}

const HEADER_CELLS: Array<{ key: string; icon: React.ComponentType<{ className?: string }>; labelKey: string; fallback: string; align?: "right" }> = [
  { key: "date", icon: CalendarDays, labelKey: "attendance:table.date", fallback: "Date" },
  { key: "employee", icon: UserRound, labelKey: "attendance:table.employee", fallback: "Employee" },
  { key: "live", icon: Radio, labelKey: "attendance:table.live", fallback: "Live" },
  { key: "firstIn", icon: LogIn, labelKey: "attendance:table.firstIn", fallback: "First in" },
  { key: "lastOut", icon: LogOut, labelKey: "attendance:table.lastOut", fallback: "Last out" },
  { key: "inTime", icon: Briefcase, labelKey: "attendance:table.inTime", fallback: "In-Office Time", align: "right" },
  { key: "break", icon: Coffee, labelKey: "attendance:table.breakTime", fallback: "Break", align: "right" },
  { key: "status", icon: BadgeCheck, labelKey: "attendance:table.status", fallback: "Status" },
  { key: "late", icon: Clock, labelKey: "attendance:table.lateMin", fallback: "Late (min)", align: "right" },
  { key: "fine", icon: BadgeCheck, labelKey: "attendance:table.fine", fallback: "Fine", align: "right" },
];


export default function AttendanceList() {
  const { t } = useTranslation(["attendance", "common"]);
  const navigate = useNavigate();
  const { roles } = useModulePermissions("attendance");
  const isHrOnly = roles.includes("HR") && !roles.includes("MD") && !roles.includes("MANAGER") && !roles.includes("LEADER") && !roles.includes("SUPERVISOR");
  const canSeeExceptions = roles.includes("HR") || roles.includes("MD");

  const [searchParams, setSearchParams] = useSearchParams();
  const rawView = searchParams.get("view");
  const view: "list" | "calendar" | "exceptions" =
    rawView === "calendar" ? "calendar" : rawView === "exceptions" && canSeeExceptions ? "exceptions" : "list";

  const setView = (v: "list" | "calendar" | "exceptions") => {
    const next = new URLSearchParams(searchParams);
    if (v === "list") next.delete("view");
    else next.set("view", v);
    setSearchParams(next, { replace: true });
  };


  const range = useMemo(defaultRange, []);
  const [fromDate, setFromDate] = useState(range.from);
  const [toDate, setToDate] = useState(range.to);
  const [locationId, setLocationId] = useState<string>("ALL");
  const [employeeId, setEmployeeId] = useState<string>("ALL");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const toggleExpanded = (id: string) => setExpanded((s) => ({ ...s, [id]: !s[id] }));

  const locationsQ = useQuery({
    queryKey: ["locations"],
    queryFn: () => locationsApi.listLocations(false),
  });

  const locationOptions = useMemo(
    () =>
      (locationsQ.data ?? []).map((loc) => ({
        value: loc.id,
        label: loc.name,
      })),
    [locationsQ.data],
  );

  const selectedLocation = useMemo(
    () => (locationsQ.data ?? []).find((l) => l.id === locationId),
    [locationsQ.data, locationId],
  );

  const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const employeesQ = useEmployees();

  const filteredEmployees = useMemo(() => {
    const all = employeesQ.data ?? [];
    if (locationId === "ALL") return all;
    return all.filter((e) => e.location_id === locationId);
  }, [employeesQ.data, locationId]);

  useEffect(() => {
    if (employeeId !== "ALL" && !filteredEmployees.some((e) => e.id === employeeId)) {
      setEmployeeId("ALL");
    }
  }, [locationId, filteredEmployees, employeeId]);

  const employeeOptions = useMemo(
    () =>
      filteredEmployees.map((e) => ({
        value: e.id,
        label: `${e.first_name} ${e.last_name} (${e.employee_code})`,
      })),
    [filteredEmployees],
  );

  const cfgQ = useAttendanceConfig();
  const attendanceQ = useAttendance({
    employeeId: employeeId === "ALL" ? undefined : employeeId,
    fromDate,
    toDate,
  });

  const filteredAttendanceLogs = useMemo(() => {
    const logs = attendanceQ.data ?? [];
    if (locationId === "ALL") return logs;
    const allowedEmpIds = new Set(filteredEmployees.map((e) => e.id));
    return logs.filter((l) => allowedEmpIds.has(l.employee_id));
  }, [attendanceQ.data, locationId, filteredEmployees]);

  const punchesQ = useFacePunches({
    employeeId: employeeId === "ALL" ? undefined : employeeId,
    fromDate,
    toDate,
  });

  const punchesByDay = useMemo(() => {
    const groups = new Map<string, Array<{ id: string; employee_id: string; punch_type: string; punched_at: string }>>();
    for (const p of punchesQ.data ?? []) {
      const key = `${p.employee_id}|${istDateKey(p.punched_at)}`;
      const arr = groups.get(key) ?? [];
      arr.push(p);
      groups.set(key, arr);
    }
    const out = new Map<string, ReturnType<typeof summarizeDayPunches>>();
    for (const [key, arr] of groups) {
      out.set(key, summarizeDayPunches(arr));
    }
    return out;
  }, [punchesQ.data]);

  return (
    <div className="space-y-6">
      <OnboardingGateBanner />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title flex items-center gap-2">
            {t("attendance:title")}
            {isHrOnly && (
              <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-700 text-[10px]">HR • Read-only</Badge>
            )}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("attendance:subtitle")}</p>

          {cfgQ.data && (
            <p className="mt-1 text-xs text-muted-foreground">
              {t("attendance:configHint", {
                grace: cfgQ.data.late_threshold_minutes,
                base: paiseToRupees(cfgQ.data.fine_base_paise),
                cap: paiseToRupees(cfgQ.data.fine_cap_paise),
                buffer: cfgQ.data.short_work_buffer,
              })}
            </p>
          )}
        </div>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={0}>
                <Button disabled aria-disabled="true">
                  <Plus className="mr-2 h-4 w-4" /> {t("attendance:recordAttendance")}
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>Manual attendance is temporarily disabled</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">{t("attendance:filters.from")}</label>
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">{t("attendance:filters.to")}</label>
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Branch / Location</label>
            <OptionsSelect
              value={locationId}
              onValueChange={setLocationId}
              options={locationOptions}
              isLoading={locationsQ.isLoading}
              isError={locationsQ.isError}
              leading={{ value: "ALL", label: "All Branches" }}
              placeholder="Filter by branch"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">{t("attendance:filters.employee")}</label>
            <OptionsSelect
              value={employeeId}
              onValueChange={setEmployeeId}
              options={employeeOptions}
              isLoading={employeesQ.isLoading}
              isError={employeesQ.isError}
              leading={{ value: "ALL", label: t("attendance:filters.allEmployees") }}
              placeholder={t("attendance:filters.filterByEmployee")}
            />
          </div>
        </CardContent>
      </Card>

      <FineStateCard employeeId={employeeId === "ALL" ? undefined : employeeId} />

      <Tabs value={view} onValueChange={(v) => setView(v as "list" | "calendar" | "exceptions")}>
        <TabsList>
          <TabsTrigger value="list">{t("attendance:tabs.list")}</TabsTrigger>
          <TabsTrigger value="calendar">{t("attendance:tabs.calendar")}</TabsTrigger>
          {canSeeExceptions && (
            <TabsTrigger value="exceptions" className="gap-1">
              <span className="hidden sm:inline">HR Exceptions</span>
              <span className="sm:hidden">HR Flags</span>
            </TabsTrigger>
          )}
        </TabsList>


        <TabsContent value="list" className="mt-4">
          <Card className="overflow-hidden rounded-xl border border-border/70 shadow-xs">
            <AsyncBoundary
              isLoading={attendanceQ.isLoading}
              isError={attendanceQ.isError}
              data={filteredAttendanceLogs}
              isEmpty={(d) => d.length === 0}
              emptyFallback={
                <div className="p-10 text-center text-sm text-muted-foreground">
                  {t("attendance:table.empty")}
                </div>
              }
            >
              {(rows) => (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        {HEADER_CELLS.map((h) => {
                          const Icon = h.icon;
                          return (
                            <TableHead
                              key={h.key}
                              className={`whitespace-nowrap py-3 text-xs font-medium text-muted-foreground ${h.align === "right" ? "text-right" : ""}`}
                            >
                              <span className={`inline-flex items-center gap-1.5 ${h.align === "right" ? "justify-end w-full" : ""}`}>
                                <Icon className="h-3.5 w-3.5 text-muted-foreground/70" />
                                {t(h.labelKey, h.fallback)}
                              </span>
                            </TableHead>
                          );
                        })}
                        <TableHead className="w-10" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((r) => {
                        const c = readComputed(r);
                        const emp = (employeesQ.data ?? []).find((e) => e.id === r.employee_id);
                        const key = `${r.employee_id}|${istDateKey(r.log_date)}`;
                        const sum = punchesByDay.get(key);
                        const firstIn = sum?.firstIn ?? r.check_in ?? null;
                        const lastOut = sum?.lastOut ?? r.check_out ?? null;
                        const worked = sum?.workedMinutes ?? (r as { worked_minutes?: number | null }).worked_minutes ?? null;
                        const brk = sum?.breakMinutes ?? (r as { break_minutes?: number | null }).break_minutes ?? null;
                        const live = sum?.isCurrentlyIn;
                        const d = new Date(r.log_date);
                        const day = d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit" });
                        const monYear = d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", month: "short", year: "numeric" });
                        const weekday = d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short" });
                        const status = r.status as string;
                        const tone = STATUS_TONE[status] ?? { dot: "bg-slate-400", pill: "bg-slate-50 text-slate-700 ring-1 ring-slate-100" };
                        const empSeed = emp?.id ?? r.employee_id;
                        const isOpen = !!expanded[r.id];
                        const punchCount = sum?.punches.length ?? 0;
                        return (
                          <Fragment key={r.id}>
                          <TableRow className="border-b border-border/60 hover:bg-muted/30">
                            <TableCell className="py-4">
                              <div className="flex items-center gap-2">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 shrink-0"
                                  disabled={punchCount === 0}
                                  onClick={() => toggleExpanded(r.id)}
                                  aria-label={isOpen ? "Collapse" : "Expand"}
                                >
                                  {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                </Button>
                                <div className="flex h-11 w-11 flex-col items-center justify-center rounded-lg border border-border/60 bg-muted/50 leading-none">
                                  <span className="text-lg font-semibold text-foreground/80 tabular-nums">{day}</span>
                                </div>
                                <div className="flex flex-col">
                                  <span className="text-sm font-medium text-foreground">{monYear}</span>
                                  <span className="text-xs text-muted-foreground">{weekday}</span>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="py-4">
                              {emp ? (
                                <div className="flex items-center gap-3">
                                  <div className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold ${avatarTone(empSeed)}`}>
                                    {initials(emp.first_name, emp.last_name)}
                                  </div>
                                  <div className="flex flex-col">
                                    <span className="text-sm font-medium text-foreground">
                                      {emp.first_name} {emp.last_name}
                                    </span>
                                    <span className="text-xs font-mono text-muted-foreground">{emp.employee_code}</span>
                                  </div>
                                </div>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="py-4">
                              {sum ? (
                                live ? (
                                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50/70 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-100">
                                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                                    In
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50/70 px-2.5 py-1 text-xs font-medium text-rose-700 ring-1 ring-rose-100">
                                    <span className="h-1.5 w-1.5 rounded-full bg-rose-300" />
                                    Out
                                  </span>
                                )
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="whitespace-nowrap py-4 text-sm text-foreground">
                              {firstIn ? formatTimeIST(firstIn) : "—"}
                            </TableCell>
                            <TableCell className="whitespace-nowrap py-4 text-sm">
                              {live ? (
                                <span className="italic text-muted-foreground">still in</span>
                              ) : lastOut ? (
                                <span className="text-foreground">{formatTimeIST(lastOut)}</span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="py-4 text-right tabular-nums">
                              <div className="text-base font-semibold text-foreground">{formatHoursFromMinutes(worked)}</div>
                              {sum && sum.punches.length > 0 && (
                                <div className="text-[11px] text-muted-foreground">
                                  {sum.punches.length} {sum.punches.length === 1 ? "punch" : "punches"}
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="py-4 text-right tabular-nums">
                              {brk != null && brk > 0 ? (
                                <span className="text-base text-foreground">{formatHoursFromMinutes(brk)}</span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="py-4">
                              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${tone.pill}`}>
                                <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                                {t(`common:status.${status}`, status)}
                              </span>
                            </TableCell>
                            <TableCell className="py-4 text-right tabular-nums text-sm">{c.late_minutes ?? 0}</TableCell>
                            <TableCell className="py-4 text-right tabular-nums text-sm">{paiseToRupees(c.fine_paise ?? 0)}</TableCell>
                            <TableCell className="py-4 pr-3">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full">
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem
                                    disabled={!emp}
                                    onClick={() => emp && navigate(`/employees/${emp.id}`)}
                                  >
                                    View employee
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                          {isOpen && sum && sum.punches.length > 0 && (
                            <TableRow key={`${r.id}-detail`} className="bg-muted/20 hover:bg-muted/20">
                              <TableCell colSpan={HEADER_CELLS.length + 1} className="py-3">
                                <div className="space-y-2 pl-14">
                                  <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                                    <span>Total in-time: <span className="font-medium text-foreground">{formatHoursFromMinutes(worked)}</span></span>
                                    <span>Total break: <span className="font-medium text-foreground">{formatHoursFromMinutes(brk)}</span></span>
                                    <span>{sum.punches.length} punches</span>
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    {sum.punches.map((p) => {
                                      const isIn = p.punch_type === "IN";
                                      return (
                                        <span
                                          key={p.id}
                                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${
                                            isIn
                                              ? "bg-emerald-50/70 text-emerald-700 ring-emerald-100"
                                              : "bg-rose-50/70 text-rose-700 ring-rose-100"
                                          }`}
                                        >
                                          {isIn ? <LogIn className="h-3 w-3" /> : <LogOut className="h-3 w-3" />}
                                          {isIn ? "In" : "Out"} · {formatTimeIST(p.punched_at)}
                                        </span>
                                      );
                                    })}
                                  </div>
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                          </Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </AsyncBoundary>
          </Card>
        </TabsContent>


        <TabsContent value="calendar" className="mt-4">
          <CalendarTabContent
            employeeId={employeeId}
            locationId={locationId}
            setLocationId={setLocationId}
            locations={locationsQ.data}
            selectedLocation={selectedLocation}
            calendarMonth={calendarMonth}
            setCalendarMonth={setCalendarMonth}
            employees={filteredEmployees}
            onJumpToDay={(iso) => {
              setFromDate(iso);
              setToDate(iso);
              setView("list");
            }}
          />
        </TabsContent>

        {canSeeExceptions && (
          <TabsContent value="exceptions" className="mt-4">
            <HrExceptionsDashboard />
          </TabsContent>
        )}
      </Tabs>

    </div>
  );
}

function CalendarTabContent({
  employeeId,
  locationId,
  setLocationId,
  locations,
  selectedLocation,
  calendarMonth,
  setCalendarMonth,
  employees,
  onJumpToDay,
}: {
  employeeId: string;
  locationId: string;
  setLocationId: (id: string) => void;
  locations?: Location[];
  selectedLocation?: Location;
  calendarMonth: Date;
  setCalendarMonth: (d: Date) => void;
  employees: ReturnType<typeof useEmployees>["data"] extends infer T ? (T extends readonly (infer U)[] ? U[] : never) : never;
  onJumpToDay: (iso: string) => void;
}) {
  const [mode, setMode] = useState<"grid" | "single">("grid");

  const first = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
  const last = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0);
  const fromIso = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}-01`;
  const toIso = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, "0")}-${String(last.getDate()).padStart(2, "0")}`;

  const scopedEmployeeId = employeeId === "ALL" ? undefined : employeeId;

  const monthLogsQ = useAttendance({ employeeId: scopedEmployeeId, fromDate: fromIso, toDate: toIso });
  const monthPunchesQ = useFacePunches({ employeeId: scopedEmployeeId, fromDate: fromIso, toDate: toIso });

  const punchesByDay = useMemo(() => {
    const groups = new Map<string, Array<{ id: string; employee_id: string; punch_type: string; punched_at: string }>>();
    for (const p of monthPunchesQ.data ?? []) {
      const key = `${p.employee_id}|${istDateKey(p.punched_at)}`;
      const arr = groups.get(key) ?? [];
      arr.push(p);
      groups.set(key, arr);
    }
    const out = new Map<string, ReturnType<typeof summarizeDayPunches>>();
    for (const [key, arr] of groups) out.set(key, summarizeDayPunches(arr));
    return out;
  }, [monthPunchesQ.data]);

  const rowEmployees = useMemo(() => {
    if (scopedEmployeeId) return employees.filter((e) => e.id === scopedEmployeeId);
    return employees;
  }, [employees, scopedEmployeeId]);

  return (
    <div className="space-y-3">
      <div className="inline-flex rounded-lg border border-border/60 bg-muted/40 p-0.5 text-xs">
        <button
          type="button"
          onClick={() => setMode("grid")}
          className={`rounded-md px-3 py-1.5 font-medium transition ${mode === "grid" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"}`}
        >
          Grid (all employees)
        </button>
        <button
          type="button"
          onClick={() => setMode("single")}
          className={`rounded-md px-3 py-1.5 font-medium transition ${mode === "single" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"}`}
        >
          Single employee
        </button>
      </div>

      {mode === "grid" ? (
        <AttendanceGrid
          month={calendarMonth}
          employees={rowEmployees}
          logs={monthLogsQ.data ?? []}
          punchesByDay={punchesByDay}
          onMonthChange={setCalendarMonth}
          onCellClick={(_empId, iso) => onJumpToDay(iso)}
          locationId={locationId}
          onLocationChange={setLocationId}
          locations={locations}
          subtitle={`${selectedLocation ? selectedLocation.name : "Annapoorna Mithai"} · ${rowEmployees.length} employees`}
        />
      ) : (
        <AttendanceCalendar
          employeeId={scopedEmployeeId}
          month={calendarMonth}
          onMonthChange={setCalendarMonth}
          onDaySelect={onJumpToDay}
        />
      )}
    </div>
  );
}
