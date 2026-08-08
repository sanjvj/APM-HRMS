import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@/lib/router-compat";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { DoorOpen, ArrowRight, Loader2, XCircle, CheckCircle2, AlertTriangle } from "lucide-react";
import { exitApi, type ExitType } from "@/api/exit";
import { toast } from "sonner";
import { formatDateIST } from "@/lib/format";
import ResignationTracker from "./ResignationTracker";

const TYPE_OPTIONS: { value: ExitType; label: string }[] = [
  { value: "RESIGNATION", label: "Voluntary Resignation" },
  { value: "PROBATION_RESIGN", label: "Resignation during Probation" },
  { value: "RETIREMENT", label: "Retirement" },
  { value: "MUTUAL", label: "Mutual Separation" },
  { value: "CONTRACT_END", label: "Contract Completion" },
  { value: "MEDICAL", label: "Medical Separation" },
];

const STAGE_LABEL: Record<string, string> = {
  DRAFT: "Draft", PENDING_MANAGER: "Manager approval", PENDING_DEPT_HEAD: "Dept head",
  PENDING_HR: "HR review", PENDING_PAYROLL: "Payroll review", PENDING_FINANCE: "Finance review",
  PENDING_FINAL: "Final approval", CLEARANCE: "Clearance in progress",
  FNF_READY: "F&F ready", FNF_APPROVED: "F&F approved", PAID: "Paid",
  RELIEVED: "Relieved", REJECTED: "Rejected", WITHDRAWN: "Withdrawn",
};

function statusBadge(s: string) {
  const good = ["FNF_APPROVED", "PAID", "RELIEVED"];
  const bad = ["REJECTED", "WITHDRAWN"];
  const cls = good.includes(s) ? "bg-emerald-100 text-emerald-800"
    : bad.includes(s) ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800";
  return <Badge className={cls + " hover:" + cls}>{STAGE_LABEL[s] ?? s}</Badge>;
}


export default function MyExitPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["my-exit"], queryFn: () => exitApi.myExit() });
  const exitId = q.data?.id;
  const detail = useQuery({
    queryKey: ["exit-detail", exitId],
    queryFn: () => exitApi.detail(exitId!),
    enabled: !!exitId,
  });
  const checklist = useQuery({
    queryKey: ["exit-checklist", exitId],
    queryFn: () => exitApi.checklistList(exitId!),
    enabled: !!exitId,
  });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ exit_type: "RESIGNATION" as ExitType, requested_lwd: "", reason: "", remarks: "" });

  const initiate = useMutation({
    mutationFn: () => exitApi.initiate(form),
    onSuccess: () => { toast.success("Exit request created — submit for approval"); qc.invalidateQueries({ queryKey: ["my-exit"] }); setOpen(false); },
    onError: (e: Error) => toast.error(e.message),
  });

  const submit = useMutation({
    mutationFn: (id: string) => exitApi.submit(id),
    onSuccess: () => { toast.success("Submitted for approval"); qc.invalidateQueries({ queryKey: ["my-exit"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const withdraw = useMutation({
    mutationFn: (id: string) => exitApi.withdraw(id),
    onSuccess: () => { toast.success("Withdrawn"); qc.invalidateQueries({ queryKey: ["my-exit"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (q.isLoading) return <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>;
  const er = q.data;

  if (!er) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><DoorOpen className="h-5 w-5" /> Initiate exit</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
            You currently have no active exit request. If you wish to separate from the organisation, please initiate below.
            Earned salary is protected under the Payment of Wages Act and will always be paid; only approved recoveries (advances, notice pay, asset damages) are adjusted separately.
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button>Initiate exit request</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Initiate exit</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium">Exit type</label>
                  <Select value={form.exit_type} onValueChange={(v) => setForm({ ...form, exit_type: v as ExitType })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{TYPE_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-medium">Requested last working day</label>
                  <Input type="date" value={form.requested_lwd} onChange={(e) => setForm({ ...form, requested_lwd: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-medium">Reason</label>
                  <Textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-medium">Remarks (optional)</label>
                  <Textarea value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
                </div>
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                <Button onClick={() => initiate.mutate()} disabled={initiate.isPending}>
                  {initiate.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Create draft
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">Exit request {statusBadge(er.status)}</CardTitle>
              <p className="text-xs text-muted-foreground mt-1">Created {formatDateIST(er.created_at)} · Type: {(er.exit_type ?? "—").replace(/_/g," ")}</p>
            </div>
            <div className="text-right text-xs text-muted-foreground">
              <div>Notice required: <b>{er.notice_days_required}d</b></div>
              <div>Notice served: <b>{er.notice_days_served}d</b></div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <ResignationTracker
            exit={er as any}
            gate1ApproverName={(detail.data as any)?.exit?.gate1_approver?.first_name ? `${(detail.data as any).exit.gate1_approver.first_name} ${(detail.data as any).exit.gate1_approver.last_name ?? ""}`.trim() : null}
            checklist={checklist.data ?? []}
            fnfStatus={(detail.data as any)?.fnf?.status ?? null}
            letterIssuedAt={((detail.data as any)?.letters ?? []).find((l: any) => l.letter_kind === "EXPERIENCE")?.generated_at ?? null}
          />
          {er.experience_letter_blocked_reason && (
            <div className="rounded-md border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 mt-0.5" />
              <div><b>Experience letter blocked:</b> {er.experience_letter_blocked_reason}</div>
            </div>
          )}
          {er.reason && <div><div className="text-xs text-muted-foreground">Reason</div><div className="text-sm">{er.reason}</div></div>}
          <div className="flex gap-2 flex-wrap">
            {er.status === "DRAFT" && (
              <>
                <Button onClick={() => submit.mutate(er.id)} disabled={submit.isPending}>
                  {submit.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Submit for approval <ArrowRight className="ml-1 h-4 w-4" />
                </Button>
                <Button variant="destructive" onClick={() => withdraw.mutate(er.id)}><XCircle className="mr-1 h-4 w-4" /> Discard</Button>
              </>
            )}
            {["PENDING_MANAGER","PENDING_HR","PENDING_DEPT_HEAD"].includes(er.status) && (
              <Button variant="outline" onClick={() => withdraw.mutate(er.id)}>Withdraw request</Button>
            )}
            <Button asChild variant="secondary"><Link to={`/exit/detail/${er.id}`}>View full detail</Link></Button>
          </div>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">
        <CheckCircle2 className="inline h-3 w-3 mr-1 text-emerald-600" />
        Your earned wages are always payable. Bond release, asset returns and advance recovery are handled independently in the F&amp;F.
      </p>
    </div>
  );
}

