import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { usePayslip } from "@/features/payroll";
import { formatDateIST, paiseToRupees } from "@/lib/format";
import type { PayrollLine, PayrollAttendance } from "@/api/payroll";

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

interface Props {
  id: string | null;
  onClose: () => void;
}

export function PayslipDialog({ id, onClose }: Props) {
  const q = usePayslip(id ?? undefined);
  const open = !!id;
  const data = q.data;
  const components = (data?.components ?? {}) as {
    earnings?: PayrollLine[];
    deductions?: PayrollLine[];
    attendance?: PayrollAttendance;
  };
  const emp = data?.employees;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Payslip</DialogTitle>
          <DialogDescription>
            {emp ? `${emp.first_name} ${emp.last_name} · ${emp.employee_code}` : "—"}
            {data && ` · ${MONTHS[data.period_month - 1]} ${data.period_year}`}
          </DialogDescription>
        </DialogHeader>

        {q.isLoading && (
          <div className="flex justify-center p-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        )}

        {data && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Badge>{data.status}</Badge>
              <div className="text-xs text-muted-foreground">
                Processed {formatDateIST(data.processed_at)}
                {data.paid_at && ` · Paid ${formatDateIST(data.paid_at)}`}
              </div>
            </div>

            {components.attendance && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat label="Total days" value={String(components.attendance.total_days)} />
                <Stat label="Present" value={String(components.attendance.present_days)} />
                <Stat label="Paid leave" value={String(components.attendance.leave_days_paid)} />
                <Stat label="LOP" value={String(components.attendance.lop_days)} />
              </div>
            )}

            <Section title="Earnings" lines={components.earnings ?? []} />
            <Section title="Deductions" lines={components.deductions ?? []} />

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 border-t pt-3 text-sm">
              <Total label="Gross" value={paiseToRupees(data.gross_paise)} />
              <Total label="Deductions" value={paiseToRupees(data.deductions_paise)} />
              <Total label="Net pay" value={paiseToRupees(data.net_paise)} highlight />
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, lines }: { title: string; lines: PayrollLine[] }) {
  if (!lines.length) return null;
  return (
    <div>
      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Component</TableHead>
            <TableHead className="text-right">Amount</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((l) => (
            <TableRow key={l.code}>
              <TableCell>
                <div className="font-medium">{l.name}</div>
                {l.note && <div className="text-xs text-muted-foreground">{l.note}</div>}
              </TableCell>
              <TableCell className="text-right">{paiseToRupees(l.amount_paise)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border bg-muted/40 p-2">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold">{value}</div>
    </div>
  );
}
function Total({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={highlight ? "rounded-md border bg-primary/10 p-2" : "rounded-md border p-2"}>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={highlight ? "text-base font-bold text-primary" : "text-sm font-semibold"}>{value}</div>
    </div>
  );
}
