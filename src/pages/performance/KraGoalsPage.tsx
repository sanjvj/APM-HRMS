import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Loader2, AlertCircle, ShieldCheck, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Progress } from "@/components/ui/progress";
import { toast } from "@/hooks/use-toast";
import { kraGoalsApi, type Cadre, type KraGoalRow } from "@/api/kraGoals";
import { useAuthProfile } from "@/features/auth/useAuthProfile";

const CADRES: Cadre[] = ["IC", "SUPERVISOR", "MANAGER", "LEADER"];
const QUARTER_LABELS: Record<number, string> = {
  1: "Q1 · Apr–Jun",
  2: "Q2 · Jul–Sep",
  3: "Q3 · Oct–Dec",
  4: "Q4 · Jan–Mar",
};

type DraftRow = KraGoalRow & { _tmpId: string };

function toDraft(rows: KraGoalRow[]): DraftRow[] {
  return rows.map((r, i) => ({ ...r, _tmpId: r.id ?? `t${i}` }));
}
function emptyRow(employeeId: string, fy: number, q: number, cadre: Cadre): DraftRow {
  return {
    _tmpId: `t${Math.random().toString(36).slice(2, 8)}`,
    employee_id: employeeId,
    fiscal_year: fy,
    quarter: q,
    cadre,
    kra_name: "",
    measurement_method: "",
    target_value: null,
    unit: "",
    weight_pct: 0,
  };
}

export default function KraGoalsPage() {
  const qc = useQueryClient();
  const profile = useAuthProfile();
  const roles = (profile.data?.roles ?? []) as string[];
  const isMD = roles.includes("MD");

  const cur = useMemo(() => kraGoalsApi.currentQuarter(), []);
  const [fy, setFy] = useState(cur.fiscal_year);
  const [quarter, setQuarter] = useState(cur.quarter);

  // Direct reports
  const reportsQ = useQuery({ queryKey: ["kra", "reports"], queryFn: () => kraGoalsApi.listMyReports() });
  const [selectedEmp, setSelectedEmp] = useState<string | null>(null);
  useEffect(() => {
    if (!selectedEmp && reportsQ.data?.length) setSelectedEmp(reportsQ.data[0].id);
  }, [reportsQ.data, selectedEmp]);

  const selectedEmpRec = reportsQ.data?.find((r) => r.id === selectedEmp);
  const empCadre: Cadre = (selectedEmpRec?.intended_role as Cadre) === "LEADER"
    ? "LEADER"
    : (selectedEmpRec?.intended_role as Cadre) === "MANAGER"
    ? "MANAGER"
    : /supervisor/i.test(selectedEmpRec?.designation ?? "")
    ? "SUPERVISOR"
    : "IC";

  const goalsQ = useQuery({
    queryKey: ["kra", "goals", selectedEmp, fy, quarter],
    queryFn: () => kraGoalsApi.listGoals(selectedEmp!, fy, quarter),
    enabled: !!selectedEmp,
  });
  const [draft, setDraft] = useState<DraftRow[]>([]);
  useEffect(() => {
    if (goalsQ.data) setDraft(toDraft(goalsQ.data));
  }, [goalsQ.data]);

  const usageQ = useQuery({
    queryKey: ["kra", "usage", selectedEmp, fy, quarter],
    queryFn: () => kraGoalsApi.revisionUsage(selectedEmp!, fy, quarter),
    enabled: !!selectedEmp,
  });

  const totalWeight = draft.reduce((s, r) => s + (Number(r.weight_pct) || 0), 0);
  const today = new Date();
  const windowOpen = today <= new Date(cur.revision_window_end) && fy === cur.fiscal_year && quarter === cur.quarter;
  const setupWindowOpen = (() => {
    const qs = new Date(cur.quarter_start);
    const setupEnd = new Date(qs); setupEnd.setDate(setupEnd.getDate() + 30);
    return today <= setupEnd && fy === cur.fiscal_year && quarter === cur.quarter;
  })();
  const canRequestRevision = windowOpen && !usageQ.data?.used && !usageQ.data?.pending;

  // Save
  const [saving, setSaving] = useState(false);
  async function save() {
    if (!selectedEmp) return;
    if (Math.round(totalWeight * 100) / 100 !== 100) {
      toast({ title: "Weights must sum to 100%", description: `Current: ${totalWeight}%`, variant: "destructive" });
      return;
    }
    if (draft.some((r) => !r.kra_name.trim())) {
      toast({ title: "Every KRA needs a name", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      await kraGoalsApi.upsertGoals({
        employeeId: selectedEmp, fy, quarter, cadre: empCadre,
        rows: draft.map(({ _tmpId, employee_id, fiscal_year, quarter, ...r }) => r),
      });
      toast({ title: "Goals saved" });
      qc.invalidateQueries({ queryKey: ["kra", "goals", selectedEmp, fy, quarter] });
    } catch (e) {
      toast({ title: "Save failed", description: (e as Error).message, variant: "destructive" });
    } finally { setSaving(false); }
  }

  // Revision dialog
  const [revOpen, setRevOpen] = useState(false);
  const [justification, setJustification] = useState("");
  const [revSaving, setRevSaving] = useState(false);
  async function submitRevision() {
    if (!selectedEmp) return;
    if (justification.trim().length < 20) {
      toast({ title: "Justification must be at least 20 characters", variant: "destructive" });
      return;
    }
    if (Math.round(totalWeight * 100) / 100 !== 100) {
      toast({ title: "Proposed weights must sum to 100%", variant: "destructive" });
      return;
    }
    setRevSaving(true);
    try {
      await kraGoalsApi.createRevision({
        employeeId: selectedEmp, fy, quarter, justification,
        oldTargets: (goalsQ.data ?? []) as KraGoalRow[],
        newTargets: draft.map(({ _tmpId, ...r }) => r),
      });
      toast({ title: "Revision submitted", description: "Waiting for MD approval." });
      setRevOpen(false); setJustification("");
      qc.invalidateQueries({ queryKey: ["kra", "usage", selectedEmp, fy, quarter] });
      qc.invalidateQueries({ queryKey: ["kra-revs"] });
    } catch (e) {
      toast({ title: "Submit failed", description: (e as Error).message, variant: "destructive" });
    } finally { setRevSaving(false); }
  }

  // MD queue
  const mdQueueQ = useQuery({
    queryKey: ["kra-revs", "md"],
    queryFn: () => kraGoalsApi.listRevisions("md"),
    enabled: isMD,
  });
  const [decideId, setDecideId] = useState<string | null>(null);
  const [mdComment, setMdComment] = useState("");
  const decideTarget = mdQueueQ.data?.find((r: any) => r.id === decideId) as any;
  async function decide(decision: "APPROVED" | "REJECTED") {
    if (!decideId) return;
    try {
      await kraGoalsApi.decideRevision(decideId, decision, mdComment || undefined);
      toast({ title: `Revision ${decision.toLowerCase()}` });
      setDecideId(null); setMdComment("");
      qc.invalidateQueries({ queryKey: ["kra-revs"] });
      qc.invalidateQueries({ queryKey: ["kra"] });
    } catch (e) {
      toast({ title: "Decision failed", description: (e as Error).message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-5">
      {/* Header controls */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="flex items-center gap-2">
            <Label className="text-xs uppercase text-muted-foreground">Fiscal year</Label>
            <Select value={String(fy)} onValueChange={(v) => setFy(Number(v))}>
              <SelectTrigger className="w-[130px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {[cur.fiscal_year - 1, cur.fiscal_year, cur.fiscal_year + 1].map((y) => (
                  <SelectItem key={y} value={String(y)}>FY {y}–{String(y + 1).slice(-2)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Label className="text-xs uppercase text-muted-foreground">Quarter</Label>
            <Select value={String(quarter)} onValueChange={(v) => setQuarter(Number(v))}>
              <SelectTrigger className="w-[170px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {[1, 2, 3, 4].map((q) => (
                  <SelectItem key={q} value={String(q)}>{QUARTER_LABELS[q]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Badge variant="outline">
              Revisions used this quarter: {usageQ.data?.used ? 1 : 0}/1
              {usageQ.data?.pending ? " · pending" : ""}
            </Badge>
            {!setupWindowOpen && !usageQ.data?.used && (
              <Badge variant="secondary" className="gap-1">
                <AlertCircle className="h-3 w-3" /> Setup window closed
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>

      {/* MD queue */}
      {isMD && (mdQueueQ.data?.length ?? 0) > 0 && (
        <Card className="border-primary/40">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-primary" /> Revision approvals ({mdQueueQ.data?.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead><TableHead>Quarter</TableHead>
                  <TableHead>Requested</TableHead><TableHead>Justification</TableHead><TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(mdQueueQ.data ?? []).map((r: any) => (
                  <TableRow key={r.id}>
                    <TableCell>{r.employees?.first_name} {r.employees?.last_name} <span className="text-xs text-muted-foreground">{r.employees?.employee_code}</span></TableCell>
                    <TableCell>FY {r.fiscal_year} · Q{r.quarter}</TableCell>
                    <TableCell className="text-xs">{new Date(r.requested_at).toLocaleString()}</TableCell>
                    <TableCell className="max-w-[280px] truncate text-sm">{r.justification}</TableCell>
                    <TableCell><Button size="sm" onClick={() => setDecideId(r.id)}>Review</Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Two-pane editor */}
      <div className="grid gap-4 lg:grid-cols-[280px,1fr]">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm"><Users className="h-4 w-4" /> Direct reports</CardTitle></CardHeader>
          <CardContent className="p-2">
            {reportsQ.isLoading && <div className="p-3 text-sm text-muted-foreground">Loading…</div>}
            {reportsQ.data?.length === 0 && <div className="p-3 text-sm text-muted-foreground">No direct reports.</div>}
            <div className="space-y-1">
              {(reportsQ.data ?? []).map((e) => (
                <button
                  key={e.id}
                  onClick={() => setSelectedEmp(e.id)}
                  className={`w-full rounded-md px-3 py-2 text-left text-sm transition-colors ${
                    selectedEmp === e.id ? "bg-primary/10 text-foreground" : "hover:bg-muted"
                  }`}
                >
                  <div className="font-medium">{e.first_name} {e.last_name}</div>
                  <div className="text-xs text-muted-foreground">{e.employee_code} · {e.designation ?? "—"}</div>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-base">
                {selectedEmpRec ? `${selectedEmpRec.first_name} ${selectedEmpRec.last_name}` : "Select an employee"}
              </CardTitle>
              <div className="text-xs text-muted-foreground">
                Cadre: <Badge variant="secondary">{empCadre}</Badge> · {QUARTER_LABELS[quarter]} · FY {fy}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setDraft((d) => [...d, emptyRow(selectedEmp!, fy, quarter, empCadre)])} disabled={!selectedEmp}>
                <Plus className="mr-1 h-4 w-4" /> Add KRA
              </Button>
              <Button size="sm" onClick={save} disabled={!selectedEmp || saving}>
                {saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Save goals
              </Button>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span>
                      <Button size="sm" variant="secondary" disabled={!canRequestRevision || !selectedEmp} onClick={() => setRevOpen(true)}>
                        Request KRA Revision
                      </Button>
                    </span>
                  </TooltipTrigger>
                  {!canRequestRevision && (
                    <TooltipContent>
                      {usageQ.data?.used ? "Revision already used this quarter" :
                       usageQ.data?.pending ? "Revision pending MD decision" :
                       "Revision window closed for this quarter"}
                    </TooltipContent>
                  )}
                </Tooltip>
              </TooltipProvider>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {/* Weight meter */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Weight total (must equal 100%)</span>
                <span className={Math.round(totalWeight * 100) / 100 === 100 ? "text-primary" : "text-destructive"}>{totalWeight}%</span>
              </div>
              <Progress value={Math.min(100, totalWeight)} />
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[26%]">KRA name</TableHead>
                  <TableHead className="w-[14%]">Target</TableHead>
                  <TableHead className="w-[10%]">Unit</TableHead>
                  <TableHead>Measurement method</TableHead>
                  <TableHead className="w-[10%]">Weight %</TableHead>
                  <TableHead className="w-[40px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {draft.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                      No KRAs yet. Click <span className="font-medium">Add KRA</span> to begin.
                    </TableCell>
                  </TableRow>
                )}
                {draft.map((r, idx) => (
                  <TableRow key={r._tmpId}>
                    <TableCell>
                      <Input value={r.kra_name} onChange={(e) => setDraft((d) => d.map((x, i) => i === idx ? { ...x, kra_name: e.target.value } : x))} placeholder="e.g. Monthly revenue" />
                    </TableCell>
                    <TableCell>
                      <Input type="number" value={r.target_value ?? ""} onChange={(e) => setDraft((d) => d.map((x, i) => i === idx ? { ...x, target_value: e.target.value === "" ? null : Number(e.target.value) } : x))} />
                    </TableCell>
                    <TableCell>
                      <Input value={r.unit ?? ""} onChange={(e) => setDraft((d) => d.map((x, i) => i === idx ? { ...x, unit: e.target.value } : x))} placeholder="₹ / % / count" />
                    </TableCell>
                    <TableCell>
                      <Input value={r.measurement_method ?? ""} onChange={(e) => setDraft((d) => d.map((x, i) => i === idx ? { ...x, measurement_method: e.target.value } : x))} placeholder="How this is measured" />
                    </TableCell>
                    <TableCell>
                      <Input type="number" min={0} max={100} value={r.weight_pct} onChange={(e) => setDraft((d) => d.map((x, i) => i === idx ? { ...x, weight_pct: Number(e.target.value) || 0 } : x))} />
                    </TableCell>
                    <TableCell>
                      <Button size="icon" variant="ghost" onClick={() => setDraft((d) => d.filter((_, i) => i !== idx))}>
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Revision request dialog */}
      <Dialog open={revOpen} onOpenChange={setRevOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>Request KRA revision — {QUARTER_LABELS[quarter]}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="rounded-md border p-3 text-xs">
              <div className="mb-1 font-semibold">Current vs proposed</div>
              <Table>
                <TableHeader><TableRow><TableHead>KRA</TableHead><TableHead>Current target</TableHead><TableHead>Proposed target</TableHead><TableHead>Weight</TableHead></TableRow></TableHeader>
                <TableBody>
                  {(() => {
                    const names = new Set<string>([
                      ...(goalsQ.data ?? []).map((g) => g.kra_name),
                      ...draft.map((d) => d.kra_name),
                    ]);
                    return [...names].map((name) => {
                      const cur = (goalsQ.data ?? []).find((g) => g.kra_name === name);
                      const nxt = draft.find((d) => d.kra_name === name);
                      return (
                        <TableRow key={name}>
                          <TableCell>{name || <em className="text-muted-foreground">unnamed</em>}</TableCell>
                          <TableCell>{cur ? `${cur.target_value ?? "—"} ${cur.unit ?? ""}` : <em>—</em>}</TableCell>
                          <TableCell>{nxt ? `${nxt.target_value ?? "—"} ${nxt.unit ?? ""}` : <em>removed</em>}</TableCell>
                          <TableCell>{cur?.weight_pct ?? 0}% → {nxt?.weight_pct ?? 0}%</TableCell>
                        </TableRow>
                      );
                    });
                  })()}
                </TableBody>
              </Table>
            </div>
            <div>
              <Label>Justification (min 20 chars)</Label>
              <Textarea rows={4} value={justification} onChange={(e) => setJustification(e.target.value)} placeholder="Why is this revision necessary?" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRevOpen(false)}>Cancel</Button>
            <Button onClick={submitRevision} disabled={revSaving}>
              {revSaving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Submit for MD approval
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MD decide dialog */}
      <Dialog open={!!decideId} onOpenChange={(o) => { if (!o) setDecideId(null); }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>Review KRA revision</DialogTitle></DialogHeader>
          {decideTarget && (
            <div className="space-y-3">
              <div className="text-sm">
                <div><span className="text-muted-foreground">Employee:</span> {decideTarget.employees?.first_name} {decideTarget.employees?.last_name} ({decideTarget.employees?.employee_code})</div>
                <div><span className="text-muted-foreground">Quarter:</span> FY {decideTarget.fiscal_year} · Q{decideTarget.quarter}</div>
                <div><span className="text-muted-foreground">Justification:</span> {decideTarget.justification}</div>
              </div>
              <Table>
                <TableHeader><TableRow><TableHead>KRA</TableHead><TableHead>Current</TableHead><TableHead>Proposed</TableHead><TableHead>Weight</TableHead></TableRow></TableHeader>
                <TableBody>
                  {(() => {
                    const olds: KraGoalRow[] = (decideTarget.old_targets ?? []) as any;
                    const news: KraGoalRow[] = (decideTarget.new_targets ?? []) as any;
                    const names = new Set<string>([...olds.map((o) => o.kra_name), ...news.map((n) => n.kra_name)]);
                    return [...names].map((n) => {
                      const o = olds.find((x) => x.kra_name === n);
                      const nv = news.find((x) => x.kra_name === n);
                      return (
                        <TableRow key={n}>
                          <TableCell>{n}</TableCell>
                          <TableCell>{o ? `${o.target_value ?? "—"} ${o.unit ?? ""}` : "—"}</TableCell>
                          <TableCell>{nv ? `${nv.target_value ?? "—"} ${nv.unit ?? ""}` : <em>removed</em>}</TableCell>
                          <TableCell>{o?.weight_pct ?? 0}% → {nv?.weight_pct ?? 0}%</TableCell>
                        </TableRow>
                      );
                    });
                  })()}
                </TableBody>
              </Table>
              <div>
                <Label>Comment (optional)</Label>
                <Textarea rows={3} value={mdComment} onChange={(e) => setMdComment(e.target.value)} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="destructive" onClick={() => decide("REJECTED")}>Reject</Button>
            <Button onClick={() => decide("APPROVED")}>Approve & apply</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
