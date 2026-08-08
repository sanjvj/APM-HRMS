import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/hooks/use-toast";
import { useEmployees } from "@/features/employees";
import { useCalculatePayroll, useProcessPayroll } from "@/features/payroll";
import { paiseToRupees } from "@/lib/format";
import type { PayrollCalculation } from "@/api/payroll";

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  defaultYear: number;
  defaultMonth: number;
  onProcessed?: (recordId: string) => void;
}

export function ProcessPayrollDialog({ open, onOpenChange, defaultYear, defaultMonth, onProcessed }: Props) {
  const empQ = useEmployees({ status: "ACTIVE" });
  const calc = useCalculatePayroll();
  const process = useProcessPayroll();

  const [employeeId, setEmployeeId] = useState<string>("");
  const [year, setYear] = useState<number>(defaultYear);
  const [month, setMonth] = useState<number>(defaultMonth);
  const [preview, setPreview] = useState<PayrollCalculation | null>(null);

  const years = useMemo(() => [defaultYear, defaultYear - 1, defaultYear - 2], [defaultYear]);

  const handleCalculate = async () => {
    if (!employeeId) {
      toast({ variant: "destructive", title: "Pick an employee first" });
      return;
    }
    try {
      const res = await calc.mutateAsync({ employee_id: employeeId, year, month });
      setPreview(res.calculation);
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Couldn't calculate payroll",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    }
  };

  const handleProcess = async () => {
    if (!employeeId) return;
    try {
      const res = await process.mutateAsync({ employee_id: employeeId, year, month });
      toast({ title: "Payroll processed", description: `Net pay ${paiseToRupees(res.calculation.net_paise)}` });
      setPreview(null);
      onProcessed?.(res.record.id);
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Couldn't process payroll",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) setPreview(null); onOpenChange(v); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Run payroll</DialogTitle>
          <DialogDescription>
            Calculations and totals are computed on the server using payroll components and system config.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-3">
            <label className="text-xs font-medium text-muted-foreground">Employee</label>
            <Select value={employeeId} onValueChange={setEmployeeId}>
              <SelectTrigger><SelectValue placeholder="Select an employee" /></SelectTrigger>
              <SelectContent className="max-h-[300px]">
                {(empQ.data ?? []).map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.first_name} {e.last_name} · {e.employee_code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Year</label>
            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-medium text-muted-foreground">Month</label>
            <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {MONTHS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {preview && (
          <div className="space-y-3 rounded-md border bg-muted/30 p-3">
            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <Stat label="Total days" value={String(preview.attendance.total_days)} />
              <Stat label="Present" value={String(preview.attendance.present_days)} />
              <Stat label="Paid leave" value={String(preview.attendance.leave_days_paid)} />
              <Stat label="LOP" value={String(preview.attendance.lop_days)} />
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Component</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...preview.earnings, ...preview.deductions].map((l) => (
                  <TableRow key={l.code + l.type}>
                    <TableCell>
                      <div className="font-medium">{l.name}</div>
                      {l.note && <div className="text-xs text-muted-foreground">{l.note}</div>}
                    </TableCell>
                    <TableCell className="text-xs">{l.type}</TableCell>
                    <TableCell className="text-right">{paiseToRupees(l.amount_paise)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex justify-between border-t pt-2 text-sm">
              <span>Gross {paiseToRupees(preview.gross_paise)} − Deductions {paiseToRupees(preview.deductions_paise)}</span>
              <span className="font-semibold">Net {paiseToRupees(preview.net_paise)}</span>
            </div>
            {preview.warnings.length > 0 && (
              <div className="rounded-md bg-amber-500/10 p-2 text-xs text-amber-700">
                {preview.warnings.join(" · ")}
              </div>
            )}
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={handleCalculate} disabled={calc.isPending || !employeeId}>
            {calc.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Preview"}
          </Button>
          <Button onClick={handleProcess} disabled={process.isPending || !employeeId}>
            {process.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Process & save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border bg-background p-2">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold">{value}</div>
    </div>
  );
}
