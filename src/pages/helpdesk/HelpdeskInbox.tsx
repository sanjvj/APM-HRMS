import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@/lib/router-compat";
import { helpdeskApi, type HelpdeskTicketRow } from "@/api/helpdesk";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { TicketCard } from "@/components/helpdesk/TicketCard";
import { StatusChip, PriorityChip } from "@/components/helpdesk/PriorityChip";
import { SLABadge } from "@/components/helpdesk/SLABadge";
import { NewTicketDialog } from "@/components/helpdesk/NewTicketDialog";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

const KANBAN_COLS = [
  { key: "OPEN", label: "Open" },
  { key: "IN_PROGRESS", label: "In progress" },
  { key: "WAITING_MANAGER", label: "Waiting on manager" },
  { key: "WAITING_HR", label: "Waiting on HR" },
  { key: "RESOLVED", label: "Resolved" },
  { key: "CLOSED", label: "Closed" },
];

export default function HelpdeskInbox() {
  const nav = useNavigate();
  const [scope, setScope] = useState<"all" | "assigned" | "team">("all");
  const [priority, setPriority] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [search, setSearch] = useState("");
  const q = useQuery({
    queryKey: ["helpdesk", "inbox", scope],
    queryFn: () => helpdeskApi.listTickets(scope),
  });
  const tickets: HelpdeskTicketRow[] = q.data ?? [];
  const filtered = useMemo(() => tickets.filter((t) =>
    (priority === "all" || t.priority === priority) &&
    (status === "all" || t.status_code === status) &&
    (!search || t.subject.toLowerCase().includes(search.toLowerCase()) || t.ticket_code?.toLowerCase().includes(search.toLowerCase())),
  ), [tickets, priority, status, search]);

  const sweep = async () => {
    const r = await helpdeskApi.slaSweep();
    toast.success(`SLA sweep: ${r.breached} breached, ${r.escalated} escalated`);
    q.refetch();
  };

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Helpdesk inbox</h1>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={sweep}><RefreshCw className="mr-1 h-4 w-4" /> Run SLA sweep</Button>
          <NewTicketDialog />
        </div>
      </div>

      <Card>
        <CardContent className="p-3 flex flex-wrap gap-2 items-center">
          <Select value={scope} onValueChange={(v) => setScope(v as any)}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All tickets</SelectItem>
              <SelectItem value="assigned">Assigned to me</SelectItem>
              <SelectItem value="team">My team</SelectItem>
            </SelectContent>
          </Select>
          <Select value={priority} onValueChange={setPriority}>
            <SelectTrigger className="w-36"><SelectValue placeholder="Priority" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All priorities</SelectItem>
              {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-44"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {["OPEN", "ASSIGNED", "IN_PROGRESS", "WAITING_MANAGER", "WAITING_HR", "ESCALATED", "RESOLVED", "CLOSED", "REJECTED"].map((s) => (
                <SelectItem key={s} value={s}>{s.split("_").join(" ")}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search subject or code…" className="max-w-xs" />
          <span className="text-xs text-muted-foreground ml-auto">{filtered.length} tickets</span>
        </CardContent>
      </Card>

      <Tabs defaultValue="list">
        <TabsList>
          <TabsTrigger value="list">List</TabsTrigger>
          <TabsTrigger value="kanban">Kanban</TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
        </TabsList>

        <TabsContent value="list">
          <Card><CardContent className="p-0">
            <div className="divide-y">
              {filtered.map((t) => (
                <button key={t.id} onClick={() => nav(`/helpdesk/ticket/${t.id}`)}
                  className="w-full text-left p-3 flex items-center gap-3 hover:bg-muted/50">
                  <span className="font-mono text-xs text-muted-foreground w-32 shrink-0">{t.ticket_code}</span>
                  <span className="font-medium min-w-0 truncate flex-1">{t.subject}</span>
                  <span className="text-xs text-muted-foreground hidden md:block w-32 truncate">{t.employees?.full_name}</span>
                  <StatusChip status={t.status_code} />
                  <PriorityChip priority={t.priority} />
                  <SLABadge dueAt={t.sla_resolution_by} breached={t.sla_breached} />
                </button>
              ))}
              {!filtered.length && <p className="p-6 text-sm text-muted-foreground text-center">No tickets match.</p>}
            </div>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="kanban">
          <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
            {KANBAN_COLS.map((col) => {
              const items = filtered.filter((t) => t.status_code === col.key);
              return (
                <Card key={col.key}>
                  <CardHeader className="p-3"><CardTitle className="text-xs uppercase tracking-wide text-muted-foreground flex justify-between">{col.label}<span>{items.length}</span></CardTitle></CardHeader>
                  <CardContent className="p-2 space-y-2 max-h-[70vh] overflow-auto">
                    {items.map((t) => <TicketCard key={t.id} t={t} />)}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="timeline">
          <Card><CardContent className="p-4 space-y-3">
            {filtered.map((t) => (
              <div key={t.id} className="flex items-start gap-3 border-l-2 border-primary/40 pl-3">
                <div className="flex-1">
                  <button className="font-medium hover:underline text-left" onClick={() => nav(`/helpdesk/ticket/${t.id}`)}>{t.ticket_code} · {t.subject}</button>
                  <div className="text-xs text-muted-foreground">{format(new Date(t.created_at), "PPp")} · {t.employees?.full_name}</div>
                </div>
                <StatusChip status={t.status_code} />
              </div>
            ))}
          </CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
