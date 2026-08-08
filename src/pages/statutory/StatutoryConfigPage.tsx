import { useState } from "react";
import { useStatutoryVersions, useCreateStatutoryVersion, useActivateStatutoryVersion } from "@/features/statutory/hooks";
import { EditorialCard, EditorialCardHeader, Chip, Eyebrow } from "@/components/ui-apm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Plus, CheckCircle2 } from "lucide-react";

type Scheme = "ESI" | "PF";

const DEFAULT_ESI = {
  employee_pct: 0.75,
  employer_pct: 3.25,
  salary_threshold_paise: 2100000,
  calc_basis: "GROSS",
};
const DEFAULT_PF = {
  employee_pct: 12,
  employer_pct: 12,
  wage_ceiling_paise: 1500000,
  pension_pct: 8.33,
  vpf_max_pct: 88,
  calc_basis: "BASIC",
};

export default function StatutoryConfigPage() {
  const versionsQ = useStatutoryVersions();
  const rows = versionsQ.data?.versions ?? [];

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <Eyebrow>Master config</Eyebrow>
          <h2 className="font-serif text-xl font-semibold mt-1">Statutory versions</h2>
          <p className="page-subtitle mt-1">
            Every future statutory change is a new version — no code deploys.
          </p>
        </div>
        <div className="flex gap-2">
          <NewVersionDialog scheme="ESI" defaults={DEFAULT_ESI} />
          <NewVersionDialog scheme="PF" defaults={DEFAULT_PF} />
        </div>
      </div>

      <EditorialCard>
        <EditorialCardHeader title="All versions" sub="Only one active per scheme" />
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-muted-foreground text-[11px] uppercase tracking-wide">
              <tr className="border-b border-line">
                <th className="text-left p-3">Scheme</th>
                <th className="text-left p-3">Version</th>
                <th className="text-left p-3">Effective from</th>
                <th className="text-left p-3">Rules</th>
                <th className="text-left p-3">Status</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((v: any) => (
                <VersionRow key={v.id} v={v} />
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-muted-foreground text-sm">
                    No versions found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </EditorialCard>
    </div>
  );
}

function VersionRow({ v }: { v: any }) {
  const mut = useActivateStatutoryVersion();
  const cfg = v.config_json ?? {};
  return (
    <tr className="border-b border-line last:border-b-0">
      <td className="p-3"><Chip variant={v.scheme === "PF" ? "info" : "gold"}>{v.scheme}</Chip></td>
      <td className="p-3 font-mono">v{v.version}</td>
      <td className="p-3 font-mono">{v.effective_from}</td>
      <td className="p-3 text-xs text-muted-foreground">
        {v.scheme === "ESI"
          ? `${cfg.employee_pct}% / ${cfg.employer_pct}% · threshold ₹${((cfg.salary_threshold_paise ?? 0) / 100).toLocaleString("en-IN")}`
          : `${cfg.employee_pct}% / ${cfg.employer_pct}% · ceiling ₹${((cfg.wage_ceiling_paise ?? 0) / 100).toLocaleString("en-IN")}`}
      </td>
      <td className="p-3">
        {v.is_active ? <Chip variant="pos">Active</Chip> : <Chip variant="muted">Inactive</Chip>}
      </td>
      <td className="p-3 text-right">
        {!v.is_active && (
          <Button size="sm" variant="outline" onClick={() => mut.mutate(v.id)} disabled={mut.isPending}>
            <CheckCircle2 className="h-3.5 w-3.5" />
            Activate
          </Button>
        )}
      </td>
    </tr>
  );
}

function NewVersionDialog({ scheme, defaults }: { scheme: Scheme; defaults: Record<string, any> }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<Record<string, any>>({ effective_from: new Date().toISOString().slice(0, 10), notes: "", ...defaults });
  const mut = useCreateStatutoryVersion();

  async function submit() {
    const { effective_from, notes, ...cfg } = state;
    await mut.mutateAsync({
      scheme,
      effective_from,
      config_json: Object.fromEntries(Object.entries(cfg).map(([k, v]) => [k, typeof v === "string" && !isNaN(Number(v)) && k !== "calc_basis" ? Number(v) : v])),
      notes,
    });
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={scheme === "ESI" ? "brand" : "default"}>
          <Plus className="h-4 w-4" /> New {scheme} version
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New {scheme} version</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <Field label="Effective from">
            <Input type="date" value={state.effective_from} onChange={(e) => setState({ ...state, effective_from: e.target.value })} />
          </Field>
          <Field label="Employee %"><Input type="number" step="0.001" value={state.employee_pct} onChange={(e) => setState({ ...state, employee_pct: Number(e.target.value) })} /></Field>
          <Field label="Employer %"><Input type="number" step="0.001" value={state.employer_pct} onChange={(e) => setState({ ...state, employer_pct: Number(e.target.value) })} /></Field>
          {scheme === "ESI" ? (
            <Field label="Salary threshold (paise)"><Input type="number" value={state.salary_threshold_paise} onChange={(e) => setState({ ...state, salary_threshold_paise: Number(e.target.value) })} /></Field>
          ) : (
            <>
              <Field label="Wage ceiling (paise)"><Input type="number" value={state.wage_ceiling_paise} onChange={(e) => setState({ ...state, wage_ceiling_paise: Number(e.target.value) })} /></Field>
              <Field label="Pension %"><Input type="number" step="0.001" value={state.pension_pct} onChange={(e) => setState({ ...state, pension_pct: Number(e.target.value) })} /></Field>
              <Field label="VPF max %"><Input type="number" step="0.001" value={state.vpf_max_pct} onChange={(e) => setState({ ...state, vpf_max_pct: Number(e.target.value) })} /></Field>
            </>
          )}
          <Field label="Calculation basis">
            <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={state.calc_basis} onChange={(e) => setState({ ...state, calc_basis: e.target.value })}>
              <option value="GROSS">Gross</option>
              <option value="BASIC">Basic</option>
            </select>
          </Field>
          <Field label="Notes"><Input value={state.notes} onChange={(e) => setState({ ...state, notes: e.target.value })} /></Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="brand" onClick={submit} disabled={mut.isPending}>{mut.isPending ? "Creating…" : "Create version"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <Label className="text-[11px] uppercase text-muted-foreground">{label}</Label>
      <div className="mt-1">{children}</div>
    </div>
  );
}
