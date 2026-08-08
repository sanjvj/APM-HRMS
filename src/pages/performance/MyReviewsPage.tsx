import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCycles, useReviews } from "@/features/performance/hooks";
import { ReviewSheet } from "@/features/performance/ReviewSheet";

export default function MyReviewsPage() {
  const cyclesQ = useCycles();
  const cycles = (cyclesQ.data?.data ?? []) as Array<{ id: string; name: string; status: string }>;
  const [cycleId, setCycleId] = useState<string | undefined>(undefined);
  const activeCycle = cycleId ?? cycles.find((c) => c.status === "OPEN")?.id ?? cycles[0]?.id;
  const reviewsQ = useReviews(activeCycle, "mine");
  const [openId, setOpenId] = useState<string | null>(null);

  const rows = useMemo(() => (reviewsQ.data?.data ?? []) as Array<Record<string, unknown>>, [reviewsQ.data]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle>My reviews</CardTitle>
        <div className="w-56">
          <Select value={activeCycle} onValueChange={setCycleId}>
            <SelectTrigger><SelectValue placeholder="Select cycle" /></SelectTrigger>
            <SelectContent>
              {cycles.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {reviewsQ.isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> :
         rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No reviews assigned in this cycle yet.</p>
        ) : (
          <div className="grid gap-3">
            {rows.map((r) => (
              <div key={r.id as string} className="flex items-center justify-between rounded-lg border p-3">
                <div className="grid gap-1">
                  <div className="font-medium">{(r.employee_name as string) ?? "Review"}</div>
                  <div className="text-xs text-muted-foreground">
                    Stage: {r.current_stage as string} · Status: {r.status as string}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{Number(r.final_score ?? 0).toFixed(1)}</Badge>
                  <Button size="sm" variant="outline" onClick={() => setOpenId(r.id as string)}>Open</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
      <ReviewSheet reviewId={openId} onClose={() => setOpenId(null)} mode="self" />
    </Card>
  );
}
