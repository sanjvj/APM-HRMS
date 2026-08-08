import { useMemo } from "react";
import { Activity, Award, Flame, Star, Trophy } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
} from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type AttendanceLog = {
  log_date: string;
  status?: string | null;
  worked_minutes?: number | null;
  check_in?: string | null;
  raw_payload?: unknown;
};

const WEEKDAY_LABEL = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEK_TARGET_HOURS = 48;
const PEAK_WINDOWS: Array<[number, number]> = [
  [12, 15],
  [18, 21],
];

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** Monday=0..Sunday=6 (treat Mon as week start). */
function dowMonStart(d: Date) {
  return (d.getDay() + 6) % 7;
}

function startOfWeekMon(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - dowMonStart(x));
  return x;
}

export function AttendancePerformanceCard({
  logs,
  loading,
  className,
}: {
  logs: AttendanceLog[];
  loading?: boolean;
  className?: string;
}) {
  const data = useMemo(() => {
    const today = new Date();
    const weekStart = startOfWeekMon(today);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const thirtyAgo = new Date(today);
    thirtyAgo.setDate(thirtyAgo.getDate() - 29);

    const todayIso = isoDate(today);

    // 7 day buckets Mon..Sun for current week.
    const weekBuckets: { day: string; iso: string; minutes: number; status: string | null; isToday: boolean }[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      const iso = isoDate(d);
      weekBuckets.push({
        day: WEEKDAY_LABEL[i],
        iso,
        minutes: 0,
        status: null,
        isToday: iso === todayIso,
      });
    }

    let weekMinutes = 0;
    let monthMinutes = 0;

    // 30-day buckets for punctuality / SOP / peak shifts.
    let onTime = 0;
    let late = 0;
    let workedDays30 = 0;
    let cleanDays30 = 0;
    let peakShifts = 0;

    for (const l of logs) {
      const ld = new Date(l.log_date + "T00:00:00");
      const mins = l.worked_minutes ?? 0;

      // Week aggregation
      const wb = weekBuckets.find((b) => b.iso === l.log_date);
      if (wb) {
        wb.minutes += mins;
        wb.status = l.status ?? wb.status;
        weekMinutes += mins;
      }

      // Month aggregation
      if (ld >= monthStart && ld <= today) monthMinutes += mins;

      // Last 30d
      if (ld >= thirtyAgo && ld <= today) {
        const st = l.status ?? "";
        if (st === "PRESENT" || st === "WFH" || st === "HALF_DAY") {
          onTime++;
          workedDays30++;
        } else if (st === "LATE") {
          late++;
          workedDays30++;
        }
        const computed = (l.raw_payload as { computed?: { short_work?: boolean } } | null)
          ?.computed;
        const isInfraction = st === "LATE" || st === "ABSENT" || computed?.short_work === true;
        if (workedDays30 > 0 && !isInfraction && (st === "PRESENT" || st === "WFH" || st === "HALF_DAY")) {
          cleanDays30++;
        }

        // Peak shift detection: check-in hour falls into peak window.
        if (l.check_in) {
          const hour = new Date(l.check_in).getHours();
          if (PEAK_WINDOWS.some(([s, e]) => hour >= s && hour < e)) {
            peakShifts++;
          }
        }
      }
    }

    const weekHours = +(weekMinutes / 60).toFixed(1);
    const monthHours = Math.round(monthMinutes / 60);

    const totalCheckins = onTime + late;
    const punctualityPct = totalCheckins > 0 ? Math.round((onTime / totalCheckins) * 100) : null;

    const sopPct = workedDays30 > 0 ? Math.round((cleanDays30 / workedDays30) * 100) : null;

    // Perfect week: workedDays this week >= 5 and no LATE/ABSENT in week buckets.
    const weekWorked = weekBuckets.filter((b) =>
      ["PRESENT", "WFH", "HALF_DAY"].includes(b.status ?? ""),
    ).length;
    const weekHasInfraction = weekBuckets.some((b) =>
      ["LATE", "ABSENT"].includes(b.status ?? ""),
    );
    const perfectWeek = weekWorked >= 5 && !weekHasInfraction;
    const punctualityChamp = punctualityPct === 100 && onTime >= 10;
    const sopStar = sopPct === 100 && workedDays30 >= 1;

    return {
      weekBuckets: weekBuckets.map((b) => ({ ...b, hours: +(b.minutes / 60).toFixed(2) })),
      weekHours,
      monthHours,
      punctualityPct,
      sopPct,
      peakShifts,
      perfectWeek,
      punctualityChamp,
      sopStar,
    };
  }, [logs]);

  if (loading) {
    return (
      <div
        className={cn(
          "relative rounded-2xl border border-border/60 bg-card/60 p-5 backdrop-blur-xl",
          "shadow-[0_8px_24px_-12px_hsl(220_15%_25%/0.10)]",
          className,
        )}
      >
        <Skeleton className="mb-3 h-4 w-56" />
        <Skeleton className="mb-2 h-10 w-40" />
        <Skeleton className="mb-4 h-3 w-32" />
        <Skeleton className="mb-4 h-32 w-full" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      </div>
    );
  }

  const targetPct = Math.min(100, Math.round((data.weekHours / WEEK_TARGET_HOURS) * 100));
  const hitTarget = data.weekHours >= WEEK_TARGET_HOURS;

  const badges = [
    { id: "perfect", label: "Perfect Week", icon: Trophy, earned: data.perfectWeek },
    { id: "punctual", label: "Punctuality Champ", icon: Award, earned: data.punctualityChamp },
    { id: "sop", label: "SOP Star", icon: Star, earned: data.sopStar },
  ];

  return (
    <div
      className={cn(
        "relative rounded-2xl border border-border/60 bg-card/60 p-5 backdrop-blur-xl",
        "shadow-[0_8px_24px_-12px_hsl(220_15%_25%/0.10)]",
        "transition-all hover:shadow-[0_12px_32px_-12px_hsl(220_15%_25%/0.16)]",
        className,
      )}
    >
      {/* Header */}
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium">Attendance &amp; Performance Hours</div>
          <div className="text-xs text-muted-foreground">
            This week&apos;s hours and operational performance
          </div>
        </div>
        <Activity className="h-4 w-4 shrink-0 text-muted-foreground" />
      </div>

      {/* Core hours */}
      <div className="grid gap-4 md:grid-cols-[auto,1fr] md:items-end">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <div className="whitespace-nowrap text-2xl font-semibold tabular-nums sm:text-3xl md:text-4xl">
              {data.weekHours}
              <span className="ml-1 text-base font-medium text-muted-foreground sm:text-lg">
                hrs
              </span>
            </div>
            <span
              className={cn(
                "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium tabular-nums",
                hitTarget
                  ? "border-accent/40 bg-accent/10 text-foreground"
                  : "border-border/60 bg-muted/40 text-muted-foreground",
              )}
            >
              {data.weekHours} / {WEEK_TARGET_HOURS} hrs target
            </span>
          </div>
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
            this week
          </div>
          <div className="mt-1 text-xs text-muted-foreground tabular-nums">
            {data.monthHours} hrs this month
          </div>
          <div className="mt-2 h-1 w-full max-w-[180px] overflow-hidden rounded-full bg-background/60">
            <div
              className="h-full rounded-full bg-accent transition-all"
              style={{ width: `${targetPct}%` }}
            />
          </div>
        </div>

        <div className="h-32 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.weekBuckets} margin={{ left: -24, right: 4, top: 4, bottom: 0 }}>
              <XAxis
                dataKey="day"
                tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                axisLine={false}
                tickLine={false}
                width={28}
                domain={[0, "auto"]}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
                contentStyle={{
                  background: "hsl(var(--popover))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: 10,
                  fontSize: 11,
                  padding: "6px 8px",
                }}
                formatter={(v: number) => [`${v} h`, "Hours"]}
              />
              <Bar dataKey="hours" radius={[6, 6, 0, 0]}>
                {data.weekBuckets.map((d, i) => (
                  <Cell
                    key={i}
                    fill={
                      d.hours === 0
                        ? "hsl(220 12% 85%)"
                        : d.isToday
                        ? "hsl(var(--primary))"
                        : "hsl(var(--accent))"
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Divider */}
      <div className="my-4 h-px bg-border/60" />

      {/* Performance breakdown */}
      <div className="grid gap-3 sm:grid-cols-2">
        <MetricRow
          label="Punctuality"
          caption="On-time check-ins (30d)"
          value={data.punctualityPct === null ? "—" : `${data.punctualityPct}%`}
          pct={data.punctualityPct ?? 0}
          show={data.punctualityPct !== null}
        />
        <MetricRow
          label="SOP Compliance"
          caption="Clean workdays (30d)"
          value={data.sopPct === null ? "—" : `${data.sopPct}%`}
          pct={data.sopPct ?? 0}
          show={data.sopPct !== null}
        />
        <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-muted/30 px-3 py-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15">
            <Flame className="h-4 w-4 text-accent" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold tabular-nums">
              {data.peakShifts} Peak Shifts
            </div>
            <div className="truncate text-[11px] text-muted-foreground">
              High-volume coverage (30d)
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-border/60 bg-muted/30 px-3 py-2">
          <div className="mb-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
            Milestones
          </div>
          <div className="flex flex-wrap gap-1.5">
            {badges.map((b) => (
              <span
                key={b.id}
                className={cn(
                  "inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                  b.earned
                    ? "border-accent/40 bg-accent/10 text-foreground"
                    : "border-border/60 bg-background/40 text-muted-foreground opacity-60",
                )}
                title={b.earned ? "Earned" : "Not earned yet"}
              >
                <b.icon className="h-3 w-3 shrink-0" />
                <span className="truncate">{b.label}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricRow({
  label, caption, value, pct, show,
}: {
  label: string; caption: string; value: string; pct: number; show: boolean;
}) {
  return (
    <div className="rounded-xl border border-border/60 bg-muted/30 px-3 py-2">
      <div className="flex items-baseline justify-between gap-2">
        <div className="truncate text-xs font-medium">{label}</div>
        <div className="text-sm font-semibold tabular-nums">{value}</div>
      </div>
      {show && (
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-background/60">
          <div
            className="h-full rounded-full bg-accent transition-all"
            style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
          />
        </div>
      )}
      <div className="mt-1 truncate text-[11px] text-muted-foreground">{caption}</div>
    </div>
  );
}
