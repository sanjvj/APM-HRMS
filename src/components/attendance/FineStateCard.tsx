import { Card, CardContent } from "@/components/ui/card";
import { useAttendanceConfig, useFineState } from "@/features/attendance";
import { paiseToRupees } from "@/lib/format";

export function FineStateCard({ employeeId }: { employeeId?: string }) {
  const cfgQ = useAttendanceConfig();
  const stateQ = useFineState({ employeeId });
  const cfg = cfgQ.data;
  const s = stateQ.data;
  const buffer = cfg?.short_work_buffer ?? 3;
  const overBuffer = s ? Math.max(0, s.short_work_count - buffer) : 0;
  const cap = cfg?.fine_cap_paise ?? 50000;
  const totalPaise = s?.total_fine_paise ?? 0;
  const capPct = cap > 0 ? Math.min(100, Math.round((totalPaise / cap) * 100)) : 0;

  return (
    <Card>
      <CardContent className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="text-xs text-muted-foreground">Late count (this month)</div>
          <div className="text-xl font-semibold">{s?.late_count ?? 0}</div>
          <div className="text-xs text-muted-foreground">Fine level: {s?.current_fine_level ?? 0}</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Total fine</div>
          <div className="text-xl font-semibold">{paiseToRupees(totalPaise)}</div>
          <div className="text-xs text-muted-foreground">Cap: {paiseToRupees(cap)} ({capPct}%)</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Short-work occurrences</div>
          <div className="text-xl font-semibold">{s?.short_work_count ?? 0}</div>
          <div className="text-xs text-muted-foreground">Buffer: {buffer} · Over: {overBuffer}</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Leaderboard penalty</div>
          <div className="text-xl font-semibold text-destructive">
            {overBuffer > 0 ? `-${overBuffer * (cfg?.short_work_penalty_points ?? 20)} pts` : "0 pts"}
          </div>
          <div className="text-xs text-muted-foreground">{cfg?.short_work_penalty_points ?? 20} pts per occurrence after buffer</div>
        </div>
      </CardContent>
    </Card>
  );
}
