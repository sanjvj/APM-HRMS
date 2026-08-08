import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { helpdeskApi, type HelpdeskTicketRow } from "@/api/helpdesk";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { NewTicketDialog } from "@/components/helpdesk/NewTicketDialog";
import { TicketCard } from "@/components/helpdesk/TicketCard";
import { BarChart3, CheckCircle2, Clock, MessageSquare, Search } from "lucide-react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from "recharts";

export default function HelpdeskPortal() {
  const [search, setSearch] = useState("");
  const q = useQuery({
    queryKey: ["helpdesk", "mine"],
    queryFn: () => helpdeskApi.listTickets("mine"),
  });
  const tickets: HelpdeskTicketRow[] = q.data ?? [];
  const filtered = useMemo(
    () => tickets.filter((t) => !search || t.subject.toLowerCase().includes(search.toLowerCase()) || t.ticket_code?.toLowerCase().includes(search.toLowerCase())),
    [tickets, search],
  );

  const open = tickets.filter((t) => !["CLOSED", "REJECTED", "CANCELLED"].includes(t.status_code));
  const resolved = tickets.filter((t) => ["RESOLVED", "CLOSED"].includes(t.status_code));
  const avgResolveMin = (() => {
    const withTimes = tickets.filter((t) => t.resolved_at);
    if (!withTimes.length) return 0;
    const total = withTimes.reduce((s, t) => s + (new Date(t.resolved_at!).getTime() - new Date(t.created_at).getTime()) / 60000, 0);
    return Math.round(total / withTimes.length);
  })();

  const catData = Object.entries(
    tickets.reduce<Record<string, number>>((acc, t) => {
      const k = t.category?.name ?? "Other";
      acc[k] = (acc[k] ?? 0) + 1;
      return acc;
    }, {}),
  ).map(([name, value]) => ({ name, value }));
  const colors = ["#c51f2f", "#f59e0b", "#0ea5e9", "#8b5cf6", "#10b981", "#ef4444", "#64748b"];

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold">Helpdesk</h1>
          <p className="text-sm text-muted-foreground">Raise and track your requests, complaints and approvals.</p>
        </div>
        <NewTicketDialog />
      </div>

      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        <Kpi icon={<MessageSquare className="h-4 w-4" />} label="My tickets" value={tickets.length} />
        <Kpi icon={<Clock className="h-4 w-4" />} label="Open" value={open.length} />
        <Kpi icon={<CheckCircle2 className="h-4 w-4" />} label="Resolved" value={resolved.length} />
        <Kpi icon={<BarChart3 className="h-4 w-4" />} label="Avg resolution" value={avgResolveMin ? `${Math.round(avgResolveMin / 60)}h` : "—"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">My tickets</CardTitle>
            <div className="relative">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" className="pl-8 h-9 w-56" />
            </div>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="active">
              <TabsList>
                <TabsTrigger value="active">Active</TabsTrigger>
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="closed">Closed</TabsTrigger>
              </TabsList>
              <TabsContent value="active" className="pt-3">
                <TicketGrid tickets={filtered.filter((t) => !["CLOSED", "REJECTED", "CANCELLED"].includes(t.status_code))} />
              </TabsContent>
              <TabsContent value="all" className="pt-3"><TicketGrid tickets={filtered} /></TabsContent>
              <TabsContent value="closed" className="pt-3">
                <TicketGrid tickets={filtered.filter((t) => ["CLOSED", "REJECTED", "CANCELLED"].includes(t.status_code))} />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">By category</CardTitle></CardHeader>
          <CardContent>
            {catData.length === 0 ? (
              <p className="text-sm text-muted-foreground">No data yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={catData} dataKey="value" nameKey="name" outerRadius={80} innerRadius={40}>
                    {catData.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
                  </Pie>
                  <Tooltip /><Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Kpi({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-xs text-muted-foreground flex items-center gap-1.5">{icon}{label}</div>
        <div className="text-2xl font-semibold mt-1">{value}</div>
      </CardContent>
    </Card>
  );
}

function TicketGrid({ tickets }: { tickets: HelpdeskTicketRow[] }) {
  if (!tickets.length) return <p className="text-sm text-muted-foreground py-8 text-center">No tickets.</p>;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {tickets.map((t) => <TicketCard key={t.id} t={t} />)}
    </div>
  );
}
