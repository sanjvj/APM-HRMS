import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CheckCheck, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { RosterSubNav } from "@/components/duty-roster/RosterSubNav";
import { LeaveApprovalRow, reportName } from "@/components/duty-roster/LeaveApprovalRow";
import { useReportRosters, useReviewRosters, monthKey } from "@/features/duty-roster/hooks";
import type { RosterLeaveStatus } from "@/api/dutyRoster";

type StatusFilter = RosterLeaveStatus | "ALL";

function shiftMonth(month: string, delta: number): string {
  const d = new Date(month);
  return monthKey(new Date(d.getFullYear(), d.getMonth() + delta, 1));
}

function formatMonth(monthISO: string): string {
  return new Date(monthISO).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export default function LeaveApprovalsPage() {
  const [month, setMonth] = useState(monthKey());
  const [status, setStatus] = useState<StatusFilter>("PENDING");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rejecting, setRejecting] = useState<{ ids: string[]; label: string } | null>(null);
  const [note, setNote] = useState("");

  const rowsQ = useReportRosters(month);
  const reviewMut = useReviewRosters();
  const rows = useMemo(() => rowsQ.data ?? [], [rowsQ.data]);

  const counts = useMemo(
    () => ({
      pending: rows.filter((r) => r.status === "PENDING").length,
      approved: rows.filter((r) => r.status === "APPROVED").length,
      rejected: rows.filter((r) => r.status === "REJECTED").length,
    }),
    [rows],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (status !== "ALL" && r.status !== status) return false;
      if (!q) return true;
      return (
        reportName(r).toLowerCase().includes(q) ||
        (r.employee?.employee_code ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, status, search]);

  const pendingVisible = visible.filter((r) => r.status === "PENDING");
  const selected = selectedIds.filter((id) => pendingVisible.some((r) => r.id === id));
  const allSelected = pendingVisible.length > 0 && selected.length === pendingVisible.length;

  const runReview = async (
    ids: string[],
    decision: "APPROVED" | "REJECTED",
    reviewNote?: string | null,
  ) => {
    try {
      await reviewMut.mutateAsync({ rosterIds: ids, decision, note: reviewNote ?? null });
      toast({
        title: decision === "APPROVED" ? "Leave days approved" : "Leave days rejected",
        description:
          decision === "APPROVED"
            ? `${ids.length} leave plan${ids.length > 1 ? "s" : ""} approved for ${formatMonth(month)}.`
            : "They'll be asked to pick valid days again.",
      });
      setSelectedIds([]);
      setRejecting(null);
      setNote("");
    } catch (e) {
      toast({ title: "Couldn't record your decision", description: (e as Error).message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
          <CheckCheck className="h-6 w-6 text-primary" />
          Leave approvals
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Approve or reject the monthly leave days chosen by your direct reports.
        </p>
      </header>

      <RosterSubNav />

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">{formatMonth(month)}</CardTitle>
              <CardDescription>
                {counts.pending} awaiting you · {counts.approved} approved · {counts.rejected} rejected
              </CardDescription>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={() => setMonth(monthKey())}>
                This month
              </Button>
              <Button variant="outline" size="icon" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or code"
                className="pl-9"
              />
            </div>
            <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
              <SelectTrigger className="sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="APPROVED">Approved</SelectItem>
                <SelectItem value="REJECTED">Rejected</SelectItem>
                <SelectItem value="ALL">All</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {rowsQ.isLoading ? (
            <div className="text-sm text-muted-foreground">Loading…</div>
          ) : rows.length === 0 ? (
            <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
              Nobody in your team has submitted leave days for {formatMonth(month)} yet.
            </div>
          ) : visible.length === 0 ? (
            <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
              {status === "PENDING" ? "Nothing awaiting your decision. You're all caught up." : "No leave plans match this filter."}
            </div>
          ) : (
            <>
              {pendingVisible.length > 0 && (
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Checkbox
                    checked={allSelected}
                    onCheckedChange={(c) => setSelectedIds(c === true ? pendingVisible.map((r) => r.id) : [])}
                    aria-label="Select all pending"
                  />
                  Select all pending ({pendingVisible.length})
                </label>
              )}

              {visible.map((r) => (
                <LeaveApprovalRow
                  key={r.id}
                  row={r}
                  selected={selected.includes(r.id)}
                  onSelectedChange={(checked) =>
                    setSelectedIds((prev) => (checked ? [...prev, r.id] : prev.filter((id) => id !== r.id)))
                  }
                  onApprove={() => runReview([r.id], "APPROVED")}
                  onReject={() => setRejecting({ ids: [r.id], label: reportName(r) })}
                  busy={reviewMut.isPending}
                />
              ))}
            </>
          )}
        </CardContent>
      </Card>

      {selected.length > 0 && (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3 shadow-lg">
          <span className="text-sm">
            <Badge variant="secondary" className="mr-2">{selected.length}</Badge>
            selected
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRejecting({ ids: selected, label: `${selected.length} team members` })}
              disabled={reviewMut.isPending}
            >
              Reject selected
            </Button>
            <Button size="sm" onClick={() => runReview(selected, "APPROVED")} disabled={reviewMut.isPending}>
              Approve selected ({selected.length})
            </Button>
          </div>
        </div>
      )}

      <Dialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject leave days</DialogTitle>
            <DialogDescription>
              {rejecting?.label} will be asked to pick 4 valid days again, and keeps getting a reminder until they do.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Reason (optional) — e.g. too many people off on the 12th"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={() => rejecting && runReview(rejecting.ids, "REJECTED", note)}
              disabled={reviewMut.isPending}
            >
              Reject leaves
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
