import { useEmployeeStatutoryDashboard } from "@/features/statutory/hooks";
import { StatCard, EditorialCard, EditorialCardHeader, Chip, Eyebrow } from "@/components/ui-apm";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, Legend } from "recharts";
import { useMemo } from "react";

const money = (paise = 0) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    (paise ?? 0) / 100,
  );

export default function EmployeeStatutoryDashboard() {
  const q = useEmployeeStatutoryDashboard();
  const settings = q.data?.settings ?? {};
  const ledger = q.data?.ledger ?? [];

  const { pfMonthly, esiMonthly, totals, ytd } = useMemo(() => {
    const monthly = new Map<string, { period: string; pfEmp: number; pfEr: number; esiEmp: number; esiEr: number }>();
    let totalPfEmp = 0, totalPfEr = 0, totalEsiEmp = 0, totalEsiEr = 0;
    const thisYear = new Date().getFullYear();
    let ytdPfEmp = 0, ytdEsiEmp = 0;
    for (const l of ledger) {
      const period = `${l.period_year}-${String(l.period_month).padStart(2, "0")}`;
      const row = monthly.get(period) ?? { period, pfEmp: 0, pfEr: 0, esiEmp: 0, esiEr: 0 };
      if (l.scheme === "PF") {
        row.pfEmp += Number(l.employee_paise); row.pfEr += Number(l.employer_paise);
        totalPfEmp += Number(l.employee_paise); totalPfEr += Number(l.employer_paise);
        if (l.period_year === thisYear) ytdPfEmp += Number(l.employee_paise);
      } else {
        row.esiEmp += Number(l.employee_paise); row.esiEr += Number(l.employer_paise);
        totalEsiEmp += Number(l.employee_paise); totalEsiEr += Number(l.employer_paise);
        if (l.period_year === thisYear) ytdEsiEmp += Number(l.employee_paise);
      }
      monthly.set(period, row);
    }
    const rows = Array.from(monthly.values()).sort((a, b) => a.period.localeCompare(b.period));
    return {
      pfMonthly: rows.map((r) => ({ period: r.period, value: r.pfEmp + r.pfEr })),
      esiMonthly: rows.map((r) => ({ period: r.period, value: r.esiEmp + r.esiEr })),
      totals: { pfEmp: totalPfEmp, pfEr: totalPfEr, esiEmp: totalEsiEmp, esiEr: totalEsiEr },
      ytd: { pf: ytdPfEmp, esi: ytdEsiEmp },
    };
  }, [ledger]);

  const stackedData = pfMonthly.map((r, i) => ({
    period: r.period,
    "Employee": (ledger[i]?.employee_paise ?? 0) / 100,
    "Employer": (ledger[i]?.employer_paise ?? 0) / 100,
  }));

  return (
    <div className="space-y-5">
      <div>
        <Eyebrow>Your compliance</Eyebrow>
        <h2 className="font-serif text-xl font-semibold mt-1">Current status</h2>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard
          label="PF Status"
          value={<Chip variant={settings.pf_enabled ? "pos" : "muted"}>{settings.pf_enabled ? "Active" : "Not active"}</Chip>}
          delta={settings.uan_number ? `UAN ${settings.uan_number}` : "UAN not linked"}
          accent="oxblood"
        />
        <StatCard
          label="ESI Status"
          value={<Chip variant={settings.esi_enabled ? "pos" : "muted"}>{settings.esi_enabled ? "Active" : "Not active"}</Chip>}
          delta={settings.esi_number ? `# ${settings.esi_number}` : "Not registered"}
          accent="gold"
        />
        <StatCard label="Total PF (all-time)" value={money(totals.pfEmp + totals.pfEr)} delta={`Employer ${money(totals.pfEr)}`} accent="pos" />
        <StatCard label="Total ESI (all-time)" value={money(totals.esiEmp + totals.esiEr)} delta={`Employer ${money(totals.esiEr)}`} accent="info" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <EditorialCard>
          <EditorialCardHeader title="Monthly PF contribution" sub="Total (employee + employer)" />
          <div className="h-64 p-4">
            <ResponsiveContainer>
              <LineChart data={pfMonthly.map((r) => ({ ...r, value: r.value / 100 }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--line-2))" />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                <Tooltip formatter={(v: number) => `₹${v.toLocaleString("en-IN")}`} />
                <Line type="monotone" dataKey="value" stroke="hsl(var(--oxblood))" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </EditorialCard>
        <EditorialCard>
          <EditorialCardHeader title="Monthly ESI contribution" sub="Total (employee + employer)" />
          <div className="h-64 p-4">
            <ResponsiveContainer>
              <LineChart data={esiMonthly.map((r) => ({ ...r, value: r.value / 100 }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--line-2))" />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                <Tooltip formatter={(v: number) => `₹${v.toLocaleString("en-IN")}`} />
                <Line type="monotone" dataKey="value" stroke="hsl(var(--gold))" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </EditorialCard>
      </div>

      <EditorialCard>
        <EditorialCardHeader title="Contribution history" sub="Latest deductions posted to your ledger" />
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-muted-foreground text-[11px] uppercase tracking-wide">
              <tr className="border-b border-line">
                <th className="text-left p-3">Period</th>
                <th className="text-left p-3">Scheme</th>
                <th className="text-right p-3">Wage base</th>
                <th className="text-right p-3">Employee</th>
                <th className="text-right p-3">Employer</th>
              </tr>
            </thead>
            <tbody>
              {ledger.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center py-8 text-muted-foreground text-sm">No ledger entries yet</td>
                </tr>
              )}
              {ledger.map((l) => (
                <tr key={l.id} className="border-b border-line last:border-b-0">
                  <td className="p-3 font-mono">{l.period_year}-{String(l.period_month).padStart(2, "0")}</td>
                  <td className="p-3"><Chip variant={l.scheme === "PF" ? "info" : "gold"}>{l.scheme}</Chip></td>
                  <td className="p-3 text-right font-mono">{money(l.wage_base_paise)}</td>
                  <td className="p-3 text-right font-mono">{money(l.employee_paise)}</td>
                  <td className="p-3 text-right font-mono">{money(l.employer_paise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </EditorialCard>
    </div>
  );
}
