import { useEffect, useMemo, useState } from "react";
import { Loader2, Plus, IndianRupee, ShieldAlert, Check, X, CheckCircle2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AsyncBoundary } from "@/components/common/AsyncBoundary";
import { toast } from "@/hooks/use-toast";
import {
  useAdvances, useCancelAdvance, useRequestAdvance,
  useAttestAdvance, useApproveAdvance, useRejectAdvance,
} from "@/features/advances";
import { useEmployees } from "@/features/employees";
import { useModulePermissions, useCurrentEmployee } from "@/features/auth";
import { paiseToRupees, formatDateIST } from "@/lib/format";
import type { SalaryAdvance, AdvanceStatus } from "@/api/advances";
import { cn } from "@/lib/utils";

const STATUS_TONE: Record<AdvanceStatus, string> = {
  pending_nominee: "bg-amber-500/15 text-amber-700 border-amber-200",
  pending_hr: "bg-blue-500/15 text-blue-700 border-blue-200",
  approved: "bg-emerald-500/15 text-emerald-700 border-emerald-200",
  rejected: "bg-destructive/15 text-destructive border-destructive/30",
  repaid: "bg-muted text-muted-foreground border-muted-foreground/20",
};

const STATUS_LABEL: Record<AdvanceStatus, string> = {
  pending_nominee: "Pending Nominee",
  pending_hr: "Pending HR",
  approved: "Approved / Disbursed",
  rejected: "Rejected",
  repaid: "Repaid",
};

/** Visual step tracker: Submitted → Nominee Signed → HR Approved → Disbursed */
function StatusTracker({ row }: { row: SalaryAdvance }) {
  const steps = [
    { key: "submitted", label: "Submitted", done: true },
    { key: "nominee", label: "Nominee Signed", done: row.status !== "pending_nominee" && row.status !== "rejected" || Boolean(row.attester_approved_at) },
    { key: "hr", label: "HR Approved", done: ["approved", "repaid"].includes(row.status) },
    { key: "disbursed", label: "Disbursed", done: Boolean(row.disbursed_at) || ["approved", "repaid"].includes(row.status) },
  ];
  const isRejected = row.status === "rejected";
  return (
    <div className="flex items-center gap-1.5 text-[11px]">
      {steps.map((s, i) => (
        <div key={s.key} className="flex items-center gap-1.5">
          <div className={cn(
            "flex h-5 w-5 items-center justify-center rounded-full border",
            isRejected ? "border-destructive/30 bg-destructive/10 text-destructive" :
              s.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-muted-foreground/30 bg-muted text-muted-foreground",
          )}>
            {isRejected ? <X className="h-3 w-3" /> : s.done ? <Check className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
          </div>
          <span className={cn("hidden sm:inline", s.done && !isRejected ? "font-medium" : "text-muted-foreground")}>{s.label}</span>
          {i < steps.length - 1 && <div className={cn("h-px w-4 sm:w-6", s.done && !isRejected ? "bg-emerald-500" : "bg-muted-foreground/20")} />}
        </div>
      ))}
    </div>
  );
}

export default function AdvancesPage() {
  const { roles } = useModulePermissions("payroll");
  const isHR = roles.includes("MD") || roles.includes("HR");
  const isMD = roles.includes("MD");
  const me = useCurrentEmployee();
  useEffect(() => { me.refetch(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const mineQ = useAdvances({ tab: "mine" });
  const nomineeQ = useAdvances({ tab: "nominee" });
  const hrQ = useAdvances({ tab: "hr_queue" });
  const allQ = useAdvances({ tab: "all_md" });

  const empQ = useEmployees({ status: "ACTIVE" });
  const request = useRequestAdvance();
  const nomineeDecision = useAttestAdvance();
  const hrApprove = useApproveAdvance();
  const hrReject = useRejectAdvance();
  const cancel = useCancelAdvance();

  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [nomineeId, setNomineeId] = useState("");
  const [months, setMonths] = useState("3");

  const monthlySalaryPaise = Math.floor(((me.data as { ctc_paise?: number | null } | undefined)?.ctc_paise ?? 0) / 12);
  const maxAdvancePaise = Math.floor(monthlySalaryPaise / 2);
  const amountPaise = Math.round(Number(amount) * 100);
  const monthsNum = Math.max(1, Math.min(4, Number(months) || 1));
  const perMonthPaise = amountPaise > 0 ? Math.ceil(amountPaise / monthsNum) : 0;

  const handleSubmit = async () => {
    try {
      if (!amountPaise) throw new Error("Enter a valid amount");
      if (!reason.trim() || reason.trim().length < 3) throw new Error("Please add a reason");
      if (!nomineeId) throw new Error("Choose a nominee (guarantor)");
      if (maxAdvancePaise > 0 && amountPaise > maxAdvancePaise) {
        throw new Error(`Maximum advance is ${paiseToRupees(maxAdvancePaise)} (50% of monthly salary)`);
      }
      await request.mutateAsync({
        amount_paise: amountPaise,
        reason: reason.trim(),
        nominee_id: nomineeId,
        repayment_months: monthsNum,
      });
      toast({ title: "Advance requested", description: "Sent to your nominee for approval." });
      setOpen(false); setAmount(""); setReason(""); setNomineeId(""); setMonths("3");
    } catch (e) {
      toast({ variant: "destructive", title: "Couldn't submit", description: e instanceof Error ? e.message : "" });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 page-title">
            <IndianRupee className="h-6 w-6 text-primary" /> Salary Advances
          </h1>
          <p className="text-sm text-muted-foreground">Employee → Nominee (guarantor) → HR. No manager approvals.</p>
        </div>
        <Button onClick={() => setOpen(true)} className="gap-1"><Plus className="h-4 w-4" /> New Request</Button>
      </div>

      <Tabs defaultValue="mine" className="space-y-4">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="mine">My Advances</TabsTrigger>
          <TabsTrigger value="nominee">Nominee Requests</TabsTrigger>
          {isHR && <TabsTrigger value="hr">HR Sanction Queue</TabsTrigger>}
          {isMD && <TabsTrigger value="all">Master Override</TabsTrigger>}
        </TabsList>

        {/* ---------------- MY ADVANCES ---------------- */}
        <TabsContent value="mine">
          <Card>
            <CardHeader><CardTitle>My advances</CardTitle></CardHeader>
            <CardContent>
              <AsyncBoundary isLoading={mineQ.isLoading} isError={mineQ.isError} error={mineQ.error}
                data={mineQ.data} isEmpty={(d) => !d?.length}
                emptyFallback={<div className="p-6 text-center text-sm text-muted-foreground">You haven't requested any advance yet.</div>}>
                {(rows) => (
                  <div className="space-y-3">
                    {rows.map((a) => (
                      <div key={a.id} className="rounded-xl border p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-base font-semibold">{paiseToRupees(a.amount_paise)}</div>
                            <div className="text-xs text-muted-foreground">
                              {formatDateIST(a.created_at)} · Recovery {a.recovery_months || a.repayment_months} months
                              {a.nominee && <> · Nominee: {a.nominee.first_name} {a.nominee.last_name}</>}
                            </div>
                          </div>
                          <Badge variant="outline" className={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge>
                        </div>
                        <StatusTracker row={a} />
                        {a.reason && <div className="text-xs text-muted-foreground">"{a.reason}"</div>}
                        {a.status === "rejected" && a.rejected_reason && (
                          <div className="text-xs text-destructive">Reason: {a.rejected_reason}</div>
                        )}
                        {a.status === "pending_nominee" && (
                          <Button size="sm" variant="ghost" className="text-destructive"
                            onClick={() => cancel.mutate(a.id)} disabled={cancel.isPending}>
                            Cancel request
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </AsyncBoundary>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ---------------- NOMINEE QUEUE ---------------- */}
        <TabsContent value="nominee">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><ShieldAlert className="h-4 w-4 text-amber-600" /> Requests where you are the guarantor</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="mb-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <strong>Liability disclaimer:</strong> If you approve, you become the guarantor. If the requester leaves before full repayment, the balance may be deducted from your salary.
              </div>
              <AsyncBoundary isLoading={nomineeQ.isLoading} isError={nomineeQ.isError} error={nomineeQ.error}
                data={nomineeQ.data} isEmpty={(d) => !d?.length}
                emptyFallback={<div className="p-6 text-center text-sm text-muted-foreground">No one has nominated you.</div>}>
                {(rows) => (
                  <div className="space-y-3">
                    {rows.map((a) => (
                      <div key={a.id} className="rounded-xl border p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-semibold">
                              {a.employees?.first_name} {a.employees?.last_name} · {a.employees?.employee_code}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {paiseToRupees(a.amount_paise)} over {a.recovery_months || a.repayment_months} months · {formatDateIST(a.created_at)}
                            </div>
                          </div>
                          <Badge variant="outline" className={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge>
                        </div>
                        {a.reason && <div className="text-xs text-muted-foreground">"{a.reason}"</div>}
                        {a.status === "pending_nominee" && (
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => nomineeDecision.mutate({ id: a.id, approve: true })} disabled={nomineeDecision.isPending}>
                              <Check className="h-3.5 w-3.5 mr-1" /> Approve
                            </Button>
                            <Button size="sm" variant="ghost"
                              onClick={() => nomineeDecision.mutate({ id: a.id, approve: false, reason: "Declined by nominee" })}
                              disabled={nomineeDecision.isPending}>
                              <X className="h-3.5 w-3.5 mr-1" /> Reject
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </AsyncBoundary>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ---------------- HR SANCTION QUEUE ---------------- */}
        {isHR && (
          <TabsContent value="hr">
            <Card>
              <CardHeader><CardTitle>HR Sanction Queue</CardTitle></CardHeader>
              <CardContent>
                <AsyncBoundary isLoading={hrQ.isLoading} isError={hrQ.isError} error={hrQ.error}
                  data={hrQ.data} isEmpty={(d) => !d?.length}
                  emptyFallback={<div className="p-6 text-center text-sm text-muted-foreground">Nothing awaiting HR sanction.</div>}>
                  {(rows) => (
                    <Table>
                      <TableHeader><TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Nominee</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead>Months</TableHead>
                        <TableHead>Reason</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow></TableHeader>
                      <TableBody>
                        {rows.map((a) => (
                          <TableRow key={a.id}>
                            <TableCell>
                              <div className="font-medium text-sm">{a.employees?.first_name} {a.employees?.last_name}</div>
                              <div className="text-xs text-muted-foreground">{a.employees?.employee_code}</div>
                            </TableCell>
                            <TableCell className="text-xs">{a.nominee ? `${a.nominee.first_name} ${a.nominee.last_name}` : "—"}</TableCell>
                            <TableCell className="text-right">{paiseToRupees(a.amount_paise)}</TableCell>
                            <TableCell>{a.recovery_months || a.repayment_months}</TableCell>
                            <TableCell className="max-w-[240px] truncate text-xs text-muted-foreground">{a.reason}</TableCell>
                            <TableCell className="space-x-1 text-right">
                              <Button size="sm" onClick={() => hrApprove.mutate(a.id)} disabled={hrApprove.isPending}>
                                <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Sanction
                              </Button>
                              <Button size="sm" variant="ghost" className="text-destructive"
                                onClick={() => hrReject.mutate({ id: a.id, reason: "Rejected by HR" })} disabled={hrReject.isPending}>
                                Reject
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </AsyncBoundary>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* ---------------- MD MASTER OVERRIDE ---------------- */}
        {isMD && (
          <TabsContent value="all">
            <Card>
              <CardHeader><CardTitle>Master Override — All advances</CardTitle></CardHeader>
              <CardContent className="p-0">
                <AsyncBoundary isLoading={allQ.isLoading} isError={allQ.isError} error={allQ.error}
                  data={allQ.data} isEmpty={(d) => !d?.length}
                  emptyFallback={<div className="p-6 text-center text-sm text-muted-foreground">No advances on record.</div>}>
                  {(rows) => (
                    <Table>
                      <TableHeader><TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Nominee</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead className="text-right">Recovered</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Created</TableHead>
                      </TableRow></TableHeader>
                      <TableBody>
                        {rows.map((a) => (
                          <TableRow key={a.id}>
                            <TableCell>
                              <div className="text-sm font-medium">{a.employees?.first_name} {a.employees?.last_name}</div>
                              <div className="text-xs text-muted-foreground">{a.employees?.employee_code}</div>
                            </TableCell>
                            <TableCell className="text-xs">{a.nominee ? `${a.nominee.first_name} ${a.nominee.last_name}` : "—"}</TableCell>
                            <TableCell className="text-right">{paiseToRupees(a.amount_paise)}</TableCell>
                            <TableCell className="text-right text-xs">{paiseToRupees(a.recovered_paise)} / {paiseToRupees(a.amount_paise)}</TableCell>
                            <TableCell><Badge variant="outline" className={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge></TableCell>
                            <TableCell className="text-xs text-muted-foreground">{formatDateIST(a.created_at)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </AsyncBoundary>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      {/* ---------------- REQUEST DIALOG ---------------- */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Request salary advance</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="rounded-md border bg-muted/40 p-3 text-xs space-y-1">
              <div>Monthly salary: <span className="font-medium">{paiseToRupees(monthlySalaryPaise)}</span></div>
              <div>Max advance (50%): <span className="font-medium">{paiseToRupees(maxAdvancePaise)}</span></div>
              <div className="text-muted-foreground">One active advance at a time · recovery up to 4 months</div>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Amount (₹)</label>
              <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} max={maxAdvancePaise / 100} />
              {amountPaise > maxAdvancePaise && (
                <p className="text-xs text-destructive mt-1">Exceeds 50% of monthly salary.</p>
              )}
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Repayment months (1–4)</label>
              <Input type="number" min="1" max="4" value={months} onChange={(e) => setMonths(e.target.value)} />
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Select Nominee (Guarantor)</label>
              <Select value={nomineeId} onValueChange={setNomineeId}>
                <SelectTrigger><SelectValue placeholder="Pick a colleague to co-sign" /></SelectTrigger>
                <SelectContent className="max-h-[260px]">
                  {(empQ.data ?? []).filter((e) => e.id !== me.data?.id).map((e) => (
                    <SelectItem key={e.id} value={e.id}>{e.first_name} {e.last_name} · {e.employee_code}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Reason</label>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
            </div>

            {/* Real-time repayment preview */}
            {perMonthPaise > 0 && (
              <div className="rounded-lg border-2 border-primary/30 bg-primary/5 p-3">
                <div className="text-xs font-semibold text-primary uppercase tracking-wide mb-1">Repayment Schedule</div>
                <div className="text-sm">
                  Your monthly take-home will reduce by{" "}
                  <span className="font-bold">{paiseToRupees(perMonthPaise)}</span>{" "}
                  for <span className="font-bold">{monthsNum}</span> {monthsNum === 1 ? "month" : "months"}.
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button onClick={handleSubmit} disabled={request.isPending}>
              {request.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Submit request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
