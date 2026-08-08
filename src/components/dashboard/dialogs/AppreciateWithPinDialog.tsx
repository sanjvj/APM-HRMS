import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEmployees } from "@/features/employees";
import { leaderboardApi } from "@/api/leaderboard";
import { toast } from "@/hooks/use-toast";
import { PinGateDialog } from "./PinGateDialog";

interface Props { open: boolean; onOpenChange: (v: boolean) => void; }

export function AppreciateWithPinDialog({ open, onOpenChange }: Props) {
  const empQ = useEmployees({ status: "ACTIVE" });
  const qc = useQueryClient();
  const nominate = useMutation({
    mutationFn: (input: { employee_id: string; reason: string }) =>
      leaderboardApi.nominateAppreciation({ ...input, category: "APPRECIATION" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["leaderboard"] }),
  });

  const [employeeId, setEmployeeId] = useState("");
  const [reason, setReason] = useState("");

  const handleConfirm = async () => {
    if (!employeeId) throw new Error("Pick an employee");
    if (!reason.trim()) throw new Error("Reason is required");
    await nominate.mutateAsync({ employee_id: employeeId, reason: reason.trim() });
    toast({ title: "Appreciation submitted", description: "Sent for approval." });
    setEmployeeId(""); setReason("");
  };

  return (
    <PinGateDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Appreciate an employee"
      description="Nominate someone for a good-job point — PIN-gated for testing."
      submitLabel="Send appreciation"
      onConfirm={handleConfirm}
    >
      <div className="space-y-1.5">
        <Label>Employee</Label>
        <Select value={employeeId} onValueChange={setEmployeeId}>
          <SelectTrigger><SelectValue placeholder="Choose employee" /></SelectTrigger>
          <SelectContent>
            {(empQ.data ?? []).slice(0, 100).map((e) => (
              <SelectItem key={e.id} value={e.id}>
                {e.first_name} {e.last_name} · {e.employee_code}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="apr-reason">Reason</Label>
        <Textarea id="apr-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)}
          placeholder="What did they do that deserves recognition?" />
      </div>
    </PinGateDialog>
  );
}
