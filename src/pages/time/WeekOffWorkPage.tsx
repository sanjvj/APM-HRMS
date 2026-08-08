import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useAuthProfile } from "@/features/auth/useAuthProfile";
import type { AppRole } from "@/types/domain";
import { toast } from "sonner";
import { formatDateIST } from "@/lib/format";

type Req = {
  id: string;
  employee_id: string;
  work_date: string;
  reason: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  decision_note: string | null;
  decided_at: string | null;
  requested_at: string;
  employees?: { first_name: string; last_name: string; employee_code: string } | null;
};

const STATUS_TONE: Record<string, string> = {
  PENDING: "bg-amber-500/15 text-amber-700 border-amber-300",
  APPROVED: "bg-emerald-500/15 text-emerald-700 border-emerald-300",
  REJECTED: "bg-destructive/15 text-destructive border-destructive/30",
  CANCELLED: "bg-muted text-muted-foreground border-transparent",
};

async function invoke(action: string, payload: Record<string, unknown> = {}) {
  const { data, error } = await supabase.functions.invoke("weekoff-work-admin", {
    body: { action, ...payload },
  });
  if (error) throw new Error(error.message);
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as { data: unknown };
}

export default function WeekOffWorkPage() {
  const profileQ = useAuthProfile();
  const roles = (profileQ.data?.roles ?? []) as AppRole[];
  const isAdmin = roles.includes("MD") || roles.includes("MANAGER");
  const isManager = roles.includes("MANAGER") || roles.includes("LEADER");
  const canReview = isAdmin || isManager;

  const defaultScope = canReview ? "team" : "mine";
  const [scope, setScope] = useState<"mine" | "team" | "all">(defaultScope);
  const [rows, setRows] = useState<Req[]>([]);
  const [loading, setLoading] = useState(false);

  const [workDate, setWorkDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = async (s: "mine" | "team" | "all") => {
    setLoading(true);
    try {
      const res = await invoke("list", { scope: s });
      setRows(((res.data ?? []) as Req[]));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(scope);
  }, [scope]);

  const submit = async () => {
    if (!workDate) return;
    setSubmitting(true);
    try {
      await invoke("request", { work_date: workDate, reason: reason || null });
      toast.success("Request submitted for manager approval");
      setReason("");
      if (scope === "mine") load("mine");
      else setScope("mine");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setSubmitting(false);
    }
  };

  const decide = async (id: string, decision: "APPROVED" | "REJECTED") => {
    try {
      await invoke("decide", { id, decision });
      toast.success(`Request ${decision.toLowerCase()}`);
      load(scope);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  };

  const cancel = async (id: string) => {
    try {
      await invoke("cancel", { id });
      toast.success("Request cancelled");
      load(scope);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  };

  const pendingCount = useMemo(() => rows.filter((r) => r.status === "PENDING").length, [rows]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Weekly-off worked</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Request approval to work on a scheduled weekly off. Approved days earn an extra day's wage
          (Monthly ÷ 30). Pending or rejected days do not.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Submit a request</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-[220px_1fr_auto] md:items-end">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Weekly-off date</label>
            <Input
              type="date"
              value={workDate}
              onChange={(e) => setWorkDate(e.target.value)}
              className="h-10"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Reason (optional)</label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why you need to work on this weekly off"
              className="h-10"
            />
          </div>
          <Button
            disabled={submitting || !workDate}
            onClick={submit}
            className="h-10 w-full md:w-auto"
          >
            {submitting ? "Submitting…" : "Submit request"}
          </Button>
        </CardContent>
      </Card>

      <Tabs value={scope} onValueChange={(v) => setScope(v as typeof scope)}>
        <TabsList>
          <TabsTrigger value="mine">My requests</TabsTrigger>
          {canReview && <TabsTrigger value="team">Team {pendingCount ? `(${pendingCount})` : ""}</TabsTrigger>}
          {isAdmin && <TabsTrigger value="all">All</TabsTrigger>}
        </TabsList>
        <TabsContent value={scope} className="mt-4">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    {scope !== "mine" && <TableHead>Employee</TableHead>}
                    <TableHead>Date</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Decision</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-sm text-muted-foreground">Loading…</TableCell>
                    </TableRow>
                  )}
                  {!loading && rows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-sm text-muted-foreground">No requests</TableCell>
                    </TableRow>
                  )}
                  {rows.map((r) => (
                    <TableRow key={r.id}>
                      {scope !== "mine" && (
                        <TableCell>
                          {r.employees
                            ? `${r.employees.first_name} ${r.employees.last_name} (${r.employees.employee_code})`
                            : r.employee_id.slice(0, 8)}
                        </TableCell>
                      )}
                      <TableCell>{formatDateIST(r.work_date)}</TableCell>
                      <TableCell className="max-w-[280px] truncate text-sm text-muted-foreground">
                        {r.reason ?? "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={STATUS_TONE[r.status]}>{r.status}</Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {r.decided_at ? formatDateIST(r.decided_at) : "—"}
                        {r.decision_note ? ` · ${r.decision_note}` : ""}
                      </TableCell>
                      <TableCell className="text-right">
                        {r.status === "PENDING" && (
                          <div className="flex justify-end gap-2">
                            {scope !== "mine" && canReview && (
                              <>
                                <Button size="sm" variant="outline" onClick={() => decide(r.id, "REJECTED")}>Reject</Button>
                                <Button size="sm" onClick={() => decide(r.id, "APPROVED")}>Approve</Button>
                              </>
                            )}
                            {scope === "mine" && (
                              <Button size="sm" variant="ghost" onClick={() => cancel(r.id)}>Cancel</Button>
                            )}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
