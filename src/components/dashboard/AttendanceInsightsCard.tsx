import { useEffect, useMemo, useState } from "react";
import { Link } from "@/lib/router-compat";
import {
  Activity, MoreVertical, Calendar, Users, CalendarCheck, XCircle,
  Clock, CalendarDays, Building2, Briefcase, RefreshCw, ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

type InsightEmployee = {
  id: string;
  location_id: string | null;
  business_function_id: string | null;
  employment_status?: string | null;
  is_deleted?: boolean | null;
};
type InsightLog = { employee_id: string; log_date: string; status: string };

const todayStr = () => new Date().toISOString().slice(0, 10);
const PRESENT_STATUSES = new Set(["PRESENT", "LATE", "WFH", "HALF_DAY"]);

/* ---------------- count-up hook ---------------- */
function useCountUp(target: number, duration = 600) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const from = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setV(Math.round(from + (target - from) * eased));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return v;
}

/* ---------------- KPI card ---------------- */
type KpiTone = "red" | "green" | "rose" | "amber" | "orange";
const TONE: Record<KpiTone, { bg: string; fg: string; badge: string }> = {
  red:    { bg: "bg-[hsl(354,72%,95%)]",  fg: "text-[hsl(354,70%,42%)]",  badge: "bg-[hsl(150,55%,92%)] text-[hsl(150,55%,32%)]" },
  green:  { bg: "bg-[hsl(150,55%,92%)]",  fg: "text-[hsl(150,55%,32%)]",  badge: "bg-[hsl(150,55%,92%)] text-[hsl(150,55%,32%)]" },
  rose:   { bg: "bg-[hsl(8,80%,94%)]",    fg: "text-[hsl(8,75%,48%)]",    badge: "bg-[hsl(8,80%,94%)] text-[hsl(8,75%,48%)]" },
  amber:  { bg: "bg-[hsl(40,90%,92%)]",   fg: "text-[hsl(36,80%,42%)]",   badge: "bg-[hsl(40,90%,92%)] text-[hsl(36,80%,42%)]" },
  orange: { bg: "bg-[hsl(20,90%,94%)]",   fg: "text-[hsl(22,82%,46%)]",   badge: "bg-[hsl(20,90%,94%)] text-[hsl(22,82%,46%)]" },
};

function KpiCard({
  icon: Icon, label, value, suffix, badge, tone, loading,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  suffix?: string;
  badge?: { text: string; tone: KpiTone };
  tone: KpiTone;
  loading?: boolean;
}) {
  const animated = useCountUp(value);
  const t = TONE[tone];
  return (
    <div className={cn(
      "min-w-[180px] snap-start rounded-2xl border border-border/60 bg-card p-4 shadow-xs",
      "transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
    )}>
      <div className="flex items-start gap-3">
        <div className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full", t.bg)}>
          <Icon className={cn("h-5 w-5", t.fg)} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
          {loading ? (
            <Skeleton className="mt-1.5 h-7 w-16" />
          ) : (
            <div className="mt-0.5 text-2xl font-semibold tabular-nums leading-tight">
              {animated}{suffix ?? ""}
            </div>
          )}
          {badge && !loading && (
            <div className="mt-1.5 flex items-center gap-1.5">
              <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-semibold", TONE[badge.tone].badge)}>
                {badge.text}
              </span>
              <span className="text-[10px] text-muted-foreground">of total</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- breakdown list card ---------------- */
function BreakdownCard({
  title, icon: Icon, rows, loading, empty, viewAllHref,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  rows: { id: string; name: string; total: number; present: number }[];
  loading?: boolean;
  empty: string;
  viewAllHref: string;
}) {
  return (
    <div className="flex h-full flex-col rounded-2xl border border-border/60 bg-card p-5 shadow-xs transition-all duration-200 hover:shadow-md">
      <div className="mb-4 flex items-center justify-between">
        <div className="text-sm font-semibold">{title}</div>
        <Link to={viewAllHref} className="text-xs font-medium text-primary hover:underline">View all</Link>
      </div>
      <div className="flex-1 space-y-3.5">
        {loading ? (
          [0,1,2,3].map((i) => <Skeleton key={i} className="h-10 w-full" />)
        ) : rows.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">{empty}</div>
        ) : (
          rows.slice(0, 6).map((r) => {
            const pct = r.total === 0 ? 0 : Math.round((r.present / r.total) * 100);
            const barColor =
              pct >= 85 ? "hsl(354,70%,45%)" :
              pct >= 70 ? "hsl(36,82%,52%)" :
                          "hsl(8,75%,55%)";
            return (
              <div key={r.id} className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted/60">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="truncate text-xs font-medium">{r.name}</div>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <div className="text-[10px] text-muted-foreground">{r.total} employees</div>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full transition-[width] duration-700 ease-out"
                        style={{ width: `${pct}%`, background: barColor }}
                      />
                    </div>
                    <div className="shrink-0 text-[11px] font-semibold tabular-nums">{pct}%</div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
      <Link to={viewAllHref} className="mt-4">
        <Button variant="ghost" className="w-full rounded-xl bg-[hsl(354,72%,97%)] text-primary hover:bg-[hsl(354,72%,94%)]">
          View full report <ArrowRight className="ml-1 h-3.5 w-3.5" />
        </Button>
      </Link>
    </div>
  );
}




/* ---------------- main ---------------- */
export function AttendanceInsightsCard({
  employees, attendance, locations, departments, loading,
}: {
  employees: InsightEmployee[];
  attendance: InsightLog[];
  locations: { id: string; name: string }[];
  departments: { id: string; name: string }[];
  loading?: boolean;
}) {
  const td = todayStr();

  const activeEmps = useMemo(
    () => employees.filter((e) => !e.is_deleted && (e.employment_status ?? "ACTIVE") !== "TERMINATED"),
    [employees],
  );

  const todayLogs = useMemo(() => attendance.filter((l) => l.log_date === td), [attendance, td]);
  const presentEmpIds = useMemo(() => {
    const s = new Set<string>();
    for (const l of todayLogs) if (PRESENT_STATUSES.has(l.status)) s.add(l.employee_id);
    return s;
  }, [todayLogs]);

  const total = activeEmps.length;
  const presentCount = activeEmps.filter((e) => presentEmpIds.has(e.id)).length;
  const lateCount = useMemo(() => {
    const s = new Set<string>();
    for (const l of todayLogs) if (l.status === "LATE") s.add(l.employee_id);
    return s.size;
  }, [todayLogs]);
  const leaveCount = useMemo(() => {
    const s = new Set<string>();
    for (const l of todayLogs) if (l.status === "LEAVE") s.add(l.employee_id);
    return s.size;
  }, [todayLogs]);
  const absentCount = Math.max(0, total - presentCount - leaveCount);
  const overallPct = total === 0 ? 0 : Math.round((presentCount / total) * 100);
  const pctOf = (n: number) => (total === 0 ? 0 : Math.round((n / total) * 100));

  const outletRows = useMemo(() => (
    locations.map((loc) => {
      const t = activeEmps.filter((e) => e.location_id === loc.id).length;
      const p = activeEmps.filter((e) => e.location_id === loc.id && presentEmpIds.has(e.id)).length;
      return { id: loc.id, name: loc.name, total: t, present: p };
    }).filter((r) => r.total > 0).sort((a, b) => b.total - a.total)
  ), [locations, activeEmps, presentEmpIds]);

  const deptRows = useMemo(() => (
    departments.map((d) => {
      const t = activeEmps.filter((e) => e.business_function_id === d.id).length;
      const p = activeEmps.filter((e) => e.business_function_id === d.id && presentEmpIds.has(e.id)).length;
      return { id: d.id, name: d.name, total: t, present: p };
    }).filter((r) => r.total > 0).sort((a, b) => b.total - a.total)
  ), [departments, activeEmps, presentEmpIds]);

  const lastUpdated = new Date().toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[hsl(354,72%,95%)]">
            <Activity className="h-5 w-5 text-[hsl(354,70%,42%)]" />
          </div>
          <div>
            <h2 className="text-lg font-semibold leading-tight">Attendance Insights</h2>
            <p className="text-xs text-muted-foreground">Real-time overview of attendance across the organization</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Select defaultValue="month">
            <SelectTrigger className="h-9 w-[140px] rounded-lg border-border/60 text-xs">
              <Calendar className="mr-1.5 h-3.5 w-3.5" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="week">This Week</SelectItem>
              <SelectItem value="month">This Month</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="ghost" size="icon" className="h-9 w-9 rounded-lg">
            <MoreVertical className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* KPI strip */}
      <div className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-1 md:grid md:grid-cols-2 md:gap-4 md:overflow-visible lg:grid-cols-5">
        <KpiCard icon={Users} label="Overall Attendance" value={overallPct} suffix="%"
          badge={{ text: `${overallPct}%`, tone: "green" }} tone="red" loading={loading} />
        <KpiCard icon={CalendarCheck} label="Present" value={presentCount}
          badge={{ text: `${pctOf(presentCount)}%`, tone: "green" }} tone="green" loading={loading} />
        <KpiCard icon={XCircle} label="Absent" value={absentCount}
          badge={{ text: `${pctOf(absentCount)}%`, tone: "rose" }} tone="rose" loading={loading} />
        <KpiCard icon={Clock} label="Late Arrivals" value={lateCount}
          badge={{ text: `${pctOf(lateCount)}%`, tone: "amber" }} tone="amber" loading={loading} />
        <KpiCard icon={CalendarDays} label="On Leave" value={leaveCount}
          badge={{ text: `${pctOf(leaveCount)}%`, tone: "orange" }} tone="orange" loading={loading} />
      </div>

      {/* Three-card grid */}
      <div className="grid gap-4 md:grid-cols-2">
        <BreakdownCard
          title="Attendance by Department" icon={Briefcase}
          rows={deptRows} loading={loading} empty="No departments configured"
          viewAllHref="/attendance"
        />
        <BreakdownCard
          title="Attendance by Outlet" icon={Building2}
          rows={outletRows} loading={loading} empty="No outlets configured"
          viewAllHref="/attendance"
        />
      </div>

      {/* Footer */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[hsl(354,72%,95%)]">
            <RefreshCw className="h-4 w-4 text-[hsl(354,70%,42%)]" />
          </div>
          <div>
            <div className="text-xs font-medium">Data is updated in real-time</div>
            <div className="text-[11px] text-muted-foreground">Last updated today, {lastUpdated}</div>
          </div>
        </div>
        <Link to="/attendance">
          <Button variant="outline" className="rounded-xl border-border/60">
            View detailed attendance report <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>
    </div>
  );
}
