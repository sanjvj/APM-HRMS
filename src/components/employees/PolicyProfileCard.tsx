import { useMemo, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUpdateEmployee } from "@/features/employees";
import { toast } from "@/hooks/use-toast";
import type { Employee } from "@/types/domain";

interface Props {
  employee: Employee;
  canEdit: boolean;
}


const POLICY_TYPES = ["OUTLET", "FACTORY", "CORPORATE"];
const OFF_PREFERENCES = [
  { value: "WEEKLY_OFF", label: "Weekly off (Sat & Sun)" },
  { value: "MONTHLY_LEAVE", label: "Monthly leave (4 days)" },
];
const RELIGIONS = ["HINDU", "MUSLIM", "CHRISTIAN", "JAIN", "SIKH", "BUDDHIST", "OTHER"];

function addDays(iso: string | null | undefined, days: number): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function PolicyProfileCard({ employee, canEdit }: Props) {
  const updateMut = useUpdateEmployee(employee.id);
  const probationDefault = useMemo(
    () => employee.probation_end_date ?? addDays(employee.date_of_joining, 60),
    [employee.probation_end_date, employee.date_of_joining],
  );
  
  const [pol, setPol] = useState<string>(employee.policy_type ?? "OUTLET");
  const [rel, setRel] = useState<string>(employee.religion ?? "");
  const [prob, setProb] = useState<string>(probationDefault);
  const [offPref, setOffPref] = useState<string>(
    (employee as typeof employee & { off_preference?: string | null }).off_preference ?? "",
  );

  async function save() {
    try {
      await updateMut.mutateAsync({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        policy_type: pol as any,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        religion: (rel || null) as any,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        off_preference: (offPref || null) as any,
        probation_end_date: prob || null,
      });
      toast({ title: "Profile updated" });
    } catch (err) {
      toast({ title: "Couldn't save", description: (err as Error).message, variant: "destructive" });
    }
  }


  if (!canEdit) {
    return (
      <Card>
        <CardHeader><CardTitle className="text-base">Leave policy profile</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 text-sm">
          
          <Field label="Policy type" value={employee.policy_type ?? "—"} />
          <Field label="Religion" value={employee.religion ?? "—"} />
          <Field
            label="Off preference"
            value={
              OFF_PREFERENCES.find(
                (o) =>
                  o.value ===
                  (employee as typeof employee & { off_preference?: string | null }).off_preference,
              )?.label ?? "Not set"
            }
          />
          <Field label="Probation ends" value={employee.probation_end_date ?? "—"} />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Leave policy profile</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Policy type</Label>
            <Select value={pol} onValueChange={setPol}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{POLICY_TYPES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Religion</Label>
            <Select value={rel} onValueChange={setRel}>
              <SelectTrigger><SelectValue placeholder="Pick religion" /></SelectTrigger>
              <SelectContent>{RELIGIONS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Off preference</Label>
            <Select value={offPref} onValueChange={setOffPref}>
              <SelectTrigger><SelectValue placeholder="Not set" /></SelectTrigger>
              <SelectContent>{OFF_PREFERENCES.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Probation ends</Label>
            <Input type="date" value={prob} onChange={(e) => setProb(e.target.value)} />
          </div>
        </div>
        <Button onClick={save} disabled={updateMut.isPending} size="sm">
          {updateMut.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save
        </Button>
      </CardContent>
    </Card>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-medium">{value}</div>
    </div>
  );
}
