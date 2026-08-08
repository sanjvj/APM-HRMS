import { useMemo, lazy, Suspense, type ReactNode } from "react";
import type { ApexOptions } from "apexcharts";
import {
  ArrowDownRight,
  ArrowUpRight,
  Briefcase,
  Building2,
  Download,
  MapPin,
  MoreHorizontal,
  TrendingUp,
  Users,
} from "lucide-react";
import { useBusinessFunctions, useLocations } from "@/features/employees";
import { roleChartColor, departmentChartColor } from "@/lib/employeeColors";
import type { Employee } from "@/types/domain";

/**
 * Premium bento-grid analytics for the Employees page.
 * Inspired by Stripe / Linear / Vercel / Rippling dashboards:
 *   - Off-white canvas, thin neutral borders, soft shadows.
 *   - Charts (ApexCharts) provide the only color; card surfaces stay neutral.
 *   - Every card = icon + title + subtitle · menu/export · chart · insight.
 */

// react-apexcharts touches `window` at import time, so lazy-load it to keep
// SSR/tests safe and improve first paint.
const ReactApexChart = lazy(() => import("react-apexcharts"));

const BRAND = {
  primary: "#C51F2F",
  gold: "#D4A017",
  teal: "#0f766e",
  slate: "#334155",
  ink: "#0f172a",
};

// Neutral, muted accent ramp for donut/bar palettes. Charts stay premium and
// legible against the white cards — never candy-colored.
const CHART_PALETTE = ["#111827", "#334155", "#64748b", "#94a3b8", "#C51F2F", "#D4A017", "#0f766e", "#7c3aed"];

interface Props {
  employees: Employee[];
  loading?: boolean;
}

export function EmployeeAnalyticsHeader({ employees, loading }: Props) {
  const bfQ = useBusinessFunctions();
  const locQ = useLocations();

  const stats = useMemo(() => {
    const now = new Date();
    const today = now.getTime();
    const DAY = 24 * 60 * 60 * 1000;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const startOfPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
    const cutoff90 = today - 90 * DAY;

    const active = employees.filter((e) => e.status === "ACTIVE");
    const joinedThisMonth = employees.filter(
      (e) => e.date_of_joining && new Date(e.date_of_joining).getTime() >= startOfMonth,
    ).length;
    const joinedPrevMonth = employees.filter((e) => {
      if (!e.date_of_joining) return false;
      const t = new Date(e.date_of_joining).getTime();
      return t >= startOfPrevMonth && t < startOfMonth;
    }).length;
    const exits90 = employees.filter(
      (e) => e.date_of_exit && new Date(e.date_of_exit).getTime() >= cutoff90,
    ).length;

    // Headcount trend — last 6 months, cumulative active headcount.
    const headcountTrend: { label: string; value: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0).getTime();
      const label = new Date(now.getFullYear(), now.getMonth() - i, 1).toLocaleString("default", {
        month: "short",
      });
      const count = employees.filter((e) => {
        const doj = e.date_of_joining ? new Date(e.date_of_joining).getTime() : null;
        const dox = e.date_of_exit ? new Date(e.date_of_exit).getTime() : null;
        return doj !== null && doj <= monthEnd && (dox === null || dox > monthEnd);
      }).length;
      headcountTrend.push({ label, value: count });
    }
    const headcountPrev = headcountTrend.at(-2)?.value ?? 0;
    const headcountNow = headcountTrend.at(-1)?.value ?? 0;
    const headcountDelta = headcountPrev ? ((headcountNow - headcountPrev) / headcountPrev) * 100 : 0;

    // Role distribution
    const byRole = new Map<string, number>();
    for (const e of employees) {
      const k = (e.intended_role as string | null) || "Unassigned";
      byRole.set(k, (byRole.get(k) ?? 0) + 1);
    }
    const roleDistribution = Array.from(byRole, ([role, count]) => ({ role, count })).sort(
      (a, b) => b.count - a.count,
    );

    // Joiners vs exits (last 6 months)
    const months: { label: string; joined: number; exited: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        label: d.toLocaleString("default", { month: "short" }),
        joined: 0,
        exited: 0,
      });
    }
    const monthIndex = (iso: string | null) => {
      if (!iso) return -1;
      const d = new Date(iso);
      const diff = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
      return 5 - diff;
    };
    for (const e of employees) {
      const jI = monthIndex(e.date_of_joining);
      if (jI >= 0 && jI < 6) months[jI].joined += 1;
      const xI = monthIndex(e.date_of_exit);
      if (xI >= 0 && xI < 6) months[xI].exited += 1;
    }
    const joinersDelta = joinedPrevMonth
      ? ((joinedThisMonth - joinedPrevMonth) / joinedPrevMonth) * 100
      : 0;

    // By department (sorted desc)
    const bfNames = new Map((bfQ.data ?? []).map((b) => [b.id, b.name]));
    const byDept = new Map<string, number>();
    for (const e of employees) {
      const name = (e.business_function_id && bfNames.get(e.business_function_id)) || "Unassigned";
      byDept.set(name, (byDept.get(name) ?? 0) + 1);
    }
    const byDepartment = Array.from(byDept, ([name, count]) => ({ name, count })).sort(
      (a, b) => b.count - a.count,
    );
    const topDept = byDepartment[0];
    const topDeptShare = topDept && employees.length
      ? Math.round((topDept.count / employees.length) * 100)
      : 0;

    // By branch (top 8 for cleanliness)
    const locNames = new Map((locQ.data ?? []).map((l) => [l.id, l.name]));
    const byLoc = new Map<string, number>();
    for (const e of employees) {
      const name = (e.location_id && locNames.get(e.location_id)) || "Unassigned";
      byLoc.set(name, (byLoc.get(name) ?? 0) + 1);
    }
    const byBranch = Array.from(byLoc, ([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
    const topBranch = byBranch[0];

    return {
      total: employees.length,
      active: active.length,
      joinedThisMonth,
      joinersDelta,
      exits90,
      headcountTrend,
      headcountNow,
      headcountDelta,
      roleDistribution,
      monthly: months,
      byDepartment,
      topDept,
      topDeptShare,
      byBranch,
      topBranch,
    };
  }, [employees, bfQ.data, locQ.data]);

  return (
    <div
      className="rounded-[28px] border border-[hsl(var(--bento-border))] bg-[hsl(var(--bento-bg))] p-6 md:p-8"
      style={{ containerType: "inline-size" }}
    >
      <div className="grid grid-cols-12 gap-6">
        {/* Row 1 */}
        <BentoCard
          className="col-span-12 lg:col-span-5"
          icon={<Users className="h-4 w-4" />}
          title="Employee headcount"
          subtitle="Active roster · last 6 months"
          insight={
            <TrendPill
              value={stats.headcountDelta}
              label="vs previous month"
            />
          }
          loading={loading}
        >
          <div className="flex items-end justify-between gap-6 pb-4">
            <div>
              <div className="text-[36px] font-semibold leading-none tracking-tight tabular-nums text-[hsl(var(--foreground))]">
                {stats.headcountNow}
              </div>
              <p className="mt-2 text-[13px] text-muted-foreground">
                {stats.active} currently active · {stats.total} on record
              </p>
            </div>
          </div>
          <HeadcountChart data={stats.headcountTrend} />
        </BentoCard>

        <BentoCard
          className="col-span-12 md:col-span-6 lg:col-span-3"
          icon={<Briefcase className="h-4 w-4" />}
          title="Role distribution"
          subtitle="Intended role mix"
          insight={
            stats.roleDistribution[0] ? (
              <span className="text-[hsl(var(--foreground))]">
                <span className="font-medium">{stats.roleDistribution[0].role}</span>{" "}
                <span className="text-muted-foreground">leads the roster</span>
              </span>
            ) : null
          }
          loading={loading}
        >
          <RoleDonut data={stats.roleDistribution} />
        </BentoCard>

        <BentoCard
          className="col-span-12 md:col-span-6 lg:col-span-4"
          icon={<TrendingUp className="h-4 w-4" />}
          title="Joiners vs exits"
          subtitle="Monthly movement"
          insight={
            <div className="flex items-center gap-3">
              <TrendPill value={stats.joinersDelta} label="joiners MoM" />
              <span className="text-[13px] text-muted-foreground">
                {stats.exits90} exits · 90 d
              </span>
            </div>
          }
          loading={loading}
        >
          <MovementChart data={stats.monthly} />
        </BentoCard>

        {/* Row 2 */}
        <BentoCard
          className="col-span-12 lg:col-span-8"
          icon={<Building2 className="h-4 w-4" />}
          title="Department distribution"
          subtitle="Business departments · sorted by headcount"
          insight={
            stats.topDept ? (
              <span className="flex items-center gap-2 text-[hsl(var(--foreground))]">
                <ArrowUpRight className="h-4 w-4 text-emerald-600" />
                <span className="font-medium">{stats.topDept.name}</span>
                <span className="text-muted-foreground">
                  leads with {stats.topDeptShare}% of headcount
                </span>
              </span>
            ) : null
          }
          loading={loading}
        >
          <DepartmentChart data={stats.byDepartment} />
        </BentoCard>

        <BentoCard
          className="col-span-12 lg:col-span-4"
          icon={<MapPin className="h-4 w-4" />}
          title="Branch distribution"
          subtitle="People per location"
          insight={
            stats.topBranch ? (
              <span className="text-[hsl(var(--foreground))]">
                <span className="font-medium">{stats.topBranch.name}</span>{" "}
                <span className="text-muted-foreground">
                  is the largest branch with {stats.topBranch.count} people
                </span>
              </span>
            ) : null
          }
          loading={loading}
        >
          <BranchChart data={stats.byBranch} />
        </BentoCard>
      </div>
    </div>
  );
}

// ---------------- Layout primitives ----------------

interface BentoCardProps {
  icon: ReactNode;
  title: string;
  subtitle: string;
  insight?: ReactNode;
  className?: string;
  children: ReactNode;
  loading?: boolean;
}

function BentoCard({ icon, title, subtitle, insight, className, children, loading }: BentoCardProps) {
  return (
    <article
      className={
        "group animate-fade-in rounded-3xl border border-[hsl(var(--bento-border))] bg-[hsl(var(--bento-card))] p-7 " +
        "shadow-[0_1px_2px_hsl(var(--foreground)/0.03),0_8px_24px_-12px_hsl(var(--foreground)/0.06)] " +
        "transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_1px_2px_hsl(var(--foreground)/0.04),0_18px_36px_-14px_hsl(var(--foreground)/0.12)] " +
        (className ?? "")
      }
    >
      <header className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-xl border border-[hsl(var(--bento-border))] bg-[hsl(var(--bento-icon-bg))] text-[hsl(var(--foreground))]">
            {icon}
          </span>
          <div className="space-y-0.5">
            <h3 className="text-[18px] font-semibold leading-tight tracking-tight text-[hsl(var(--foreground))]">
              {title}
            </h3>
            <p className="text-[13px] text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-1 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <button
            type="button"
            aria-label="Export"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-[hsl(var(--bento-icon-bg))] hover:text-[hsl(var(--foreground))]"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="More"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-[hsl(var(--bento-icon-bg))] hover:text-[hsl(var(--foreground))]"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="mt-6">
        {loading ? (
          <div className="h-40 animate-pulse rounded-2xl bg-[hsl(var(--bento-icon-bg))]" />
        ) : (
          children
        )}
      </div>

      {insight && (
        <footer className="mt-6 border-t border-[hsl(var(--bento-border))] pt-4 text-[14px]">
          {insight}
        </footer>
      )}
    </article>
  );
}

function TrendPill({ value, label }: { value: number; label: string }) {
  const up = value >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  const tone = up ? "text-emerald-600" : "text-[hsl(var(--brand-primary,var(--primary)))]";
  return (
    <span className="inline-flex items-center gap-2 text-[14px]">
      <span className={`inline-flex items-center gap-0.5 font-medium ${tone}`}>
        <Icon className="h-4 w-4" />
        {Math.abs(value).toFixed(1)}%
      </span>
      <span className="text-muted-foreground">{label}</span>
    </span>
  );
}

// ---------------- Charts ----------------

const chartBase: ApexOptions = {
  chart: {
    toolbar: { show: false },
    zoom: { enabled: false },
    fontFamily: "inherit",
    animations: { enabled: true, speed: 550, animateGradually: { enabled: true, delay: 30 } },
  },
  grid: { show: false, padding: { left: 0, right: 0, top: 0, bottom: 0 } },
  tooltip: {
    theme: "light",
    style: { fontSize: "12px", fontFamily: "inherit" },
    marker: { show: false },
  },
  dataLabels: { enabled: false },
  legend: { show: false },
  xaxis: {
    axisBorder: { show: false },
    axisTicks: { show: false },
    labels: { style: { colors: "#94a3b8", fontSize: "11px" } },
  },
  yaxis: { show: false },
};

function HeadcountChart({ data }: { data: { label: string; value: number }[] }) {
  const options: ApexOptions = {
    ...chartBase,
    chart: { ...chartBase.chart, type: "bar", height: 160, sparkline: { enabled: false } },
    colors: [BRAND.ink],
    plotOptions: {
      bar: { columnWidth: "42%", borderRadius: 6, borderRadiusApplication: "end" },
    },
    fill: {
      type: "gradient",
      gradient: {
        shade: "dark",
        type: "vertical",
        gradientToColors: ["#64748b"],
        opacityFrom: 0.95,
        opacityTo: 0.55,
        stops: [0, 100],
      },
    },
    xaxis: { ...chartBase.xaxis, categories: data.map((d) => d.label) },
  };
  const series = [{ name: "Headcount", data: data.map((d) => d.value) }];
  return <ChartFrame options={options} series={series} type="bar" height={160} />;
}

function RoleDonut({ data }: { data: { role: string; count: number }[] }) {
  if (!data.length) return <EmptyChart height={220} />;
  const options: ApexOptions = {
    ...chartBase,
    chart: { ...chartBase.chart, type: "donut", height: 240 },
    labels: data.map((d) => d.role),
    colors: data.map((d) => roleChartColor(d.role)),
    stroke: { width: 2, colors: ["#ffffff"] },
    plotOptions: {
      pie: {
        donut: {
          size: "72%",
          labels: {
            show: true,
            name: { show: true, fontSize: "12px", color: "#94a3b8", offsetY: -4 },
            value: {
              show: true,
              fontSize: "22px",
              fontWeight: 600,
              color: BRAND.ink,
              offsetY: 4,
              formatter: (v) => String(v),
            },
            total: {
              show: true,
              label: "Total",
              fontSize: "12px",
              color: "#94a3b8",
              formatter: (w) =>
                String(w.globals.seriesTotals.reduce((s: number, n: number) => s + n, 0)),
            },
          },
        },
      },
    },
    legend: {
      show: true,
      position: "right",
      fontSize: "12px",
      itemMargin: { horizontal: 0, vertical: 4 },
      markers: {
        size: 6,
        strokeWidth: 0,
        offsetX: -4,
        shape: "circle",
      },
      labels: { colors: "#334155" },
    },
    responsive: [
      {
        breakpoint: 640,
        options: { legend: { position: "bottom" } },
      },
    ],
  };
  return <ChartFrame options={options} series={data.map((d) => d.count)} type="donut" height={240} />;
}

function MovementChart({ data }: { data: { label: string; joined: number; exited: number }[] }) {
  const options: ApexOptions = {
    ...chartBase,
    chart: { ...chartBase.chart, type: "area", height: 200 },
    colors: [BRAND.teal, BRAND.primary],
    stroke: { curve: "smooth", width: 2 },
    fill: {
      type: "gradient",
      gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0, stops: [0, 90] },
    },
    xaxis: { ...chartBase.xaxis, categories: data.map((d) => d.label) },
    tooltip: { ...chartBase.tooltip, shared: true, x: { show: true } },
  };
  const series = [
    { name: "Joiners", data: data.map((d) => d.joined) },
    { name: "Exits", data: data.map((d) => d.exited) },
  ];
  return <ChartFrame options={options} series={series} type="area" height={200} />;
}

function DepartmentChart({ data }: { data: { name: string; count: number }[] }) {
  if (!data.length) return <EmptyChart height={280} />;
  const top = data[0]?.name;
  const options: ApexOptions = {
    ...chartBase,
    chart: { ...chartBase.chart, type: "bar", height: Math.max(220, data.length * 40) },
    plotOptions: {
      bar: {
        horizontal: true,
        borderRadius: 8,
        borderRadiusApplication: "end",
        barHeight: "58%",
        distributed: true,
      },
    },
    colors: data.map((d) => departmentChartColor(d.name)),
    xaxis: {
      ...chartBase.xaxis,
      categories: data.map((d) => d.name),
      labels: { show: false },
    },
    yaxis: {
      labels: { style: { colors: "#334155", fontSize: "13px", fontWeight: 500 } },
    },
    dataLabels: {
      enabled: true,
      textAnchor: "start",
      offsetX: 8,
      style: { fontSize: "12px", fontWeight: 600, colors: ["#0f172a"] },
      formatter: (val) => String(val),
    },
    tooltip: { ...chartBase.tooltip, y: { formatter: (v) => `${v} employees` } },
  };
  return (
    <ChartFrame
      options={options}
      series={[{ name: "Employees", data: data.map((d) => d.count) }]}
      type="bar"
      height={Math.max(220, data.length * 40)}
    />
  );
}

function BranchChart({ data }: { data: { name: string; count: number }[] }) {
  if (!data.length) return <EmptyChart height={220} />;
  const options: ApexOptions = {
    ...chartBase,
    chart: { ...chartBase.chart, type: "bar", height: 220 },
    plotOptions: {
      bar: { columnWidth: "45%", borderRadius: 6, borderRadiusApplication: "end" },
    },
    colors: [BRAND.gold],
    fill: {
      type: "gradient",
      gradient: {
        shade: "light",
        type: "vertical",
        gradientToColors: ["#f59e0b"],
        opacityFrom: 0.95,
        opacityTo: 0.6,
        stops: [0, 100],
      },
    },
    xaxis: {
      ...chartBase.xaxis,
      categories: data.map((d) => d.name),
      labels: { ...chartBase.xaxis?.labels, rotate: -25, hideOverlappingLabels: true },
    },
  };
  return (
    <div>
      <ChartFrame
        options={options}
        series={[{ name: "Employees", data: data.map((d) => d.count) }]}
        type="bar"
        height={220}
      />
      <ol className="mt-4 space-y-1.5 text-[13px]">
        {data.slice(0, 3).map((d, i) => (
          <li key={d.name} className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-[hsl(var(--foreground))]">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-md border border-[hsl(var(--bento-border))] text-[11px] font-semibold text-muted-foreground">
                {i + 1}
              </span>
              {d.name}
            </span>
            <span className="tabular-nums text-muted-foreground">{d.count}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------------- Chart plumbing ----------------

interface FrameProps {
  options: ApexOptions;
  // ApexCharts accepts either a plain number[] (donut) or ApexAxisChartSeries.
  // Keeping this loose avoids a needless generic-shuffle at every call site.
  series: ApexOptions["series"] | number[];
  type: "bar" | "area" | "line" | "donut";
  height: number;
}

function ChartFrame({ options, series, type, height }: FrameProps) {
  return (
    <Suspense fallback={<div className="animate-pulse rounded-2xl bg-[hsl(var(--bento-icon-bg))]" style={{ height }} />}>
      <ReactApexChart options={options} series={series as ApexOptions["series"]} type={type} height={height} width="100%" />
    </Suspense>
  );
}

function EmptyChart({ height }: { height: number }) {
  return (
    <div
      className="flex items-center justify-center rounded-2xl border border-dashed border-[hsl(var(--bento-border))] text-[13px] text-muted-foreground"
      style={{ height }}
    >
      No data yet
    </div>
  );
}

export default EmployeeAnalyticsHeader;
