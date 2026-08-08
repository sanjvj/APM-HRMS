import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import {
  usePolicyForMe,
  useApplyLeaveExt,
  useApplyPermission,
} from "@/features/leave";
import { useCurrentEmployee } from "@/features/auth";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

type LeaveTypeKey =
  | "WEEK_OFF"
  | "SICK"
  | "FESTIVAL"
  | "CREDIT_27"
  | "PERMISSION"
  | "HOME_LEAVE"
  | "FLEX_OFF"
  | "DIWALI"
  | "UNPAID";

const TYPE_META: Record<LeaveTypeKey, { label: string; blurb: string; approver: string }> = {
  WEEK_OFF: { label: "Week-Off", blurb: "1 per 6 days worked, max 4/month. Mon–Fri only.", approver: "Manager" },
  SICK: { label: "Sick Leave", blurb: "Up to 3 consecutive days. Not in probation.", approver: "Manager" },
  FESTIVAL: { label: "Festival Leave", blurb: "Auto-approved for your religion's festivals.", approver: "Auto" },
  CREDIT_27: { label: "27th-Day Credit", blurb: "Earned by working on the 27th. Use next month.", approver: "Manager" },
  PERMISSION: { label: "Permission (early exit)", blurb: "Compensate same month. >2h auto half-day LOP.", approver: "Manager" },
  HOME_LEAVE: { label: "Home Leave", blurb: "NR only. After 180 / 300 worked-day milestones.", approver: "Manager + HR" },
  FLEX_OFF: { label: "Flex Day Off", blurb: "Self-plan; must hit 23 days/month for full pay.", approver: "Manager" },
  DIWALI: { label: "Diwali Holiday", blurb: "Only paid public holiday. Bonus needs presence.", approver: "HR" },
  UNPAID: { label: "Unpaid (LOP)", blurb: "Loss of pay — always available as fallback.", approver: "Manager" },
};

export function ApplyLeaveDialog({ open, onOpenChange }: Props) {
  const empQ = useCurrentEmployee();
  const employeeId = empQ.data?.id;
  const policyQ = usePolicyForMe();
  const applyMut = useApplyLeaveExt();
  const permMut = useApplyPermission();

  const [step, setStep] = useState(1);
  const [leaveType, setLeaveType] = useState<LeaveTypeKey | "">("");
  const [start, setStart] = useState(todayISO());
  const [end, setEnd] = useState(todayISO());
  const [reason, setReason] = useState("");
  const [festivalId, setFestivalId] = useState("");
  const [exitTime, setExitTime] = useState("17:00");
  const [hours, setHours] = useState("1");
  const [compDate, setCompDate] = useState("");

  function reset() {
    setStep(1);
    setLeaveType("");
    setStart(todayISO());
    setEnd(todayISO());
    setReason("");
    setFestivalId("");
    setExitTime("17:00");
    setHours("1");
    setCompDate("");
  }
  useEffect(() => { if (!open) reset(); }, [open]);

  const policy = policyQ.data;
  const allowed = useMemo(
    () => (policy?.allowed_leave_types ?? []) as LeaveTypeKey[],
    [policy?.allowed_leave_types],
  );

  const days = useMemo(() => {
    if (!start || !end || end < start) return 0;
    const s = new Date(`${start}T00:00:00Z`).getTime();
    const e = new Date(`${end}T00:00:00Z`).getTime();
    return Math.round((e - s) / 86400000) + 1;
  }, [start, end]);

  // ----- Conflict checks (live) -----
  const warnings: { tone: "red" | "yellow" | "green"; msg: string }[] = [];
  if (leaveType === "WEEK_OFF") {
    const dow = new Date(`${start}T00:00:00Z`).getUTCDay();
    if (dow === 0 || dow === 6) warnings.push({ tone: "red", msg: "Weekends are always LOP, even with balance." });
    const bal = policy?.balances.weekoff_this_month ?? 0;
    if (days > bal) warnings.push({ tone: "red", msg: `Insufficient balance: ${bal} this month.` });
  }
  if (leaveType === "SICK" && days > 3) warnings.push({ tone: "red", msg: "Sick leave capped at 3 consecutive days." });
  if (leaveType === "SICK" && policy?.in_probation) warnings.push({ tone: "red", msg: "Sick leave unavailable during probation." });
  if (leaveType === "CREDIT_27" && !policy?.balances.has_credit_27) {
    warnings.push({ tone: "red", msg: "No 27th-day credit available for this month." });
  }
  if (leaveType === "FLEX_OFF") {
    const worked = policy?.balances.worked_days_this_month ?? 0;
    if (worked - days < 23) warnings.push({ tone: "yellow", msg: `Worked: ${worked}. Taking this off may drop you below 23 → LOP risk.` });
  }
  if (leaveType === "HOME_LEAVE" && days > 60) warnings.push({ tone: "yellow", msg: "Days beyond entitlement + grace are Unapproved and delay appraisal." });

  const blocked = warnings.some((w) => w.tone === "red");

  // ----- Submit -----
  async function submit() {
    if (!leaveType) return;
    try {
      if (leaveType === "PERMISSION") {
        const res = await permMut.mutateAsync({
          request_date: start,
          exit_time: exitTime,
          hours: Number(hours),
          planned_comp_date: compDate || null,
          reason: reason || undefined,
        });
        toast({
          title: "Permission submitted",
          description: (res as { autoConverted?: boolean }).autoConverted
            ? "Exceeded 2h same day — auto half-day LOP applied."
            : "Pending manager approval.",
        });
      } else {
        const festivalName = leaveType === "FESTIVAL"
          ? policy?.festivals.find((f) => f.id === festivalId)?.name
          : undefined;
        await applyMut.mutateAsync({
          leave_type: leaveType as never,
          start_date: start,
          end_date: end,
          reason: reason || undefined,
          ...(festivalName ? { festival_name: festivalName } : {}),
        });
        toast({
          title: leaveType === "FESTIVAL" ? "Festival leave auto-approved" : "Leave applied",
          description: `${TYPE_META[leaveType].label} — ${days} day(s)`,
        });
      }
      onOpenChange(false);
    } catch (err) {
      toast({ title: "Couldn't submit", description: (err as Error).message, variant: "destructive" });
    }
  }

  // ----- Render helpers -----
  const stepCount = 4;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Apply for leave</DialogTitle>
          <DialogDescription>Step {step} of {stepCount}</DialogDescription>
        </DialogHeader>

        {policyQ.isLoading && <div className="flex items-center gap-2 py-6"><Loader2 className="h-4 w-4 animate-spin" /> Loading your policy…</div>}

        {policy && (
          <>
            {/* Step 1: identity */}
            {step === 1 && (
              <div className="space-y-4">
                <Card>
                  <CardContent className="p-4 space-y-2">
                    <div className="text-xs text-muted-foreground">You are</div>
                    <div className="text-base font-semibold">
                      {policy.segment === "OPERATIONS" ? "Operations" : "Corporate"} — {policy.employment_type === "R" ? "Resident" : "Non-Resident"} ({policy.policy_type})
                    </div>
                    <div className="text-xs flex flex-wrap gap-2 pt-2">
                      <Badge variant="outline">Religion: {policy.religion ?? "Not set"}</Badge>
                      {policy.in_probation && <Badge variant="destructive">In probation</Badge>}
                      {policy.probation_end_date && (
                        <Badge variant="outline">Probation ends {policy.probation_end_date}</Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
                <div className="grid grid-cols-2 gap-3">
                  <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">Week-off (this month)</div><div className="text-lg font-semibold">{policy.balances.weekoff_this_month}</div></CardContent></Card>
                  <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">27th-day credit</div><div className="text-lg font-semibold">{policy.balances.has_credit_27 ? "Available" : "—"}</div></CardContent></Card>
                  <Card className="col-span-2"><CardContent className="p-3"><div className="text-xs text-muted-foreground">Worked this month</div><div className="text-lg font-semibold">{policy.balances.worked_days_this_month} days</div></CardContent></Card>
                </div>
                {!policy.religion && (
                  <div className="rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200 px-3 py-2 text-xs">
                    Set your religion in profile to enable festival leave.
                  </div>
                )}
              </div>
            )}

            {/* Step 2: pick type */}
            {step === 2 && (
              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {allowed.map((t) => {
                  const meta = TYPE_META[t];
                  if (!meta) return null;
                  const isSel = leaveType === t;
                  return (
                    <button
                      type="button"
                      key={t}
                      onClick={() => setLeaveType(t)}
                      className={`w-full text-left rounded-md border px-3 py-3 transition ${isSel ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"}`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="font-medium">{meta.label}</div>
                        <Badge variant="outline" className="text-[10px]">→ {meta.approver}</Badge>
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">{meta.blurb}</div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Step 3: type-specific fields */}
            {step === 3 && leaveType && (
              <div className="space-y-4">
                {leaveType === "PERMISSION" ? (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label>Date</Label>
                        <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Exit time</Label>
                        <Input type="time" value={exitTime} onChange={(e) => setExitTime(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Hours</Label>
                        <Input type="number" min="0.25" step="0.25" max="8" value={hours} onChange={(e) => setHours(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Plan to compensate by</Label>
                        <Input type="date" value={compDate} onChange={(e) => setCompDate(e.target.value)} />
                      </div>
                    </div>
                    {Number(hours) > 2 && (
                      <div className="rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200 px-3 py-2 text-xs">
                        More than 2 hours — this will auto-convert to half-day LOP.
                      </div>
                    )}
                  </>
                ) : leaveType === "FESTIVAL" ? (
                  <>
                    <div className="space-y-1.5">
                      <Label>Festival</Label>
                      <Select value={festivalId} onValueChange={(v) => {
                        setFestivalId(v);
                        const f = policy.festivals.find((x) => x.id === v);
                        if (f) { setStart(f.festival_date); setEnd(f.festival_date); }
                      }}>
                        <SelectTrigger><SelectValue placeholder="Pick a festival" /></SelectTrigger>
                        <SelectContent>
                          {policy.festivals.map((f) => (
                            <SelectItem key={f.id} value={f.id}>{f.name} — {f.festival_date}</SelectItem>
                          ))}
                          {policy.festivals.length === 0 && (
                            <div className="px-3 py-2 text-xs text-muted-foreground">No upcoming festivals for your religion.</div>
                          )}
                        </SelectContent>
                      </Select>
                      <div className="text-xs text-muted-foreground">Religion (from profile): <span className="font-medium">{policy.religion ?? "—"}</span></div>
                    </div>
                  </>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>From</Label>
                      <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>To</Label>
                      <Input type="date" min={start} value={end} onChange={(e) => setEnd(e.target.value)} />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label>Reason {leaveType === "SICK" && <span className="text-destructive">*</span>}</Label>
                  <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={1000} />
                </div>

                {warnings.length > 0 && (
                  <div className="space-y-1.5">
                    {warnings.map((w, i) => (
                      <div key={i} className={`rounded-md border px-3 py-2 text-xs ${
                        w.tone === "red" ? "border-destructive/40 bg-destructive/10 text-destructive-foreground"
                        : w.tone === "yellow" ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
                        : "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                      }`}>{w.msg}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Step 4: confirmation */}
            {step === 4 && leaveType && (
              <div className="space-y-3">
                <Card><CardContent className="p-4 space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">Type</span><span className="font-medium">{TYPE_META[leaveType].label}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Date(s)</span><span className="font-medium">{leaveType === "PERMISSION" ? `${start} @ ${exitTime} (${hours}h)` : start === end ? start : `${start} → ${end}`}</span></div>
                  {leaveType !== "PERMISSION" && <div className="flex justify-between"><span className="text-muted-foreground">Days</span><span className="font-medium">{days}</span></div>}
                  <div className="flex justify-between"><span className="text-muted-foreground">Approver</span><span className="font-medium">{TYPE_META[leaveType].approver}</span></div>
                </CardContent></Card>
                {warnings.length > 0 && warnings.map((w, i) => (
                  <div key={i} className={`rounded-md border px-3 py-2 text-xs ${
                    w.tone === "red" ? "border-destructive/40 bg-destructive/10"
                    : "border-amber-500/40 bg-amber-500/10"
                  }`}>{w.msg}</div>
                ))}
              </div>
            )}
          </>
        )}

        <DialogFooter className="flex-row justify-between sm:justify-between">
          <Button variant="outline" disabled={step === 1} onClick={() => setStep((s) => Math.max(1, s - 1))}>
            <ArrowLeft className="mr-1 h-4 w-4" /> Back
          </Button>
          {step < 4 ? (
            <Button
              onClick={() => setStep((s) => s + 1)}
              disabled={
                !employeeId ||
                (step === 2 && !leaveType) ||
                (step === 3 && blocked)
              }
            >
              Next <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          ) : (
            <Button onClick={submit} disabled={applyMut.isPending || permMut.isPending || blocked}>
              {(applyMut.isPending || permMut.isPending) ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
              Submit
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
