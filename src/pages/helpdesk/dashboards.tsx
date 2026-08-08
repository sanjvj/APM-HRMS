import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { helpdeskApi, type HelpdeskTicketRow } from "@/api/helpdesk";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TicketCard } from "@/components/helpdesk/TicketCard";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell, Legend } from "recharts";

const COLORS = ["#c51f2f", "#f59e0b", "#0ea5e9", "#8b5cf6", "#10b981"];

function Kpi({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">{label}</div><div className="text-2xl font-semibold mt-1">{value}</div>{hint && <div className="text-[11px] text-muted-foreground mt-1">{hint}</div>}</CardContent></Card>;
}

interface Config { title: string; scope: "team" | "all"; sections?: { key: string; label: string }[] }

export function DashboardShell({ title, scope, filterFn }: Config & { filterFn?: (t: HelpdeskTicketRow) => boolean }) {
  const q = useQuery({ queryKey: ["helpdesk", "dash", scope], queryFn: () => helpdeskApi.listTickets(scope) });
  const all = q.data ?? [];
  const tickets = useMemo(() => (filterFn ? all.filter(filterFn) : all), [all, filterFn]);

  const total = tickets.length;
  const open = tickets.filter((t) => !["CLOSED", "REJECTED", "CANCELLED"].includes(t.status_code));
  const resolved = tickets.filter((t) => ["RESOLVED", "CLOSED"].includes(t.status_code));
  const breached = tickets.filter((t) => t.sla_breached).length;
  const escalated = tickets.filter((t) => t.escalation_level > 0).length;
  const slaCompliance = resolved.length ? Math.round((resolved.filter((t) => !t.sla_breached).length / resolved.length) * 100) : 0;
  const avgResolveHrs = (() => {
    const withT = tickets.filter((t) => t.resolved_at);
    if (!withT.length) return 0;
    return Math.round(withT.reduce((s, t) => s + (new Date(t.resolved_at!).getTime() - new Date(t.created_at).getTime()) / 3600000, 0) / withT.length);
  })();

  const byPriority = ["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((p) => ({ name: p, value: tickets.filter((t) => t.priority === p).length }));
  const byStatus = Object.entries(tickets.reduce<Record<string, number>>((acc, t) => { acc[t.status_code] = (acc[t.status_code] ?? 0) + 1; return acc; }, {})).map(([k, v]) => ({ name: k, value: v }));

  return (
    <div className="p-4 md:p-6 space-y-4">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3">
        <Kpi label="Total" value={total} />
        <Kpi label="Open" value={open.length} />
        <Kpi label="Resolved" value={resolved.length} />
        <Kpi label="SLA breached" value={breached} />
        <Kpi label="Escalated" value={escalated} />
        <Kpi label="Avg resolution" value={`${avgResolveHrs}h`} hint={`${slaCompliance}% SLA compliance`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader><CardTitle className="text-base">By status</CardTitle></CardHeader>
          <CardContent>
            {byStatus.length === 0 ? <p className="text-sm text-muted-foreground">No data.</p> :
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={byStatus}><XAxis dataKey="name" hide /><YAxis /><Tooltip /><Bar dataKey="value" fill="#c51f2f" /></BarChart>
              </ResponsiveContainer>}
          </CardContent></Card>
        <Card><CardHeader><CardTitle className="text-base">By priority</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart><Pie data={byPriority} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90}>
                {byPriority.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}
              </Pie><Tooltip /><Legend /></PieChart>
            </ResponsiveContainer>
          </CardContent></Card>
      </div>
      <Card><CardHeader><CardTitle className="text-base">Recent tickets</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tickets.slice(0, 9).map((t) => <TicketCard key={t.id} t={t} />)}
        </CardContent></Card>
    </div>
  );
}

export function HelpdeskManagerDashboard() { return <DashboardShell title="Team helpdesk" scope="team" />; }
export function HelpdeskHRDashboard() { return <DashboardShell title="HR helpdesk" scope="all" />; }
export function HelpdeskPayrollDashboard() {
  return <DashboardShell title="Payroll helpdesk" scope="all"
    filterFn={(t) => (t.category?.department ?? "").toUpperCase() === "PAYROLL"} />;
}
export function HelpdeskExecutiveDashboard() { return <DashboardShell title="Executive helpdesk analytics" scope="all" />; }
