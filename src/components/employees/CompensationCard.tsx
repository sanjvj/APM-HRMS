import { useState } from "react";
import { Loader2, IndianRupee } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { useUpdateEmployee } from "@/features/employees";
import { paiseToRupees } from "@/lib/format";

interface Props {
  employeeId: string;
  ctcPaise: number | null;
  canManage: boolean;
}

export function CompensationCard({ employeeId, ctcPaise, canManage }: Props) {
  const updateMut = useUpdateEmployee(employeeId);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState<string>(ctcPaise ? String(ctcPaise / 100) : "");

  const save = async () => {
    if (value && !/^\d+(\.\d{1,2})?$/.test(value.trim())) {
      toast({ variant: "destructive", title: "Enter a valid amount in ₹" });
      return;
    }
    try {
      await updateMut.mutateAsync({
        ctc_paise: value ? Math.round(parseFloat(value) * 100) : null,
      });
      toast({ title: "CTC updated" });
      setEditing(false);
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Couldn't update CTC",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <IndianRupee className="h-4 w-4 text-primary" /> Compensation
            </CardTitle>
            <CardDescription>Annual cost-to-company. Used for monthly payroll.</CardDescription>
          </div>
          {canManage && !editing && (
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              {ctcPaise ? "Edit" : "Set CTC"}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {editing ? (
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[200px]">
              <Label htmlFor="ctc">Annual CTC (₹)</Label>
              <Input
                id="ctc"
                value={value}
                inputMode="decimal"
                placeholder="e.g. 480000"
                onChange={(e) => setValue(e.target.value)}
              />
            </div>
            <Button onClick={save} disabled={updateMut.isPending}>
              {updateMut.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save
            </Button>
            <Button
              variant="ghost"
              onClick={() => { setEditing(false); setValue(ctcPaise ? String(ctcPaise / 100) : ""); }}
            >
              Cancel
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <div className="text-xs uppercase tracking-wide text-muted-foreground">Annual CTC</div>
              <div className="mt-1 font-semibold">{paiseToRupees(ctcPaise)}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wide text-muted-foreground">Monthly (gross)</div>
              <div className="mt-1 font-semibold">
                {ctcPaise ? paiseToRupees(Math.round(ctcPaise / 12)) : "—"}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
