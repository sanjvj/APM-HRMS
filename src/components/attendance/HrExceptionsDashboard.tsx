import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Bell, Clock, ShieldOff, RefreshCw, Check } from "lucide-react";
import { hrExceptionsApi } from "@/api";
import type { HrException, HrExceptionFlag, HrExceptionStatus } from "@/api/hrExceptions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AsyncBoundary } from "@/components/common/AsyncBoundary";
import { toast } from "@/hooks/use-toast";
import { formatDateIST } from "@/lib/format";
import { cn } from "@/lib/utils";

const FLAG_META: Record<HrExceptionFlag, { label: string; icon: typeof AlertTriangle; tone: string }> = {
  CHRONIC_LATE:       { label: "Chronic Late",       icon: Clock,         tone: "bg-amber-500/10 text-amber-700 border-amber-200" },
  UNAPPROVED_ABSENCE: { label: "Unapproved Absence", icon: AlertTriangle, tone: "bg-orange-500/10 text-orange-700 border-orange-200" },
  OT_OVER_LIMIT:      { label: "OT Over Limit",      icon: Bell,          tone: "bg-blue-500/10 text-blue-700 border-blue-200" },
  ABSCONDING_RISK:    { label: "Absconding Risk",    icon: ShieldOff,     tone: "bg-destructive/10 text-destructive border-destructive/30" },
};

const STATUS_TONE: Record<HrExceptionStatus, string> = {
  OPEN: "bg-destructive/10 text-destructive border-destructive/30",
  ACKNOWLEDGED: "bg-muted text-muted-foreground border-muted-foreground/20",
  RESOLVED: "bg-emerald-500/10 text-emerald-700 border-emerald-200",
};

function metricLabel(row: HrException): string {
  const m = row.metric ?? {};
  switch (row.flag_type) {
    case "CHRONIC_LATE": return `${(m as { late_count?: number }).late_count ?? row.days_flagged} late in ${(m as { month?: string }).month ?? row.period_start.slice(0,7)}`;
    case "UNAPPROVED_ABSENCE": return `${(m as { consecutive_days?: number }).consecutive_days ?? row.days_flagged} consec. days from ${row.period_start}`;
    case "ABSCONDING_RISK": return `${(m as { consecutive_days?: number }).consecutive_days ?? row.days_flagged} days no punch/leave`;
    case "OT_OVER_LIMIT": {
      const mins = (m as { ot_minutes?: number }).ot_minutes ?? 0;
      const limit = (m as { limit?: number }).limit ?? 1200;
      return `${Math.round(mins / 60)}h approved · limit ${Math.round(limit / 60)}h`;
    }
    default: return "";
  }
}

export function HrExceptionsDashboard() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<HrExceptionStatus | "ALL">("OPEN");
  const [flagFilter, setFlagFilter] = useState<HrExceptionFlag | "ALL">("ALL");

  const listQ = useQuery({
    queryKey: ["hr-exceptions", statusFilter, flagFilter],
    queryFn: () => hrExceptionsApi.list({
      status: statusFilter === "ALL" ? undefined : statusFilter,
      flag_type: flagFilter === "ALL" ? undefined : flagFilter,
    }),
  });

  const ack = useMutation({
    mutationFn: (id: string) => hrExceptionsApi.acknowledge(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["hr-exceptions"] });
      toast({ title: "Flag acknowledged", description: "Further notifications suppressed for this incident." });
    },
    onError: (e) => toast({ variant: "destructive", title: "Couldn't acknowledge", description: e instanceof Error ? e.message : "" }),
  });

  const scan = useMutation({
    mutationFn: () => hrExceptionsApi.scan(),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["hr-exceptions"] });
      toast({ title: "Scan complete", description: `Scanned ${r.scanned} employees · ${r.new_flags} new flag(s).` });
    },
    onError: (e) => toast({ variant: "destructive", title: "Scan failed", description: e instanceof Error ? e.message : "" }),
  });

  const grouped = useMemo(() => {
    const rows = listQ.data ?? [];
    const counts: Record<HrExceptionFlag, number> = {
      CHRONIC_LATE: 0, UNAPPROVED_ABSENCE: 0, OT_OVER_LIMIT: 0, ABSCONDING_RISK: 0,
    };
    for (const r of rows) if (r.status === "OPEN") counts[r.flag_type]++;
    return counts;
  }, [listQ.data]);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-destructive" />
            HR Exceptions Dashboard
          </CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            Read-only view of automated attendance flags. Acknowledge a flag to suppress further notifications for that incident.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => scan.mutate()} disabled={scan.isPending}>
          <RefreshCw className={cn("mr-2 h-3.5 w-3.5", scan.isPending && "animate-spin")} /> Run scan
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Filter chips */}
        <div className="flex flex-wrap gap-2">
          {(["ALL","OPEN","ACKNOWLEDGED","RESOLVED"] as const).map((s) => (
            <button key={s} type="button" onClick={() => setStatusFilter(s)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition",
                statusFilter === s ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted",
              )}>
              {s === "ALL" ? "All statuses" : s.charAt(0) + s.slice(1).toLowerCase()}
            </button>
          ))}
          <span className="mx-2 h-6 w-px bg-border" />
          <button type="button" onClick={() => setFlagFilter("ALL")}
            className={cn("rounded-full border px-3 py-1 text-xs font-medium transition",
              flagFilter === "ALL" ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted")}>
            All flags
          </button>
          {(Object.keys(FLAG_META) as HrExceptionFlag[]).map((f) => {
            const meta = FLAG_META[f];
            const Icon = meta.icon;
            return (
              <button key={f} type="button" onClick={() => setFlagFilter(f)}
                className={cn("inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition",
                  flagFilter === f ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted")}>
                <Icon className="h-3 w-3" /> {meta.label}
                {grouped[f] > 0 && <span className="ml-1 rounded-full bg-destructive/15 px-1.5 text-[10px] text-destructive">{grouped[f]}</span>}
              </button>
            );
          })}
        </div>

        <AsyncBoundary
          isLoading={listQ.isLoading}
          isError={listQ.isError}
          error={listQ.error}
          data={listQ.data}
          isEmpty={(d) => !d?.length}
          emptyFallback={<div className="p-6 text-center text-sm text-muted-foreground">No flags match the current filters.</div>}
        >
          {(rows) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Outlet</TableHead>
                  <TableHead>Flag</TableHead>
                  <TableHead>Detail</TableHead>
                  <TableHead>First seen</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const meta = FLAG_META[r.flag_type];
                  const Icon = meta.icon;
                  return (
                    <TableRow key={r.id}>
                      <TableCell>
                        <div className="font-medium text-sm">
                          {r.employees ? `${r.employees.first_name} ${r.employees.last_name}` : "—"}
                        </div>
                        <div className="text-xs text-muted-foreground">{r.employees?.employee_code ?? ""}</div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{r.outlet?.name ?? "—"}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={cn("inline-flex items-center gap-1", meta.tone)}>
                          <Icon className="h-3 w-3" /> {meta.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">{metricLabel(r)}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{formatDateIST(r.created_at)}</TableCell>
                      <TableCell><Badge variant="outline" className={STATUS_TONE[r.status]}>{r.status}</Badge></TableCell>
                      <TableCell className="text-right">
                        {r.status === "OPEN" ? (
                          <Button size="sm" variant="outline" onClick={() => ack.mutate(r.id)} disabled={ack.isPending}>
                            <Check className="mr-1 h-3.5 w-3.5" /> Acknowledge
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {r.acknowledged_at ? formatDateIST(r.acknowledged_at) : "—"}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </AsyncBoundary>
      </CardContent>
    </Card>
  );
}
