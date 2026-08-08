import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEmployees } from "@/features/employees";
import { useCurrentEmployee } from "@/features/auth";
import { useRequestAdvance } from "@/features/advances/hooks";
import { toast } from "@/hooks/use-toast";
import { paiseToRupees } from "@/lib/format";

interface Props { open: boolean; onOpenChange: (v: boolean) => void; }

export function RequestAdvanceWithPinDialog({ open, onOpenChange }: Props) {
  const empQ = useEmployees({ status: "ACTIVE" });
  const me = useCurrentEmployee();
  useEffect(() => { if (open) me.refetch(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const request = useRequestAdvance();

  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [attesterId, setAttesterId] = useState("");
  const [months, setMonths] = useState("3");

  const monthlySalaryPaise = Math.floor(((me.data as { ctc_paise?: number | null } | undefined)?.ctc_paise ?? 0) / 12);
  const maxAdvancePaise = Math.floor(monthlySalaryPaise / 2);
  const amountPaise = Math.round((Number(amount) || 0) * 100);
  const monthsNum = Math.max(1, Math.min(4, Number(months) || 1));
  const perMonthPaise = amountPaise > 0 ? Math.ceil(amountPaise / monthsNum) : 0;

  const handleSubmit = async () => {
    try {
      if (!amountPaise) throw new Error("Enter a valid amount");
      if (!reason.trim()) throw new Error("Reason is required");
      if (!attesterId) throw new Error("Choose an attester");
      if (maxAdvancePaise > 0 && amountPaise > maxAdvancePaise) {
        throw new Error(`Maximum advance is ${paiseToRupees(maxAdvancePaise)} (50% of monthly salary)`);
      }
      await request.mutateAsync({
        amount_paise: amountPaise, reason: reason.trim(),
        nominee_id: attesterId, repayment_months: monthsNum,
      });

      toast({ title: "Advance requested", description: "Sent for attester approval." });
      onOpenChange(false);
      setAmount(""); setReason(""); setAttesterId(""); setMonths("3");
    } catch (e) {
      toast({ variant: "destructive", title: "Could not submit", description: e instanceof Error ? e.message : "" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request salary advance</DialogTitle>
          <p className="text-sm text-muted-foreground">Max 50% of monthly salary • recovery up to 4 months • one per month.</p>
        </DialogHeader>
        <div className="space-y-3">
          <div className="rounded-md border bg-muted/40 p-3 text-xs space-y-1">
            <div>Monthly salary: <span className="font-medium">{paiseToRupees(monthlySalaryPaise)}</span></div>
            <div>Maximum advance (50%): <span className="font-medium">{paiseToRupees(maxAdvancePaise)}</span></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Amount (₹)</label>
              <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} max={maxAdvancePaise / 100} />
              {amountPaise > maxAdvancePaise && maxAdvancePaise > 0 && (
                <p className="text-xs text-destructive mt-1">Exceeds 50% of monthly salary.</p>
              )}
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Recovery months (1-4)</label>
              <Input type="number" min={1} max={4} value={months} onChange={(e) => setMonths(e.target.value)} />
            </div>
          </div>
          {perMonthPaise > 0 && (
            <p className="text-xs text-muted-foreground">≈ {paiseToRupees(perMonthPaise)} deducted from each month's salary.</p>
          )}
          <div>
            <label className="text-xs font-medium text-muted-foreground">Attester</label>
            <Select value={attesterId} onValueChange={setAttesterId}>
              <SelectTrigger><SelectValue placeholder="Choose attester" /></SelectTrigger>
              <SelectContent className="max-h-[260px]">
                {(empQ.data ?? []).filter((e) => e.id !== me.data?.id).map((e) => (
                  <SelectItem key={e.id} value={e.id}>{e.first_name} {e.last_name} · {e.employee_code}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Reason</label>
            <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={request.isPending}>
            {request.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Submit request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
