import { useState } from "react";
import { Lock, AlertTriangle, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useAbscondPreview, useAbscondLock, useAbscondForfeit } from "@/features/payroll/hooks";
import { paiseToRupees } from "@/lib/format";
const fmtINR = (p: number) => `₹${paiseToRupees(p)}`;

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employeeId: string | null;
}

export function AbscondActionDialog({ open, onOpenChange, employeeId }: Props) {
  const previewQ = useAbscondPreview(open ? employeeId ?? undefined : undefined);
  const lockM = useAbscondLock();
  const forfeitM = useAbscondForfeit();
  const [confirmText, setConfirmText] = useState("");
  const [notes, setNotes] = useState("");

  const emp = previewQ.data?.employee;
  const pending = previewQ.data?.pending_paise ?? 0;
  const isResident = emp?.employment_type === "R";

  const reset = () => { setConfirmText(""); setNotes(""); };
  const close = () => { reset(); onOpenChange(false); };

  const onLock = async () => {
    if (!employeeId) return;
    try {
      await lockM.mutateAsync({ employee_id: employeeId, notes: notes || undefined });
      toast.success("Salary locked. Employee suspended.");
      close();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to lock salary");
    }
  };
  const onForfeit = async () => {
    if (!employeeId) return;
    try {
      await forfeitM.mutateAsync({ employee_id: employeeId, confirm: confirmText, notes: notes || undefined });
      toast.error("Salary forfeited. Employee terminated.");
      close();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to forfeit salary");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) reset(); onOpenChange(v); }}>
      <DialogContent className="sm:max-w-md p-0 overflow-hidden">
        {previewQ.isLoading || !emp ? (
          <div className="flex items-center justify-center p-8 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading employee…
          </div>
        ) : isResident ? (
          <>
            <DialogHeader className="bg-amber-50 px-6 py-4 border-b border-amber-100">
              <DialogTitle className="text-amber-700 flex items-center gap-2">
                <Lock className="h-5 w-5" /> Initiate Salary Lock & Profile Suspension
              </DialogTitle>
              <DialogDescription className="text-amber-700/80">
                {emp.first_name} {emp.last_name} ({emp.employee_code}) — Resident employee
              </DialogDescription>
            </DialogHeader>
            <div className="px-6 py-5 space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
                <div className="text-xs uppercase tracking-wider text-amber-700/80">Pending salary</div>
                <div className="mt-1 flex items-center gap-2 text-2xl font-semibold text-amber-700">
                  <Lock className="h-5 w-5" /> {fmtINR(pending)}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Balance is retained on the employee account and frozen until further review.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lock-notes">Notes (optional)</Label>
                <Textarea id="lock-notes" value={notes} onChange={(e) => setNotes(e.target.value)}
                  placeholder="Reason / context for the lock" rows={3} />
              </div>
            </div>
            <DialogFooter className="px-6 py-4 border-t bg-background">
              <Button variant="outline" onClick={close}>Cancel</Button>
              <Button
                onClick={onLock}
                disabled={lockM.isPending}
                className="bg-amber-500 hover:bg-amber-600 text-white"
              >
                {lockM.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Lock className="mr-2 h-4 w-4" />}
                Lock Salary & Suspend
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader className="bg-red-50 px-6 py-4 border-b border-red-100">
              <DialogTitle className="text-red-700 flex items-center gap-2">
                <AlertTriangle className="h-5 w-5" /> Absconding Protocol: Immediate Forfeit
              </DialogTitle>
              <DialogDescription className="text-red-700/80">
                {emp.first_name} {emp.last_name} ({emp.employee_code}) — Non-Resident employee
              </DialogDescription>
            </DialogHeader>
            <div className="px-6 py-5 space-y-4">
              <div className="rounded-xl border border-red-200 bg-red-50/40 p-4">
                <div className="text-xs uppercase tracking-wider text-red-700/80">Pending salary</div>
                <div className="mt-1 flex items-baseline gap-3">
                  <span className="text-lg line-through text-slate-400">{fmtINR(pending)}</span>
                  <span className="text-3xl font-bold text-red-600">₹0</span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  All pending dues will be zeroed out and the employee terminated.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="forfeit-confirm" className="text-red-700">
                  Type <span className="font-mono font-bold">FORFEIT</span> to confirm
                </Label>
                <Input
                  id="forfeit-confirm"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value.toUpperCase())}
                  placeholder="FORFEIT"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="forfeit-notes">Notes (optional)</Label>
                <Textarea id="forfeit-notes" value={notes} onChange={(e) => setNotes(e.target.value)}
                  placeholder="Reason / context for forfeit" rows={3} />
              </div>
            </div>
            <DialogFooter className="px-6 py-4 border-t bg-background">
              <Button variant="outline" onClick={close}>Cancel</Button>
              <Button
                onClick={onForfeit}
                disabled={confirmText !== "FORFEIT" || forfeitM.isPending}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                {forfeitM.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <AlertTriangle className="mr-2 h-4 w-4" />}
                Forfeit Salary & Terminate
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
