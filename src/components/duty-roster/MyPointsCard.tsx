import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Trophy } from "lucide-react";
import { useMyRosterPoints } from "@/features/duty-roster/rosterStatus";
import { cn } from "@/lib/utils";

export function MyPointsCard() {
  const { data = [], isLoading, total } = useMyRosterPoints();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Trophy className="h-4 w-4 text-primary" />
          My roster points
        </CardTitle>
        <CardDescription>
          On-time roster completion earns points; missed deadlines deduct them (after the grace window).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-baseline gap-2">
          <span className={cn("text-3xl font-semibold", total < 0 ? "text-destructive" : "text-foreground")}>
            {total > 0 ? `+${total}` : total}
          </span>
          <span className="text-xs text-muted-foreground">lifetime balance</span>
        </div>

        {isLoading ? (
          <div className="text-sm text-muted-foreground">Loading…</div>
        ) : data.length === 0 ? (
          <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
            No points recorded yet. Complete this month's roster before the deadline to earn your first points.
          </div>
        ) : (
          <ul className="divide-y rounded-md border">
            {data.slice(0, 8).map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <div className="min-w-0">
                  <div className="truncate">{row.reason}</div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(row.period_month).toLocaleDateString(undefined, { month: "short", year: "numeric" })}
                  </div>
                </div>
                <Badge variant={row.delta < 0 ? "destructive" : "secondary"} className="shrink-0">
                  {row.delta > 0 ? `+${row.delta}` : row.delta}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
