import { useMemo, useState } from "react";
import { Banknote, Wallet, IndianRupee, TrendingUp, Download, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSalaryPaymentDashboard, useSalaryPaymentHistory, useSalaryChangeRequests } from "@/features/salary-payment/hooks";
import { salaryPaymentsApi } from "@/api/salaryPayments";
import { useAuth, useRoles } from "@/features/auth";
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, LineChart, Line, Legend } from "recharts";

const rupees = (paise?: number | null) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(((paise ?? 0) as number) / 100);

const MODE_COLORS: Record<string, string> = { BANK: "hsl(var(--primary))", CASH: "hsl(var(--accent))", BOTH: "#6b7280" };

export default function SalaryPaymentDashboardPage() {
  const { user } = useAuth();
  const rolesQ = useRoles();
  const roles: string[] = (rolesQ.data ?? []) as any;
  const isAdmin = roles.some((r) => ["MD", "MANAGER", "HR"].includes(r));
  const [tab, setTab] = useState(isAdmin ? "hr" : "me");

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Salary Payments</h1>
          <p className="text-sm text-muted-foreground">Bank, Cash, and mixed disbursement — configuration, validation and audit.</p>
        </div>
        <Badge variant="outline" className="gap-1"><ShieldCheck className="h-3.5 w-3.5" /> Audit-ready</Badge>
      </header>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="me">My salary</TabsTrigger>
          {isAdmin && <TabsTrigger value="hr">HR</TabsTrigger>}
          {isAdmin && <TabsTrigger value="payroll">Payroll</TabsTrigger>}
          {isAdmin && <TabsTrigger value="finance">Finance</TabsTrigger>}
          {isAdmin && <TabsTrigger value="exec">Executive</TabsTrigger>}
          {isAdmin && <TabsTrigger value="approvals">Approvals</TabsTrigger>}
          {isAdmin && <TabsTrigger value="reports">Reports</TabsTrigger>}
        </TabsList>

        <TabsContent value="me" className="mt-4"><EmployeeView userId={user?.id} /></TabsContent>
        {isAdmin && <TabsContent value="hr" className="mt-4"><OrgView scope="hr" /></TabsContent>}
        {isAdmin && <TabsContent value="payroll" className="mt-4"><OrgView scope="payroll" /></TabsContent>}
        {isAdmin && <TabsContent value="finance" className="mt-4"><OrgView scope="finance" /></TabsContent>}
        {isAdmin && <TabsContent value="exec" className="mt-4"><OrgView scope="executive" /></TabsContent>}
        {isAdmin && <TabsContent value="approvals" className="mt-4"><ApprovalsView /></TabsContent>}
        {isAdmin && <TabsContent value="reports" className="mt-4"><ReportsView /></TabsContent>}
      </Tabs>
    </div>
  );
}

function KpiCard({ icon: Icon, label, value, sub }: { icon: any; label: string; value: string; sub?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
          <Icon className="h-4 w-4 text-primary" />
        </div>
        <div className="mt-2 text-2xl font-semibold">{value}</div>
        {sub && <div className="text-xs text-muted-foreground mt-1">{sub}</div>}
      </CardContent>
    </Card>
  );
}

function EmployeeView({ userId }: { userId?: string | null }) {
  const historyQ = useSalaryPaymentHistory();
  const items = historyQ.data?.items ?? [];
  const totalBank = items.reduce((a, r) => a + Number(r.bank_paise), 0);
  const totalCash = items.reduce((a, r) => a + Number(r.cash_paise), 0);
  const last = items[0];

  const trend = items.slice(0, 12).reverse().map((r) => ({
    period: `${r.period_year}-${String(r.period_month).padStart(2, "0")}`,
    Bank: Number(r.bank_paise) / 100,
    Cash: Number(r.cash_paise) / 100,
  }));
  const donut = [
    { name: "Bank", value: totalBank },
    { name: "Cash", value: totalCash },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard icon={IndianRupee} label="Last net salary" value={rupees(last?.net_paise)} sub={last ? `${last.period_year}-${String(last.period_month).padStart(2, "0")}` : ""} />
        <KpiCard icon={Banknote} label="Total bank credited" value={rupees(totalBank)} />
        <KpiCard icon={Wallet} label="Total cash received" value={rupees(totalCash)} />
        <KpiCard icon={TrendingUp} label="Payment mode" value={last?.mode ?? "—"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Bank vs Cash split</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={donut} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90}>
                  {donut.map((d, i) => <Cell key={i} fill={i === 0 ? MODE_COLORS.BANK : MODE_COLORS.CASH} />)}
                </Pie>
                <Tooltip formatter={(v: number) => rupees(v)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Monthly split trend</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer>
              <BarChart data={trend}>
                <XAxis dataKey="period" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip formatter={(v: number) => rupees(v * 100)} />
                <Legend />
                <Bar dataKey="Bank" stackId="a" fill={MODE_COLORS.BANK} />
                <Bar dataKey="Cash" stackId="a" fill={MODE_COLORS.CASH} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Payment history</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Period</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead className="text-right">Net</TableHead>
                <TableHead className="text-right">Bank</TableHead>
                <TableHead className="text-right">Cash</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Paid on</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-6">No payments yet</TableCell></TableRow>}
              {items.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.period_year}-{String(r.period_month).padStart(2, "0")}</TableCell>
                  <TableCell><Badge variant="outline">{r.mode}</Badge></TableCell>
                  <TableCell className="text-right">{rupees(r.net_paise)}</TableCell>
                  <TableCell className="text-right">{rupees(r.bank_paise)}</TableCell>
                  <TableCell className="text-right">{rupees(r.cash_paise)}</TableCell>
                  <TableCell>
                    <Badge variant={r.status === "PAID" ? "secondary" : r.status === "FAILED" ? "destructive" : "outline"}>{r.status}</Badge>
                  </TableCell>
                  <TableCell className="text-xs">{r.paid_at ? new Date(r.paid_at).toLocaleDateString() : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function OrgView({ scope }: { scope: "hr" | "payroll" | "finance" | "executive" }) {
  const d = useSalaryPaymentDashboard(scope);
  const modeCounts = d.data?.modeCounts ?? {};
  const totals = d.data?.totals ?? { bank_paise: 0, cash_paise: 0, count: 0 };
  const byDept: Record<string, Record<string, number>> = d.data?.byDept ?? {};
  const trend = d.data?.trend ?? [];

  const modePie = ["BANK", "CASH", "BOTH"].map((k) => ({ name: k, value: modeCounts[k] ?? 0 }));
  const deptRows = Object.entries(byDept).map(([dept, counts]) => ({ dept, ...counts }));

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard icon={Banknote} label="Bank employees" value={String(modeCounts.BANK ?? 0)} />
        <KpiCard icon={Wallet} label="Cash employees" value={String(modeCounts.CASH ?? 0)} />
        <KpiCard icon={IndianRupee} label="Mixed employees" value={String(modeCounts.BOTH ?? 0)} />
        <KpiCard icon={TrendingUp} label={scope === "finance" ? "Cash requirement" : "Bank disbursed"} value={rupees(scope === "finance" ? totals.cash_paise : totals.bank_paise)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Mode distribution</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={modePie} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90}>
                  {modePie.map((m, i) => <Cell key={i} fill={MODE_COLORS[m.name]} />)}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Bank vs Cash trend</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer>
              <LineChart data={trend.map((t: any) => ({ period: t.period, Bank: Number(t.bank) / 100, Cash: Number(t.cash) / 100 }))}>
                <XAxis dataKey="period" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip formatter={(v: number) => rupees(v * 100)} />
                <Legend />
                <Line type="monotone" dataKey="Bank" stroke={MODE_COLORS.BANK} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="Cash" stroke={MODE_COLORS.CASH} strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Department breakdown</CardTitle>
          <CardDescription>Count of employees per payment mode</CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          <ResponsiveContainer>
            <BarChart data={deptRows}>
              <XAxis dataKey="dept" fontSize={11} interval={0} angle={-15} height={50} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Legend />
              <Bar dataKey="BANK" stackId="a" fill={MODE_COLORS.BANK} />
              <Bar dataKey="CASH" stackId="a" fill={MODE_COLORS.CASH} />
              <Bar dataKey="BOTH" stackId="a" fill={MODE_COLORS.BOTH} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}

function ApprovalsView() {
  const q = useSalaryChangeRequests();
  const items = q.data?.items ?? [];
  return (
    <Card>
      <CardHeader><CardTitle>Pending payment mode changes</CardTitle></CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow><TableHead>Employee</TableHead><TableHead>Proposed</TableHead><TableHead>Status</TableHead><TableHead>Requested</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-6">No pending requests</TableCell></TableRow>}
            {items.map((r: any) => (
              <TableRow key={r.id}>
                <TableCell>{r.employees?.full_name ?? r.employee_id}</TableCell>
                <TableCell className="text-xs font-mono">{JSON.stringify(r.proposed)}</TableCell>
                <TableCell><Badge variant="outline">{r.status}</Badge></TableCell>
                <TableCell className="text-xs">{new Date(r.created_at).toLocaleString()}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function ReportsView() {
  const [busy, setBusy] = useState(false);
  async function download(type: "mode" | "audit" | "history") {
    setBusy(true);
    try {
      const { items } = await salaryPaymentsApi.report(type);
      const rows = items ?? [];
      if (rows.length === 0) return;
      const cols = Array.from(rows.reduce((s: Set<string>, r: any) => { Object.keys(r).forEach((k) => s.add(k)); return s; }, new Set<string>())) as string[];
      const csv = [cols.join(","), ...rows.map((r: any) => cols.map((c) => JSON.stringify(r[c] ?? "")).join(","))].join("\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url; a.download = `salary-payment-${type}.csv`; a.click();
      URL.revokeObjectURL(url);
    } finally { setBusy(false); }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Reports</CardTitle>
        <CardDescription>Download CSV extracts for finance and audit teams.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => download("history")} disabled={busy} className="gap-2"><Download className="h-4 w-4" /> Payment history</Button>
        <Button variant="outline" onClick={() => download("mode")} disabled={busy} className="gap-2"><Download className="h-4 w-4" /> Salary mode report</Button>
        <Button variant="outline" onClick={() => download("audit")} disabled={busy} className="gap-2"><Download className="h-4 w-4" /> Audit trail</Button>
      </CardContent>
    </Card>
  );
}
