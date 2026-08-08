import { useMemo, useState } from "react";
import { useParams } from "@/lib/router-compat";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Loader2, Calculator, CheckCircle2, XCircle, FileText, Wallet, Package, ClipboardList, Printer, Plus } from "lucide-react";
import { exitApi, type ExitClearance, type ExitAsset, type ExitChecklistItem } from "@/api/exit";
import { useAuthProfile } from "@/features/auth/useAuthProfile";
import type { AppRole } from "@/types/domain";
import { paiseToRupees, formatDateIST } from "@/lib/format";
import { toast } from "sonner";
import ResignationTracker from "./ResignationTracker";

const CLEARANCE_STATUSES = ["PENDING", "IN_PROGRESS", "CLEARED", "BLOCKED", "WAIVED"];
const ASSET_TYPES = ["LAPTOP","DESKTOP","MOBILE","UNIFORM","ID_CARD","SIM","ACCESS_CARD","KEYS","DOCUMENTS","EQUIPMENT","OTHER"];
const LETTER_KINDS = ["RESIGNATION_ACCEPT","RELIEVING","EXPERIENCE","FNF_STATEMENT","NO_DUES","BOND_RELEASE","ASSET_CLEARANCE"];

export default function ExitDetailPage() {
  const { id = "" } = useParams();
  const qc = useQueryClient();
  const profile = useAuthProfile().data;
  const roles = (profile?.roles ?? []) as AppRole[];
  const myEmpId = profile?.employee?.id;
  const isAdmin = roles.includes("MD") || roles.includes("MANAGER");
  const isHrOrMd = roles.includes("MD") || roles.includes("HR");

  const q = useQuery({ queryKey: ["exit-detail", id], queryFn: () => exitApi.detail(id), enabled: !!id });
  const refetch = () => qc.invalidateQueries({ queryKey: ["exit-detail", id] });

  const approve = useMutation({ mutationFn: (c?: string) => exitApi.approveStage(id, c),
    onSuccess: () => { toast.success("Approved"); refetch(); }, onError: (e: Error) => toast.error(e.message) });
  const reject = useMutation({ mutationFn: (c: string) => exitApi.rejectStage(id, c),
    onSuccess: () => { toast.success("Rejected"); refetch(); }, onError: (e: Error) => toast.error(e.message) });
  const compute = useMutation({ mutationFn: () => exitApi.computeFnf(id),
    onSuccess: () => { toast.success("F&F computed"); refetch(); }, onError: (e: Error) => toast.error(e.message) });
  const approveFnf = useMutation({ mutationFn: () => exitApi.approveFnf(id),
    onSuccess: () => { toast.success("F&F approved"); refetch(); }, onError: (e: Error) => toast.error(e.message) });
  const markPaid = useMutation({ mutationFn: (ref: string) => exitApi.markPaid(id, ref),
    onSuccess: () => { toast.success("Marked paid"); refetch(); }, onError: (e: Error) => toast.error(e.message) });
  const relieve = useMutation({ mutationFn: (dt: string) => exitApi.relieve(id, dt),
    onSuccess: () => { toast.success("Employee relieved"); refetch(); }, onError: (e: Error) => toast.error(e.message) });
  const setElig = useMutation({ mutationFn: (v: { eligible: boolean; reason?: string }) => exitApi.setEligibility(id, v.eligible, v.reason),
    onSuccess: () => { toast.success("Eligibility updated"); refetch(); }, onError: (e: Error) => toast.error(e.message) });
  const gate1 = useMutation({
    mutationFn: (v: { decision: "accepted" | "flagged"; note?: string; confirmed_lwd?: string }) =>
      exitApi.gate1Decide(id, v.decision, { note: v.note, confirmed_lwd: v.confirmed_lwd }),
    onSuccess: () => { toast.success("Gate 1 decision saved"); refetch(); }, onError: (e: Error) => toast.error(e.message),
  });
  const hrStart = useMutation({ mutationFn: () => exitApi.hrStartChecklist(id),
    onSuccess: () => { toast.success("Exit checklist started"); refetch(); }, onError: (e: Error) => toast.error(e.message) });
  const checkItem = useMutation({
    mutationFn: (v: { id: string; status: "PENDING" | "DONE" | "NA"; notes?: string }) => exitApi.checklistUpdate(v.id, v.status, v.notes),
    onSuccess: () => refetch(), onError: (e: Error) => toast.error(e.message),
  });
  const issueLetter = useMutation({ mutationFn: () => exitApi.issueExperienceLetter(id),
    onSuccess: () => { toast.success("Experience Letter issued"); refetch(); }, onError: (e: Error) => toast.error(e.message) });

  if (q.isLoading) return <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>;
  if (!q.data?.exit) return <div className="text-sm text-muted-foreground">Not found.</div>;
  const { exit, approvals, clearances, assets, fnf, fnf_lines, letters, checklist } = q.data;
  const emp = exit.employees as any;
  const gate1Approver = (exit as any).gate1_approver as { id: string; first_name: string; last_name: string } | null;
  const gate1ApproverName = gate1Approver ? `${gate1Approver.first_name} ${gate1Approver.last_name ?? ""}`.trim() : null;
  const isGate1Approver = !!(gate1Approver && myEmpId === gate1Approver.id) || roles.includes("MD");
  const showGate1Card = exit.gate1_status === "pending" && isGate1Approver;
  const letterIssuedAt = letters.find((l) => l.letter_kind === "EXPERIENCE")?.generated_at ?? null;

  const clearancePct = clearances.length
    ? Math.round((clearances.filter((c) => c.status === "CLEARED" || c.status === "WAIVED").length / clearances.length) * 100)
    : 0;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                {emp?.first_name} {emp?.last_name}
                <span className="text-xs text-muted-foreground font-normal">({emp?.employee_code})</span>
                <Badge variant="secondary">{exit.status}</Badge>
              </CardTitle>
              <div className="text-xs text-muted-foreground mt-1">
                {emp?.designation} · Joined {formatDateIST(emp?.date_of_joining)} · Type: <b>{exit.exit_type.replace(/_/g," ")}</b>
              </div>
            </div>
            <div className="text-right text-xs">
              <div>Notice required <b>{exit.notice_days_required}d</b> · served <b>{exit.notice_days_served}d</b></div>
              <div className="text-muted-foreground">Requested LWD: {formatDateIST(exit.requested_lwd)}</div>
              <div className="text-muted-foreground">Actual LWD: {formatDateIST(exit.actual_lwd)}</div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <ResignationTracker
            exit={exit as any}
            gate1ApproverName={gate1ApproverName}
            checklist={checklist}
            fnfStatus={fnf?.status ?? null}
            letterIssuedAt={letterIssuedAt}
          />
          <Progress value={clearancePct} />
          <div className="text-xs text-muted-foreground">Clearance progress: {clearancePct}%</div>
        </CardContent>
      </Card>

      {showGate1Card && (
        <Gate1Card
          onDecide={(decision, note, confirmed_lwd) => gate1.mutate({ decision, note, confirmed_lwd })}
          pending={gate1.isPending}
          defaultLwd={exit.requested_lwd ?? ""}
        />
      )}

      <Tabs defaultValue="checklist">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="checklist"><ClipboardList className="mr-1 h-3.5 w-3.5" />Exit Checklist</TabsTrigger>
          <TabsTrigger value="clearance">Dept Clearance</TabsTrigger>
          <TabsTrigger value="assets"><Package className="mr-1 h-3.5 w-3.5" />Assets</TabsTrigger>
          <TabsTrigger value="fnf"><Wallet className="mr-1 h-3.5 w-3.5" />F&amp;F</TabsTrigger>
          <TabsTrigger value="letters"><FileText className="mr-1 h-3.5 w-3.5" />Letters</TabsTrigger>
          <TabsTrigger value="timeline">Approvals</TabsTrigger>
        </TabsList>

        <TabsContent value="checklist">
          <ChecklistTab
            items={checklist}
            canEdit={isHrOrMd}
            gate2Started={!!exit.gate2_started_at}
            gate1Done={exit.gate1_status === "accepted" || exit.gate1_status === "skipped"}
            blockedReason={exit.experience_letter_blocked_reason}
            letterIssued={!!letterIssuedAt}
            fnfStatus={fnf?.status ?? null}
            onStart={() => hrStart.mutate()}
            onItem={(iid, s, n) => checkItem.mutate({ id: iid, status: s, notes: n })}
            onIssueLetter={() => issueLetter.mutate()}
            starting={hrStart.isPending}
            issuing={issueLetter.isPending}
          />
        </TabsContent>


        <TabsContent value="clearance">
          <ClearanceTab clearances={clearances} isAdmin={isAdmin} onChange={refetch} />
        </TabsContent>
        <TabsContent value="assets">
          <AssetsTab exit_id={id} assets={assets} isAdmin={isAdmin} onChange={refetch} />
        </TabsContent>
        <TabsContent value="fnf">
          <FnfTab
            fnf={fnf} lines={fnf_lines} isAdmin={isAdmin}
            status={exit.status}
            eligible={exit.experience_letter_eligible}
            onCompute={() => compute.mutate()} computing={compute.isPending}
            onApprove={() => approveFnf.mutate()} approving={approveFnf.isPending}
            onMarkPaid={(ref) => markPaid.mutate(ref)} paying={markPaid.isPending}
            onRelieve={(dt) => relieve.mutate(dt)} relieving={relieve.isPending}
            onSetElig={(v, r) => setElig.mutate({ eligible: v, reason: r })}
          />
        </TabsContent>
        <TabsContent value="letters">
          <LettersTab exit_id={id} letters={letters} isAdmin={isAdmin} onChange={refetch} />
        </TabsContent>
        <TabsContent value="timeline">
          <Card><CardContent className="p-4">
            {approvals.length === 0 ? <div className="text-sm text-muted-foreground">No approvals yet.</div> : (
              <ol className="space-y-2">
                {approvals.map((a) => (
                  <li key={a.id} className="text-sm border rounded-md p-2">
                    <div className="flex items-center justify-between">
                      <span><b>{a.stage}</b> · {a.decision}</span>
                      <span className="text-xs text-muted-foreground">{formatDateIST(a.decided_at)}</span>
                    </div>
                    {a.comments && <div className="text-xs text-muted-foreground mt-1">{a.comments}</div>}
                  </li>
                ))}
              </ol>
            )}
          </CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ---------- Gate 1 Manager decision ----------
function Gate1Card({ onDecide, pending, defaultLwd }:
  { onDecide: (d: "accepted" | "flagged", note?: string, confirmed_lwd?: string) => void; pending: boolean; defaultLwd: string }) {
  const [note, setNote] = useState("");
  const [lwd, setLwd] = useState(defaultLwd);
  return (
    <Card className="border-primary/40">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-primary" /> Gate 1 — Manager decision
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid md:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium">Confirm Last Working Day</label>
            <Input type="date" value={lwd} onChange={(e) => setLwd(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium">Note (optional / required if flagging)</label>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => onDecide("accepted", note || undefined, lwd || undefined)} disabled={pending}>
            <CheckCircle2 className="mr-1 h-4 w-4" /> Accept resignation
          </Button>
          <Button variant="outline" onClick={() => { if (!note.trim()) { toast.error("Add a note when flagging"); return; } onDecide("flagged", note); }} disabled={pending}>
            Flag for discussion
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">Flagging adds a note without blocking. Acceptance advances the request to HR.</p>
      </CardContent>
    </Card>
  );
}

// ---------- HR Exit checklist (9-item) ----------
function ChecklistTab({ items, canEdit, gate2Started, gate1Done, blockedReason, letterIssued, fnfStatus, onStart, onItem, onIssueLetter, starting, issuing }: {
  items: ExitChecklistItem[]; canEdit: boolean; gate2Started: boolean; gate1Done: boolean;
  blockedReason: string | null; letterIssued: boolean; fnfStatus: string | null;
  onStart: () => void; onItem: (id: string, s: "PENDING" | "DONE" | "NA", n?: string) => void;
  onIssueLetter: () => void; starting: boolean; issuing: boolean;
}) {
  const done = items.filter((i) => i.status === "DONE" || i.status === "NA").length;
  const total = items.length;
  const allDone = total > 0 && done === total;
  const canIssue = canEdit && allDone && gate1Done && !blockedReason && (fnfStatus === "APPROVED" || fnfStatus === "PAID") && !letterIssued;
  const disableReason = blockedReason
    || (!gate1Done ? "Gate 1 (Manager) not completed"
    : !allDone ? "Checklist not complete"
    : fnfStatus !== "APPROVED" && fnfStatus !== "PAID" ? "F&F not approved"
    : letterIssued ? "Already issued" : "");

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Exit Checklist ({done}/{Math.max(total, 9)})</CardTitle>
        {canEdit && !gate2Started && gate1Done && (
          <Button size="sm" onClick={onStart} disabled={starting}>
            {starting && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Start checklist
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {items.length === 0 ? (
          <div className="rounded-md border border-dashed p-6 text-sm text-muted-foreground text-center">
            Checklist not seeded yet. It will appear after Gate 1 is accepted.
          </div>
        ) : (
          <ul className="space-y-2">
            {items.map((it) => (
              <li key={it.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2.5">
                <div>
                  <div className="text-sm font-medium">{it.label}</div>
                  {it.completed_at && <div className="text-xs text-muted-foreground">Completed {formatDateIST(it.completed_at)}</div>}
                </div>
                {canEdit ? (
                  <select className="rounded-md border px-2 py-1 text-xs" value={it.status}
                    onChange={(e) => onItem(it.id, e.target.value as any, it.notes ?? undefined)}>
                    <option value="PENDING">Pending</option>
                    <option value="DONE">Done</option>
                    <option value="NA">N/A</option>
                  </select>
                ) : (
                  <Badge variant="secondary">{it.status}</Badge>
                )}
              </li>
            ))}
          </ul>
        )}
        {canEdit && (
          <div className="pt-2 border-t flex flex-wrap items-center gap-2">
            <Button onClick={onIssueLetter} disabled={!canIssue || issuing} title={canIssue ? "" : disableReason}>
              {issuing && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              <FileText className="mr-1 h-4 w-4" /> Issue Experience Letter
            </Button>
            {!canIssue && <span className="text-xs text-muted-foreground">{disableReason}</span>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}


// ---------- Clearance ----------
function ClearanceTab({ clearances, isAdmin, onChange }:
  { clearances: ExitClearance[]; isAdmin: boolean; onChange: () => void }) {
  const upd = useMutation({
    mutationFn: (v: { id: string; status: string; notes?: string }) =>
      exitApi.clearanceUpdate(v.id, v.status, v.notes),
    onSuccess: () => { toast.success("Clearance updated"); onChange(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Card><CardContent className="p-0">
      <Table>
        <TableHeader><TableRow><TableHead>Department</TableHead><TableHead>Status</TableHead><TableHead>Notes</TableHead><TableHead>Cleared</TableHead></TableRow></TableHeader>
        <TableBody>
          {clearances.map((c) => (
            <TableRow key={c.id}>
              <TableCell className="font-medium text-sm">{c.dept.replace(/_/g," ")}</TableCell>
              <TableCell>
                {isAdmin ? (
                  <select className="rounded-md border px-2 py-1 text-xs" value={c.status}
                    onChange={(e) => upd.mutate({ id: c.id, status: e.target.value, notes: c.notes ?? undefined })}>
                    {CLEARANCE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                ) : <Badge variant="secondary">{c.status}</Badge>}
              </TableCell>
              <TableCell>
                {isAdmin ? (
                  <Input className="h-7 text-xs" defaultValue={c.notes ?? ""}
                    onBlur={(e) => { if (e.target.value !== (c.notes ?? "")) upd.mutate({ id: c.id, status: c.status, notes: e.target.value }); }} />
                ) : <span className="text-xs text-muted-foreground">{c.notes ?? "—"}</span>}
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">{c.cleared_at ? formatDateIST(c.cleared_at) : "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </CardContent></Card>
  );
}

// ---------- Assets ----------
function AssetsTab({ exit_id, assets, isAdmin, onChange }:
  { exit_id: string; assets: ExitAsset[]; isAdmin: boolean; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ asset_type: "LAPTOP", description: "", recovery_rupees: 0 });
  const add = useMutation({
    mutationFn: () => exitApi.assetAdd({
      exit_id, asset_type: form.asset_type, description: form.description,
      recovery_amount_paise: Math.round(form.recovery_rupees * 100),
    }),
    onSuccess: () => { toast.success("Asset added"); setOpen(false); setForm({ asset_type: "LAPTOP", description: "", recovery_rupees: 0 }); onChange(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const rm = useMutation({ mutationFn: (aid: string) => exitApi.assetRemove(aid),
    onSuccess: () => { toast.success("Removed"); onChange(); } });
  const upd = useMutation({ mutationFn: (p: { id: string; patch: any }) => exitApi.assetUpdate(p.id, p.patch),
    onSuccess: () => { onChange(); } });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Asset recovery</CardTitle>
        {isAdmin && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button size="sm"><Plus className="mr-1 h-4 w-4" />Add asset</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Add asset for recovery</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <select className="w-full rounded-md border px-2 py-1.5 text-sm" value={form.asset_type} onChange={(e) => setForm({ ...form, asset_type: e.target.value })}>
                  {ASSET_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <Input placeholder="Description / serial" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                <Input type="number" min={0} placeholder="Recovery amount (₹)" value={form.recovery_rupees} onChange={(e) => setForm({ ...form, recovery_rupees: Number(e.target.value) })} />
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                <Button onClick={() => add.mutate()} disabled={add.isPending}>Add</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </CardHeader>
      <CardContent className="p-0">
        {assets.length === 0 ? (
          <div className="p-6 text-sm text-muted-foreground text-center">No assets tracked.</div>
        ) : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>Type</TableHead><TableHead>Description</TableHead>
              <TableHead className="text-right">Recovery</TableHead><TableHead>Waived</TableHead><TableHead></TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {assets.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="text-sm">{a.asset_type}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{a.description ?? "—"}</TableCell>
                  <TableCell className="text-right font-mono text-sm">{paiseToRupees(a.recovery_amount_paise)}</TableCell>
                  <TableCell>
                    {isAdmin ? (
                      <input type="checkbox" checked={a.waived} onChange={(e) => upd.mutate({ id: a.id, patch: { waived: e.target.checked } })} />
                    ) : (a.waived ? "Yes" : "No")}
                  </TableCell>
                  <TableCell className="text-right">
                    {isAdmin && <Button size="sm" variant="ghost" onClick={() => rm.mutate(a.id)}>Remove</Button>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

// ---------- F&F ----------
function FnfTab(props: {
  fnf: any; lines: any[]; isAdmin: boolean; status: string; eligible: boolean | null;
  onCompute: () => void; computing: boolean;
  onApprove: () => void; approving: boolean;
  onMarkPaid: (ref: string) => void; paying: boolean;
  onRelieve: (dt: string) => void; relieving: boolean;
  onSetElig: (v: boolean, r?: string) => void;
}) {
  const { fnf, lines, isAdmin, status, eligible, onCompute, computing, onApprove, approving, onMarkPaid, paying, onRelieve, relieving, onSetElig } = props;
  const [payRef, setPayRef] = useState("");
  const [relieveDate, setRelieveDate] = useState(new Date().toISOString().slice(0, 10));

  const overrideLine = useMutation({
    mutationFn: (v: { line_id: string; amount_rupees: number }) => exitApi.overrideFnfLine(v.line_id, Math.round(v.amount_rupees * 100)),
    onSuccess: () => toast.success("Line updated"), onError: (e: Error) => toast.error(e.message),
  });

  const earnings = useMemo(() => lines.filter((l) => l.kind === "EARNING"), [lines]);
  const recoveries = useMemo(() => lines.filter((l) => l.kind === "RECOVERY"), [lines]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Full &amp; Final settlement</CardTitle>
        {isAdmin && (fnf?.status !== "APPROVED" && fnf?.status !== "PAID") && (
          <Button size="sm" onClick={onCompute} disabled={computing}>
            {computing ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Calculator className="mr-1 h-4 w-4" />}
            {fnf ? "Recompute" : "Compute F&F"}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {!fnf ? (
          <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground text-center">
            F&amp;F not yet computed. Formula: <b>Daily = Monthly ÷ 30</b>, Earned = Daily × Days worked. Bond, notice pay, advance, and asset recovery are shown separately.
          </div>
        ) : (
          <>
            <div className="grid md:grid-cols-3 gap-3 text-sm">
              <Kv label="Total earnings" value={paiseToRupees(fnf.total_earnings_paise)} tone="emerald" />
              <Kv label="Total recoveries" value={paiseToRupees(fnf.total_recoveries_paise)} tone="rose" />
              <Kv label={fnf.net_paise >= 0 ? "Net payable" : "Net recoverable"} value={paiseToRupees(Math.abs(fnf.net_paise))} tone="slate" strong />
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <LineTable title="Earnings" rows={earnings} isAdmin={isAdmin && fnf.status === "DRAFT"} onOverride={(id, amt) => overrideLine.mutate({ line_id: id, amount_rupees: amt })} />
              <LineTable title="Recoveries" rows={recoveries} isAdmin={isAdmin && fnf.status === "DRAFT"} onOverride={(id, amt) => overrideLine.mutate({ line_id: id, amount_rupees: amt })} />
            </div>

            <div className="rounded-md border p-3 text-xs bg-amber-50 text-amber-900">
              <b>Payment of Wages Act:</b> Earned salary cannot be reduced regardless of exit type. Notice, advance and asset recoveries are enforced separately with their own approvals.
            </div>

            {isAdmin && (
              <div className="flex flex-wrap gap-2 items-end">
                {fnf.status === "DRAFT" && (
                  <Button onClick={onApprove} disabled={approving}>
                    {approving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Approve F&amp;F
                  </Button>
                )}
                {fnf.status === "APPROVED" && (
                  <>
                    <Input className="w-56" placeholder="Payment reference (UTR / voucher)" value={payRef} onChange={(e) => setPayRef(e.target.value)} />
                    <Button onClick={() => onMarkPaid(payRef)} disabled={paying}>Mark as paid</Button>
                  </>
                )}
                {["FNF_APPROVED","PAID"].includes(status) && (
                  <>
                    <Input className="w-44" type="date" value={relieveDate} onChange={(e) => setRelieveDate(e.target.value)} />
                    <Button variant="secondary" onClick={() => onRelieve(relieveDate)} disabled={relieving}>Relieve employee</Button>
                  </>
                )}
              </div>
            )}

            {isAdmin && (
              <div className="rounded-md border p-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">Experience letter eligibility:</span>
                <Badge variant="secondary">{eligible === null ? "Not decided" : eligible ? "Eligible" : "Not eligible"}</Badge>
                <Button size="sm" variant="outline" onClick={() => onSetElig(true, "Approved by HR")}>Mark eligible</Button>
                <Button size="sm" variant="outline" onClick={() => onSetElig(false, "Not eligible per policy")}>Mark not eligible</Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function LineTable({ title, rows, isAdmin, onOverride }:
  { title: string; rows: any[]; isAdmin: boolean; onOverride: (id: string, amt: number) => void }) {
  return (
    <div className="rounded-lg border">
      <div className="px-3 py-2 border-b bg-muted/40 text-sm font-medium">{title}</div>
      {rows.length === 0 ? (
        <div className="p-3 text-xs text-muted-foreground">None.</div>
      ) : (
        <Table>
          <TableBody>
            {rows.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="text-sm">{l.label}</TableCell>
                <TableCell className="text-right font-mono text-sm">
                  {isAdmin && l.code !== "EARNED_SALARY" ? (
                    <Input type="number" defaultValue={(l.amount_paise / 100).toString()}
                      className="h-7 w-28 text-right"
                      onBlur={(e) => { const v = Number(e.target.value); if (Math.round(v * 100) !== l.amount_paise) onOverride(l.id, v); }} />
                  ) : paiseToRupees(l.amount_paise)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

function Kv({ label, value, tone = "slate", strong = false }: { label: string; value: any; tone?: "emerald" | "rose" | "slate"; strong?: boolean }) {
  const cls = { emerald: "bg-emerald-50 border-emerald-200 text-emerald-900",
                rose: "bg-rose-50 border-rose-200 text-rose-900",
                slate: "bg-slate-50 border-slate-200 text-slate-900" }[tone];
  return (
    <div className={`rounded-lg border p-3 ${cls}`}>
      <div className="text-[10px] uppercase tracking-wide opacity-70">{label}</div>
      <div className={`text-lg ${strong ? "font-bold" : "font-semibold"}`}>{value}</div>
    </div>
  );
}

// ---------- Letters ----------
function LettersTab({ exit_id, letters, isAdmin, onChange }:
  { exit_id: string; letters: any[]; isAdmin: boolean; onChange: () => void }) {
  const [kind, setKind] = useState("RESIGNATION_ACCEPT");
  const gen = useMutation({ mutationFn: () => exitApi.generateLetter(exit_id, kind),
    onSuccess: () => { toast.success("Letter generated"); onChange(); }, onError: (e: Error) => toast.error(e.message) });

  const print = (html: string) => {
    const w = window.open("", "_blank"); if (!w) return;
    w.document.write(html); w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Exit letters</CardTitle>
        {isAdmin && (
          <div className="flex gap-2 items-center">
            <select className="rounded-md border px-2 py-1 text-sm" value={kind} onChange={(e) => setKind(e.target.value)}>
              {LETTER_KINDS.map((k) => <option key={k} value={k}>{k.replace(/_/g," ")}</option>)}
            </select>
            <Button size="sm" onClick={() => gen.mutate()} disabled={gen.isPending}>Generate</Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="p-0">
        {letters.length === 0 ? (
          <div className="p-6 text-sm text-muted-foreground text-center">No letters generated yet.</div>
        ) : (
          <Table>
            <TableHeader><TableRow><TableHead>Type</TableHead><TableHead>Version</TableHead><TableHead>Generated</TableHead><TableHead></TableHead></TableRow></TableHeader>
            <TableBody>
              {letters.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="text-sm">{l.letter_kind.replace(/_/g," ")}</TableCell>
                  <TableCell className="text-xs">v{l.version}</TableCell>
                  <TableCell className="text-xs">{formatDateIST(l.generated_at)}</TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" onClick={() => print(l.html_content)}>
                      <Printer className="mr-1 h-3 w-3" /> Print / PDF
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function RejectButton({ onReject, pending }: { onReject: (comments: string) => void; pending: boolean }) {
  const [open, setOpen] = useState(false);
  const [c, setC] = useState("");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="destructive"><XCircle className="mr-1 h-4 w-4" /> Reject</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Reject this stage</DialogTitle></DialogHeader>
        <Textarea value={c} onChange={(e) => setC(e.target.value)} placeholder="Reason for rejection…" />
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="destructive" disabled={pending || !c.trim()} onClick={() => { onReject(c); setOpen(false); }}>Reject</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
