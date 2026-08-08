import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { bonusApi, type BonusCycle } from "@/api/bonus";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { Sparkles, TrendingUp, Users, Target, Trophy, Wallet } from "lucide-react";
import { useHasRole } from "@/features/auth/useRoles";
import { toast } from "@/hooks/use-toast";

const paise = (p?: number | null) =>
  p == null ? "—" : `₹${((p || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

const COLORS = ["#B84A46", "#C8A96A", "#365E76", "#6E8B7A", "#D4A574", "#8B6F3E"];

function Kpi({ label, value, icon, tint = "bg-card", sub }: { label: string; value: React.ReactNode; icon?: React.ReactNode; tint?: string; sub?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-lg border border-line ${tint} backdrop-blur-xs p-4 shadow-editorial`}>
      <div className="absolute right-3 top-3 text-muted-foreground opacity-70">{icon}</div>
      <div className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground font-semibold">{label}</div>
      <div className="mt-1 text-2xl font-serif font-semibold">{value}</div>
      {sub && <div className="mt-1 text-[11px] text-muted-foreground">{sub}</div>}
    </div>
  );
}

export default function BonusDashboardPage() {
  const canRead = useHasRole(["MD", "MANAGER", "HR"]);
  const canHr = useHasRole(["MD", "MANAGER"]);
  const qc = useQueryClient();

  const cyclesQ = useQuery({ queryKey: ["bonus-cycles"], queryFn: () => bonusApi.cycles(), enabled: canRead });
  const [cycleId, setCycleId] = useState<string | undefined>(undefined);
  const activeCycle = useMemo(() => {
    const cy = (cyclesQ.data ?? []) as BonusCycle[];
    return cy.find((c) => c.id === cycleId) ?? cy.find((c) => c.status === "ACTIVE") ?? cy[0];
  }, [cyclesQ.data, cycleId]);

  const dashQ = useQuery({
    queryKey: ["bonus-dashboard", activeCycle?.id],
    queryFn: () => bonusApi.dashboard(activeCycle?.id),
    enabled: canRead && !!activeCycle,
  });
  const listQ = useQuery({
    queryKey: ["bonus-list", activeCycle?.id],
    queryFn: () => bonusApi.listCalculations(activeCycle?.id),
    enabled: canRead && !!activeCycle,
  });

  const recalcM = useMutation({
    mutationFn: () => bonusApi.recalcAll(activeCycle?.id),
    onSuccess: (d) => {
      toast({ title: "Recalculated", description: `${d.count} employees recomputed.` });
      qc.invalidateQueries({ queryKey: ["bonus-dashboard"] });
      qc.invalidateQueries({ queryKey: ["bonus-list"] });
    },
    onError: (e: any) => toast({ title: "Recalc failed", description: e.message, variant: "destructive" }),
  });

  const [q, setQ] = useState("");
  const rows = ((listQ.data as any)?.data ?? []) as any[];
  const filtered = useMemo(() => {
    if (!q) return rows;
    const t = q.toLowerCase();
    return rows.filter((r) =>
      `${r.employees?.first_name ?? ""} ${r.employees?.last_name ?? ""} ${r.employees?.employee_code ?? ""}`.toLowerCase().includes(t)
    );
  }, [rows, q]);

  if (!canRead) {
    return <div className="p-6 text-sm text-muted-foreground">You don't have access to the bonus dashboard.</div>;
  }

  const data = dashQ.data ?? {};
  const k = data.kpis ?? {};
  const dist = (data.distribution ?? []) as Array<{ label: string; count: number }>;
  const wd = (data.working_days_histogram ?? []) as Array<{ label: string; count: number }>;
  const funnel = (data.eligibility_funnel ?? []) as Array<{ stage: string; value: number }>;
  const top10 = (data.top_10 ?? []) as any[];

  return (
    <div className="space-y-6 p-4 md:p-6 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-gold font-semibold">Diwali · Bonus Cycle</div>
          <h1 className="font-serif text-3xl font-semibold">Bonus Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {activeCycle ? `${activeCycle.name} · ${activeCycle.cycle_start} → ${activeCycle.cycle_end}` : "No cycle configured"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={activeCycle?.id ?? ""} onValueChange={(v) => setCycleId(v)}>
            <SelectTrigger className="w-56"><SelectValue placeholder="Cycle" /></SelectTrigger>
            <SelectContent>
              {(cyclesQ.data ?? []).map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name} · {c.status}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {canHr && (
            <Button onClick={() => recalcM.mutate()} disabled={recalcM.isPending || !activeCycle}>
              <Sparkles className="mr-2 h-4 w-4" /> {recalcM.isPending ? "Recalculating…" : "Recalculate All"}
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Eligible" value={k.eligible ?? 0} icon={<Trophy className="h-4 w-4" />} tint="bg-gradient-card" />
        <Kpi label="Not Eligible" value={k.not_eligible ?? 0} icon={<Users className="h-4 w-4" />} />
        <Kpi label="Near Eligibility" value={k.near_eligibility ?? 0} icon={<Target className="h-4 w-4" />} sub="140–159 days" />
        <Kpi label="Max Eligible" value={k.max_eligible ?? 0} icon={<Sparkles className="h-4 w-4" />} sub=">= 300 days" />
        <Kpi label="Total Payable" value={paise(k.total_payable_paise)} icon={<Wallet className="h-4 w-4" />} tint="bg-gradient-card" />
        <Kpi label="Average Bonus" value={paise(k.avg_bonus_paise)} icon={<TrendingUp className="h-4 w-4" />} />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Lowest Bonus" value={paise(k.lowest_bonus_paise)} />
        <Kpi label="Highest Bonus" value={paise(k.highest_bonus_paise)} />
        <Kpi label="Avg Working Days" value={k.avg_working_days ?? 0} sub={`of ${300}`} />
        <Kpi label="Avg Eligible Months" value={(k.avg_eligible_months ?? 0).toFixed(1)} />
        <Kpi label="Avg Monthly Bonus" value={paise(k.avg_monthly_bonus_paise)} />
        <Kpi label="Employees" value={k.total_calculated ?? 0} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="rounded-lg shadow-editorial">
          <CardHeader>
            <CardTitle className="font-serif">Bonus Distribution</CardTitle>
            <CardDescription>Employees per bonus bucket</CardDescription>
          </CardHeader>
          <CardContent style={{ height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={dist}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill={COLORS[0]} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="rounded-lg shadow-editorial">
          <CardHeader>
            <CardTitle className="font-serif">Working Days Histogram</CardTitle>
            <CardDescription>Approved working days across employees</CardDescription>
          </CardHeader>
          <CardContent style={{ height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={wd}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill={COLORS[1]} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="rounded-lg shadow-editorial">
          <CardHeader>
            <CardTitle className="font-serif">Eligibility Funnel</CardTitle>
            <CardDescription>From all employees → maximum eligible</CardDescription>
          </CardHeader>
          <CardContent style={{ height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={funnel} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="stage" tick={{ fontSize: 11 }} width={110} />
                <Tooltip />
                <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                  {funnel.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="rounded-lg shadow-editorial">
          <CardHeader>
            <CardTitle className="font-serif">Eligible vs Not Eligible</CardTitle>
          </CardHeader>
          <CardContent style={{ height: 280 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={[
                    { name: "Eligible", value: k.eligible ?? 0 },
                    { name: "Not Eligible", value: k.not_eligible ?? 0 },
                    { name: "Near", value: k.near_eligibility ?? 0 },
                  ]}
                  dataKey="value" nameKey="name" outerRadius={100} label
                >
                  {[0, 1, 2].map((i) => <Cell key={i} fill={COLORS[i]} />)}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-lg shadow-editorial">
        <CardHeader>
          <div className="flex items-end justify-between gap-3 flex-wrap">
            <div>
              <CardTitle className="font-serif">Top 10 Bonus Earners</CardTitle>
              <CardDescription>Ranked by final bonus this cycle</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead><TableHead>Employee</TableHead><TableHead>Days</TableHead>
                <TableHead>Months</TableHead><TableHead>Salary</TableHead><TableHead>Bonus</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {top10.map((r, i) => (
                <TableRow key={r.id}>
                  <TableCell>{i + 1}</TableCell>
                  <TableCell>{r.employee?.employee_code} · {r.employee?.first_name} {r.employee?.last_name}</TableCell>
                  <TableCell>{r.approved_working_days}</TableCell>
                  <TableCell>{Number(r.eligible_months).toFixed(1)}</TableCell>
                  <TableCell>{paise(r.monthly_salary_paise)}</TableCell>
                  <TableCell className="font-semibold text-oxblood">{paise(r.final_bonus_paise)}</TableCell>
                </TableRow>
              ))}
              {!top10.length && <TableRow><TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-6">No calculations yet — click Recalculate All.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="rounded-lg shadow-editorial">
        <CardHeader className="flex flex-row items-end justify-between gap-3">
          <div>
            <CardTitle className="font-serif">All Employees</CardTitle>
            <CardDescription>Bonus calculations for {activeCycle?.name}</CardDescription>
          </div>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name / code" className="w-64" />
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead><TableHead>Name</TableHead>
                  <TableHead>Status</TableHead><TableHead>Approved Days</TableHead>
                  <TableHead>Extra Days</TableHead><TableHead>Eligible Months</TableHead>
                  <TableHead>Monthly Bonus</TableHead><TableHead>Final Bonus</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>{r.employees?.employee_code}</TableCell>
                    <TableCell>{r.employees?.first_name} {r.employees?.last_name}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={statusTint(r.status)}>{r.status.replace(/_/g, " ")}</Badge>
                    </TableCell>
                    <TableCell>{r.approved_working_days}</TableCell>
                    <TableCell className="text-muted-foreground">{r.extra_working_days}</TableCell>
                    <TableCell>{Number(r.eligible_months).toFixed(1)}</TableCell>
                    <TableCell>{paise(r.monthly_bonus_value_paise)}</TableCell>
                    <TableCell className="font-semibold">{paise(r.final_bonus_paise)}</TableCell>
                  </TableRow>
                ))}
                {!filtered.length && <TableRow><TableCell colSpan={8} className="text-center text-sm text-muted-foreground py-6">No results.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function statusTint(s: string) {
  switch (s) {
    case "ELIGIBLE": return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "MAX_ELIGIBLE": return "bg-amber-50 text-amber-800 border-amber-200";
    case "IN_PROGRESS": return "bg-sky-50 text-sky-700 border-sky-200";
    case "COMPLETED": return "bg-slate-100 text-slate-700 border-slate-200";
    default: return "bg-rose-50 text-rose-700 border-rose-200";
  }
}
