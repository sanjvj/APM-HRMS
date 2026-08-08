import { useQuery } from "@tanstack/react-query";
import { bonusApi } from "@/api/bonus";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Sparkles, TrendingUp, CalendarCheck, Wallet } from "lucide-react";

const paise = (p?: number | null) =>
  p == null ? "—" : `₹${((p || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function Kpi({ label, value, sub, icon }: { label: string; value: React.ReactNode; sub?: string; icon?: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-lg border border-line bg-gradient-card p-4 shadow-editorial">
      <div className="absolute right-3 top-3 text-muted-foreground">{icon}</div>
      <div className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground font-semibold">{label}</div>
      <div className="mt-1 text-2xl font-serif font-semibold">{value}</div>
      {sub && <div className="mt-1 text-[11px] text-muted-foreground">{sub}</div>}
    </div>
  );
}

export default function MyBonusPage() {
  const q = useQuery({ queryKey: ["my-bonus"], queryFn: () => bonusApi.myBonus() });
  const d = q.data ?? {};
  const cycle = d.cycle;
  const calc = d.calculation;
  const monthly = (d.monthly ?? []) as any[];
  const eligibility = d.eligibility_pct ?? 0;
  const remaining = d.remaining_days ?? 0;

  if (!cycle) return <div className="p-6 text-sm text-muted-foreground">No active bonus cycle configured.</div>;

  return (
    <div className="space-y-6 p-4 md:p-6 pb-16">
      <div>
        <div className="text-[10px] uppercase tracking-[0.2em] text-gold font-semibold">My Bonus</div>
        <h1 className="font-serif text-3xl font-semibold">{cycle.name}</h1>
        <p className="text-sm text-muted-foreground">{cycle.cycle_start} → {cycle.cycle_end} · Diwali {cycle.diwali_date}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Monthly Salary" value={paise(calc?.monthly_salary_paise)} icon={<Wallet className="h-4 w-4" />} />
        <Kpi label="Monthly Bonus Value" value={paise(calc?.monthly_bonus_value_paise)} icon={<TrendingUp className="h-4 w-4" />} sub="Salary ÷ 12" />
        <Kpi label="Approved Working Days" value={calc?.approved_working_days ?? 0} icon={<CalendarCheck className="h-4 w-4" />} sub={`of 300 max`} />
        <Kpi label="Extra Working Days" value={calc?.extra_working_days ?? 0} sub="Not counted in bonus" />
      </div>

      <Card className="rounded-lg shadow-editorial">
        <CardHeader>
          <CardTitle className="font-serif flex items-center gap-2"><Sparkles className="h-4 w-4 text-gold" /> Final Bonus</CardTitle>
          <CardDescription>Eligibility & projection</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-4xl font-serif font-semibold text-oxblood">{paise(calc?.final_bonus_paise)}</div>
              <div className="text-xs text-muted-foreground mt-1">Eligible months: {Number(calc?.eligible_months ?? 0).toFixed(1)}</div>
            </div>
            <Badge variant="outline" className="text-sm px-3 py-1">{(calc?.status ?? "—").replace(/_/g, " ")}</Badge>
          </div>
          <div>
            <div className="flex justify-between text-xs text-muted-foreground mb-1">
              <span>Eligibility progress</span><span>{eligibility}%</span>
            </div>
            <Progress value={eligibility} />
            <div className="mt-2 text-xs text-muted-foreground">
              {remaining > 0 ? `${remaining} more approved working day(s) to unlock bonus.` : "You've crossed the eligibility threshold."}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-lg shadow-editorial">
        <CardHeader>
          <CardTitle className="font-serif">Monthly Breakdown</CardTitle>
          <CardDescription>Bonus earned per month during the cycle</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Month</TableHead><TableHead>Approved Days</TableHead>
                  <TableHead>Extra Days</TableHead><TableHead>Attendance %</TableHead>
                  <TableHead>Eligible Month</TableHead><TableHead>Bonus Earned</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {monthly.map((m) => (
                  <TableRow key={`${m.year}-${m.month}`}>
                    <TableCell>{MONTHS[m.month - 1]} {m.year}</TableCell>
                    <TableCell>{m.approved_days}</TableCell>
                    <TableCell className="text-muted-foreground">{m.extra_days}</TableCell>
                    <TableCell>{m.attendance_pct}%</TableCell>
                    <TableCell>{Number(m.eligible_month).toFixed(1)}</TableCell>
                    <TableCell className="font-medium">{paise(m.bonus_earned_paise)}</TableCell>
                  </TableRow>
                ))}
                {!monthly.length && <TableRow><TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-6">No attendance recorded yet in this cycle.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
