import { useStatutoryExecutiveStats } from "@/features/statutory/hooks";
import { StatCard, EditorialCard, EditorialCardHeader, GaugeRing, Eyebrow } from "@/components/ui-apm";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

const money = (paise = 0) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    (paise ?? 0) / 100,
  );
const monthName = (m: number) => new Date(2000, m - 1, 1).toLocaleString("en", { month: "short" });

export default function ExecutiveStatutoryDashboard() {
  const q = useStatutoryExecutiveStats();
  const d = q.data ?? {};
  const trend = (d.trend ?? []).map((r: any) => ({ month: monthName(r.month), value: r.paise / 100 }));

  return (
    <div className="space-y-5">
      <div>
        <Eyebrow>Executive</Eyebrow>
        <h2 className="font-serif text-xl font-semibold mt-1">Compliance insights</h2>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="editorial-card p-5 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Compliance score</div>
            <div className="font-serif text-3xl mt-1 text-oxblood">{d.compliance_score ?? 0}</div>
            <div className="text-[10.5px] text-ink-3 mt-1">/ 100</div>
          </div>
          <GaugeRing value={d.compliance_score ?? 0} max={100} label="Score" />
        </div>
        <StatCard label="Annual liability" value={money(d.annual_liability_paise)} accent="oxblood" />
        <StatCard label="Peak monthly liability" value={money(d.monthly_liability_paise)} accent="gold" />
        <StatCard label="Employees covered" value={`${d.employees_covered ?? 0}`} delta={`${d.coverage_pct ?? 0}% coverage`} accent="pos" />
      </div>

      <EditorialCard>
        <EditorialCardHeader title="Compliance cost trend" sub="Monthly statutory outflow (this year)" />
        <div className="h-72 p-4">
          <ResponsiveContainer>
            <AreaChart data={trend}>
              <defs>
                <linearGradient id="area-oxblood" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--oxblood))" stopOpacity={0.55} />
                  <stop offset="100%" stopColor="hsl(var(--oxblood))" stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--line-2))" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
              <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
              <Tooltip formatter={(v: number) => `₹${v.toLocaleString("en-IN")}`} />
              <Area type="monotone" dataKey="value" stroke="hsl(var(--oxblood))" strokeWidth={2} fill="url(#area-oxblood)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </EditorialCard>
    </div>
  );
}
