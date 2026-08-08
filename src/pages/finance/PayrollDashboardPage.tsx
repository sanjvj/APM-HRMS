import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { bonusApi } from "@/api/bonus";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Line, LineChart, Legend } from "recharts";
import { Users, Wallet, CalendarCheck, TrendingUp, CircleAlert, CircleCheck } from "lucide-react";
import { useHasRole } from "@/features/auth/useRoles";

const paise = (p?: number | null) =>
  p == null ? "—" : `₹${((p || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

function Kpi({ label, value, sub, icon, accent }: { label: string; value: React.ReactNode; sub?: string; icon?: React.ReactNode; accent?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-lg border border-line bg-gradient-card p-4 shadow-editorial`}>
      {accent && <div className="absolute inset-y-0 left-0 w-1" style={{ background: accent }} />}
      <div className="absolute right-3 top-3 text-muted-foreground">{icon}</div>
      <div className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground font-semibold">{label}</div>
      <div className="mt-1 text-2xl font-serif font-semibold">{value}</div>
      {sub && <div className="mt-1 text-[11px] text-muted-foreground">{sub}</div>}
    </div>
  );
}

export default function PayrollDashboardPage() {
  const canRead = useHasRole(["MD", "MANAGER", "HR"]);
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const q = useQuery({
    queryKey: ["payroll-dashboard", year, month],
    queryFn: () => bonusApi.payrollDashboard(year, month),
    enabled: canRead,
  });
  if (!canRead) return <div className="p-6 text-sm text-muted-foreground">You don't have access.</div>;

  const d = q.data ?? {};
  const k = d.kpis ?? {};
  const trend = (d.trend ?? []) as Array<{ label: string; payroll: number; additional: number }>;
  const trendRupees = trend.map((t) => ({ ...t, payroll: t.payroll / 100, additional: t.additional / 100 }));

  return (
    <div className="space-y-6 p-4 md:p-6 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-gold font-semibold">Outlet · 30-Day Policy</div>
          <h1 className="font-serif text-3xl font-semibold">Payroll Dashboard</h1>
          <p className="text-sm text-muted-foreground">Monthly salary, weekly-off approvals and additional wages.</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>{MONTHS.map((n, i) => <SelectItem key={i} value={String(i + 1)}>{n}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>{[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Total Employees" value={k.total_employees ?? 0} icon={<Users className="h-4 w-4" />} />
        <Kpi label="Worked Weekly Off" value={k.weekoff_employees ?? 0} icon={<CalendarCheck className="h-4 w-4" />} accent="hsl(var(--gold))" />
        <Kpi label="Additional Wage Paid" value={paise(k.additional_wage_paid_paise)} icon={<Wallet className="h-4 w-4" />} accent="hsl(var(--oxblood))" />
        <Kpi label="Pending Approvals" value={k.pending_approvals ?? 0} icon={<CircleAlert className="h-4 w-4" />} />
        <Kpi label="Approved" value={k.approved_requests ?? 0} icon={<CircleCheck className="h-4 w-4" />} />
        <Kpi label="Rejected" value={k.rejected_requests ?? 0} />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Monthly Payroll" value={paise(k.monthly_payroll_paise)} icon={<TrendingUp className="h-4 w-4" />} accent="hsl(var(--gold))" />
        <Kpi label="Average Salary" value={paise(k.avg_salary_paise)} />
        <Kpi label="Highest Salary" value={paise(k.highest_salary_paise)} />
        <Kpi label="Lowest Salary" value={paise(k.lowest_salary_paise)} />
      </div>

      <Card className="rounded-lg shadow-editorial">
        <CardHeader>
          <CardTitle className="font-serif">Payroll Cost Trend</CardTitle>
          <CardDescription>Base payroll vs additional weekly-off wages (last 6 months)</CardDescription>
        </CardHeader>
        <CardContent style={{ height: 320 }}>
          <ResponsiveContainer>
            <LineChart data={trendRupees}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
              <Tooltip formatter={(v: any) => `₹${Number(v).toLocaleString("en-IN")}`} />
              <Legend />
              <Line type="monotone" dataKey="payroll" name="Base Payroll" stroke="#B84A46" strokeWidth={2} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="additional" name="Additional Wage" stroke="#C8A96A" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card className="rounded-lg shadow-editorial">
        <CardHeader>
          <CardTitle className="font-serif">Weekly-Off Approvals</CardTitle>
          <CardDescription>{MONTHS[month - 1]} {year}</CardDescription>
        </CardHeader>
        <CardContent style={{ height: 260 }}>
          <ResponsiveContainer>
            <BarChart data={[
              { label: "Pending", value: k.pending_approvals ?? 0 },
              { label: "Approved", value: k.approved_requests ?? 0 },
              { label: "Rejected", value: k.rejected_requests ?? 0 },
            ]}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="value" fill="#365E76" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
