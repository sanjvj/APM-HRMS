import { useState } from "react";
import { statutoryApi } from "@/api/statutory";
import { EditorialCard, EditorialCardHeader, Chip, Eyebrow } from "@/components/ui-apm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Download, FileSpreadsheet, Loader2 } from "lucide-react";
import { toast } from "sonner";

const REPORTS = [
  { kind: "PF_REGISTER", label: "PF Register" },
  { kind: "ESI_REGISTER", label: "ESI Register" },
  { kind: "MONTHLY_COMPLIANCE", label: "Monthly Compliance" },
  { kind: "CONTRIBUTION_SUMMARY", label: "Contribution Summary" },
];

function toCsv(rows: any[]) {
  if (!rows.length) return "";
  const cols = ["period_year","period_month","scheme","employee_code","name","designation","wage_base","employee","employer","vpf","pension"];
  const header = cols.join(",");
  const body = rows.map((r) => {
    const emp = r.employee ?? {};
    return [
      r.period_year, r.period_month, r.scheme,
      JSON.stringify(emp.employee_code ?? ""),
      JSON.stringify(`${emp.first_name ?? ""} ${emp.last_name ?? ""}`.trim()),
      JSON.stringify(emp.designation ?? ""),
      (r.wage_base_paise ?? 0) / 100,
      (r.employee_paise ?? 0) / 100,
      (r.employer_paise ?? 0) / 100,
      (r.vpf_paise ?? 0) / 100,
      (r.pension_paise ?? 0) / 100,
    ].join(",");
  }).join("\n");
  return `${header}\n${body}`;
}

function download(name: string, content: string, mime = "text/csv") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function StatutoryReportsPage() {
  const now = new Date();
  const [year, setYear] = useState<number | undefined>(now.getFullYear());
  const [month, setMonth] = useState<number | undefined>(now.getMonth() + 1);
  const [loading, setLoading] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ kind: string; rows: any[] } | null>(null);

  async function run(kind: string, forDownload = false) {
    setLoading(kind);
    try {
      const res = await statutoryApi.report(kind, year, month);
      if (forDownload) {
        const label = REPORTS.find((r) => r.kind === kind)?.label ?? kind;
        const filename = `${label.replace(/\s+/g, "_")}_${year ?? "all"}-${month ?? "all"}.csv`;
        download(filename, toCsv(res.rows));
        toast.success(`${label} downloaded`);
      } else {
        setPreview({ kind, rows: res.rows });
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Report failed");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <Eyebrow>Reports</Eyebrow>
        <h2 className="font-serif text-xl font-semibold mt-1">Statutory reports</h2>
      </div>

      <EditorialCard>
        <EditorialCardHeader title="Filters" />
        <div className="p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <Label className="text-[11px] uppercase text-muted-foreground">Year</Label>
            <Input type="number" value={year ?? ""} onChange={(e) => setYear(e.target.value ? Number(e.target.value) : undefined)} />
          </div>
          <div>
            <Label className="text-[11px] uppercase text-muted-foreground">Month</Label>
            <Input type="number" min={1} max={12} value={month ?? ""} onChange={(e) => setMonth(e.target.value ? Number(e.target.value) : undefined)} />
          </div>
        </div>
      </EditorialCard>

      <div className="grid gap-3 md:grid-cols-2">
        {REPORTS.map((r) => (
          <EditorialCard key={r.kind}>
            <EditorialCardHeader
              title={r.label}
              sub="Generate for the selected period"
              right={
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => run(r.kind, false)} disabled={loading === r.kind}>
                    {loading === r.kind ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    Preview
                  </Button>
                  <Button size="sm" variant="brand" onClick={() => run(r.kind, true)} disabled={loading === r.kind}>
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </Button>
                </div>
              }
            />
          </EditorialCard>
        ))}
      </div>

      {preview && (
        <EditorialCard>
          <EditorialCardHeader
            title={`Preview — ${REPORTS.find((r) => r.kind === preview.kind)?.label}`}
            sub={`${preview.rows.length} rows`}
            right={<Chip variant="gold">{preview.kind}</Chip>}
          />
          <div className="overflow-x-auto max-h-[520px]">
            <table className="min-w-full text-sm">
              <thead className="text-muted-foreground text-[11px] uppercase tracking-wide sticky top-0 bg-card">
                <tr className="border-b border-line">
                  <th className="text-left p-3">Period</th>
                  <th className="text-left p-3">Scheme</th>
                  <th className="text-left p-3">Employee</th>
                  <th className="text-right p-3">Wage base</th>
                  <th className="text-right p-3">Employee</th>
                  <th className="text-right p-3">Employer</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row: any) => (
                  <tr key={row.id} className="border-b border-line last:border-b-0">
                    <td className="p-3 font-mono">{row.period_year}-{String(row.period_month).padStart(2, "0")}</td>
                    <td className="p-3"><Chip variant={row.scheme === "PF" ? "info" : "gold"}>{row.scheme}</Chip></td>
                    <td className="p-3">
                      <div className="font-semibold">{row.employee?.employee_code}</div>
                      <div className="text-xs text-muted-foreground">{row.employee?.first_name} {row.employee?.last_name}</div>
                    </td>
                    <td className="p-3 text-right font-mono">₹{((row.wage_base_paise ?? 0) / 100).toLocaleString("en-IN")}</td>
                    <td className="p-3 text-right font-mono">₹{((row.employee_paise ?? 0) / 100).toLocaleString("en-IN")}</td>
                    <td className="p-3 text-right font-mono">₹{((row.employer_paise ?? 0) / 100).toLocaleString("en-IN")}</td>
                  </tr>
                ))}
                {preview.rows.length === 0 && (
                  <tr><td colSpan={6} className="text-center py-8 text-muted-foreground">No data</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </EditorialCard>
      )}
    </div>
  );
}
