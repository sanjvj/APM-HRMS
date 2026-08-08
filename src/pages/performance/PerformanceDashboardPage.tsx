import { useMemo, useState } from "react";
import { Loader2, TrendingUp, Users, CheckCircle2, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery } from "@tanstack/react-query";
import { performanceApi } from "@/api/performance";
import { useCycles } from "@/features/performance/hooks";

export default function PerformanceDashboardPage() {
  const cyclesQ = useCycles();
  const cycles = (cyclesQ.data?.data ?? []) as Array<{ id: string; name: string; status: string }>;
  const [cycleId, setCycleId] = useState<string | undefined>();
  const active = cycleId ?? cycles.find((c) => c.status === "OPEN")?.id ?? cycles[0]?.id;

  const summaryQ = useQuery({
    queryKey: ["perf", "summary", active],
    queryFn: () => performanceApi.summary(active!),
    enabled: !!active,
  });

  const s = summaryQ.data?.data;
  const bands = useMemo(() => Object.entries((s?.byBand ?? {}) as Record<string, number>), [s]);

  const kpi = [
    { label: "Reviews in cycle", value: s?.total ?? 0, icon: Users },
    { label: "Approved", value: s?.approved ?? 0, icon: CheckCircle2 },
    { label: "Pending", value: s?.pending ?? 0, icon: Clock },
    { label: "Average score", value: (s?.average ?? 0).toFixed(1), icon: TrendingUp },
  ];

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle>Performance dashboard</CardTitle>
          <div className="w-56">
            <Select value={active} onValueChange={setCycleId}>
              <SelectTrigger><SelectValue placeholder="Select cycle" /></SelectTrigger>
              <SelectContent>{cycles.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {summaryQ.isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> :
           !active ? <p className="text-sm text-muted-foreground">Create a cycle to see analytics.</p> : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {kpi.map(({ label, value, icon: Icon }) => (
                <div key={label} className="rounded-xl border bg-card p-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs uppercase tracking-wide text-muted-foreground">{label}</span>
                    <Icon className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div className="mt-2 text-2xl font-semibold">{value}</div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {s && (
        <Card>
          <CardHeader><CardTitle>Rating distribution</CardTitle></CardHeader>
          <CardContent>
            {bands.length === 0 ? <p className="text-sm text-muted-foreground">No approved reviews yet.</p> : (
              <div className="flex flex-wrap gap-2">
                {bands.map(([band, count]) => (
                  <Badge key={band} variant="secondary" className="text-sm">{band}: {count}</Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
