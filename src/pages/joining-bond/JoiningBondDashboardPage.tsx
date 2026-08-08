import { useMemo, useState } from "react";
import { useBondList, useBondStats } from "@/features/joining-bond/hooks";
import { joiningBondApi } from "@/api/joiningBond";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { bondStatusTint } from "@/features/joining-bond/hooks";
import { useHasRole } from "@/features/auth/useRoles";
import { toast } from "@/hooks/use-toast";

const paise = (p?: number | null) =>
  p == null ? "—" : `₹${((p || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

const COLORS = ["#f59e0b", "#10b981", "#ef4444", "#6366f1", "#0ea5e9", "#a855f7"];

export default function JoiningBondDashboardPage() {
  const [status, setStatus] = useState<string>("");
  const [q, setQ] = useState("");
  const stats = useBondStats();
  const list = useBondList({ status: status || undefined, q: q || undefined });
  const canAll = useHasRole(["MD", "MANAGER", "HR"]);

  const s = stats.data ?? {};

  const statusPie = useMemo(() => [
    { name: "Active", value: s.active_count ?? 0 },
    { name: "Released", value: s.released_count ?? 0 },
    { name: "Forfeited", value: s.forfeited_count ?? 0 },
  ], [s]);

  const byBranch = (s.by_branch ?? []) as Array<{ name: string; value: number }>;
  const byDept = (s.by_department ?? []) as Array<{ name: string; value: number }>;
  const monthly = (s.monthly ?? []) as Array<{ month: string; created: number; released: number; forfeited: number }>;

  const doExport = async () => {
    try {
      const { csv, filename } = await joiningBondApi.export();
      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) { toast({ title: "Export failed", description: e.message, variant: "destructive" }); }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Joining Bond</h1>
          <p className="text-sm text-muted-foreground">Refundable contractual security deposit ledger & lifecycle.</p>
        </div>
        <Button variant="outline" onClick={doExport}>Export CSV</Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Kpi label="Active Bonds" value={s.active_count ?? 0} tint="bg-amber-50" />
        <Kpi label="Released" value={s.released_count ?? 0} tint="bg-emerald-50" />
        <Kpi label="Forfeited" value={s.forfeited_count ?? 0} tint="bg-rose-50" />
        <Kpi label="Total Liability" value={paise(s.active_value_paise)} tint="bg-indigo-50" />
        <Kpi label="Released Value" value={paise(s.released_value_paise)} tint="bg-emerald-50" />
        <Kpi label="Pending Agreements" value={s.pending_agreements ?? 0} tint="bg-orange-50" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle>Status Distribution</CardTitle></CardHeader>
          <CardContent style={{ height: 260 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie data={statusPie} dataKey="value" nameKey="name" outerRadius={90} label>
                  {statusPie.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}
                </Pie>
                <Tooltip /><Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Monthly Trend</CardTitle><CardDescription>Created vs Released vs Forfeited</CardDescription></CardHeader>
          <CardContent style={{ height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" /><YAxis /><Tooltip /><Legend />
                <Bar dataKey="created" fill="#6366f1" />
                <Bar dataKey="released" fill="#10b981" />
                <Bar dataKey="forfeited" fill="#ef4444" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>By Branch</CardTitle></CardHeader>
          <CardContent style={{ height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={byBranch}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis /><Tooltip /><Bar dataKey="value" fill="#0ea5e9" /></BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>By Department</CardTitle></CardHeader>
          <CardContent style={{ height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={byDept}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis /><Tooltip /><Bar dataKey="value" fill="#a855f7" /></BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <CardTitle>Bond Register</CardTitle>
            <CardDescription>All Joining Bonds across the organisation.</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Input placeholder="Search name / code" value={q} onChange={(e) => setQ(e.target.value)} className="w-56" />
            <Tabs value={status || "ALL"} onValueChange={(v) => setStatus(v === "ALL" ? "" : v)}>
              <TabsList>
                <TabsTrigger value="ALL">All</TabsTrigger>
                <TabsTrigger value="ACTIVE">Active</TabsTrigger>
                <TabsTrigger value="RELEASED">Released</TabsTrigger>
                <TabsTrigger value="FORFEITED">Forfeited</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead><TableHead>Agreement #</TableHead>
                  <TableHead>Amount</TableHead><TableHead>Status</TableHead>
                  <TableHead>Agreement</TableHead><TableHead>Start</TableHead><TableHead>End</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(list.data ?? []).map((b: any) => (
                  <TableRow key={b.id}>
                    <TableCell>
                      <div className="font-medium">{b.employees?.first_name} {b.employees?.last_name}</div>
                      <div className="text-xs text-muted-foreground">{b.employees?.employee_code}</div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{b.agreement_number}</TableCell>
                    <TableCell>{paise(b.bond_amount_paise)}</TableCell>
                    <TableCell><Badge variant="outline" className={bondStatusTint(b)}>{b.status}</Badge></TableCell>
                    <TableCell><Badge variant="outline">{b.agreement_status}</Badge></TableCell>
                    <TableCell className="text-xs">{b.start_date}</TableCell>
                    <TableCell className="text-xs">{b.end_date ?? "—"}</TableCell>
                  </TableRow>
                ))}
                {(!list.data || list.data.length === 0) && (
                  <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">No records.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
      {!canAll && <p className="text-xs text-muted-foreground">Some sections may be restricted based on your role.</p>}
    </div>
  );
}

function Kpi({ label, value, tint }: { label: string; value: React.ReactNode; tint?: string }) {
  return (
    <Card className={tint}>
      <CardContent className="p-4">
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
        <div className="mt-1 text-xl font-semibold">{value}</div>
      </CardContent>
    </Card>
  );
}
