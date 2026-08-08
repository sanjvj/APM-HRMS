import { useStatutoryHrStats } from "@/features/statutory/hooks";
import { StatCard, EditorialCard, EditorialCardHeader, ProgressBar, Eyebrow } from "@/components/ui-apm";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, Legend, PieChart, Pie, Cell } from "recharts";

const money = (paise = 0) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    (paise ?? 0) / 100,
  );

export default function HrStatutoryDashboard() {
  const q = useStatutoryHrStats();
  const d = q.data ?? {};
  const trend = (d.trend ?? []).map((r: any) => ({
    period: r.period,
    PF: (r.pf ?? 0) / 100,
    ESI: (r.esi ?? 0) / 100,
  }));
  const pie = [
    { name: "PF", value: (d.totals_paise?.pf_emp ?? 0) + (d.totals_paise?.pf_er ?? 0) },
    { name: "ESI", value: (d.totals_paise?.esi_emp ?? 0) + (d.totals_paise?.esi_er ?? 0) },
  ];
  const COLORS = ["hsl(var(--oxblood))", "hsl(var(--gold))"];

  return (
    <div className="space-y-5">
      <div>
        <Eyebrow>Organization</Eyebrow>
        <h2 className="font-serif text-xl font-semibold mt-1">HR compliance overview</h2>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Employees with PF" value={d.with_pf ?? 0} delta={`${d.without_pf ?? 0} without`} accent="oxblood" />
        <StatCard label="Employees with ESI" value={d.with_esi ?? 0} delta={`${d.without_esi ?? 0} without`} accent="gold" />
        <StatCard label="Total PF deducted" value={money((d.totals_paise?.pf_emp ?? 0) + (d.totals_paise?.pf_er ?? 0))} delta={`Employer ${money(d.totals_paise?.pf_er ?? 0)}`} accent="pos" />
        <StatCard label="Total ESI deducted" value={money((d.totals_paise?.esi_emp ?? 0) + (d.totals_paise?.esi_er ?? 0))} delta={`Employer ${money(d.totals_paise?.esi_er ?? 0)}`} accent="info" />
      </div>

      <EditorialCard>
        <EditorialCardHeader
          title="Coverage"
          sub="Compliance rate across the workforce"
          right={<span className="font-mono text-2xl font-semibold text-oxblood">{d.coverage_pct ?? 0}%</span>}
        />
        <div className="p-5">
          <ProgressBar value={d.coverage_pct ?? 0} tone="gold" />
        </div>
      </EditorialCard>

      <div className="grid gap-4 md:grid-cols-2">
        <EditorialCard>
          <EditorialCardHeader title="Monthly compliance trend" sub="Last 12 months, PF vs ESI" />
          <div className="h-72 p-4">
            <ResponsiveContainer>
              <LineChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--line-2))" />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                <Tooltip formatter={(v: number) => `₹${v.toLocaleString("en-IN")}`} />
                <Legend />
                <Line type="monotone" dataKey="PF" stroke="hsl(var(--oxblood))" strokeWidth={2} />
                <Line type="monotone" dataKey="ESI" stroke="hsl(var(--gold))" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </EditorialCard>
        <EditorialCard>
          <EditorialCardHeader title="PF vs ESI distribution" sub="All-time totals" />
          <div className="h-72 p-4">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={pie} dataKey="value" innerRadius={60} outerRadius={100} label>
                  {pie.map((_, i) => (
                    <Cell key={i} fill={COLORS[i]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: number) => money(v)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </EditorialCard>
      </div>
    </div>
  );
}
