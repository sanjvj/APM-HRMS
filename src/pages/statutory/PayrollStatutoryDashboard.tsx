import { useMemo, useState } from "react";
import { useStatutoryPayrollStats } from "@/features/statutory/hooks";
import { StatCard, EditorialCard, EditorialCardHeader, Eyebrow } from "@/components/ui-apm";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const money = (paise = 0) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    (paise ?? 0) / 100,
  );

export default function PayrollStatutoryDashboard() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const q = useStatutoryPayrollStats(year, month);
  const d = q.data ?? {};

  return (
    <div className="space-y-5">
      <div className="flex justify-between items-end flex-wrap gap-3">
        <div>
          <Eyebrow>Payroll</Eyebrow>
          <h2 className="font-serif text-xl font-semibold mt-1">Statutory liability</h2>
        </div>
        <div className="flex items-end gap-2">
          <div>
            <Label className="text-[11px] uppercase text-muted-foreground">Year</Label>
            <Input type="number" className="w-24" value={year} onChange={(e) => setYear(Number(e.target.value))} />
          </div>
          <div>
            <Label className="text-[11px] uppercase text-muted-foreground">Month</Label>
            <Input type="number" min={1} max={12} className="w-20" value={month} onChange={(e) => setMonth(Number(e.target.value))} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Total PF Liability" value={money(d.pf_liability_paise)} accent="oxblood" />
        <StatCard label="Total ESI Liability" value={money(d.esi_liability_paise)} accent="gold" />
        <StatCard label="Employer contribution" value={money(d.employer_paise)} accent="pos" />
        <StatCard label="Employee contribution" value={money(d.employee_paise)} accent="info" />
      </div>

      <EditorialCard>
        <EditorialCardHeader title="Net payroll impact" sub="Employee-side deductions reduce net pay" />
        <div className="p-6 flex items-center justify-between">
          <div>
            <div className="text-[11px] uppercase text-muted-foreground">Cycle</div>
            <div className="font-mono text-lg">
              {String(month).padStart(2, "0")}/{year}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] uppercase text-muted-foreground">Net impact</div>
            <div className="font-serif text-3xl font-semibold text-oxblood">{money(d.net_impact_paise)}</div>
          </div>
        </div>
      </EditorialCard>
    </div>
  );
}
