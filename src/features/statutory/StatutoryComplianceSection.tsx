import { useMemo, useState } from "react";
import { useEmployeeStatutory, useUpdateEmployeeStatutory } from "@/features/statutory/hooks";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EditorialCard, EditorialCardHeader, StatCard, Chip, Eyebrow } from "@/components/ui-apm";
import { useAuthProfile } from "@/features/auth/useAuthProfile";
import type { AppRole } from "@/types/domain";
import { ShieldCheck, IndianRupee, PiggyBank, HeartPulse } from "lucide-react";

const money = (paise = 0) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    (paise ?? 0) / 100,
  );

interface Props {
  employeeId: string;
}

export function StatutoryComplianceSection({ employeeId }: Props) {
  const q = useEmployeeStatutory(employeeId);
  const mut = useUpdateEmployeeStatutory(employeeId);
  const profileQ = useAuthProfile();
  const roles = (profileQ.data?.roles ?? []) as AppRole[];
  const canEdit = roles.includes("MD") || roles.includes("MANAGER");

  const s = q.data?.settings ?? {};
  const preview = q.data?.preview ?? {};
  const cfg = q.data?.active_config ?? { esi: null, pf: null };
  const emp = q.data?.employee ?? {};

  // Local edit buffer
  const [buf, setBuf] = useState<Record<string, unknown>>({});
  const [reason, setReason] = useState("");
  const dirty = Object.keys(buf).length > 0;

  const setField = (k: string, v: unknown) => setBuf((prev) => ({ ...prev, [k]: v }));
  const val = (k: string, fallback: unknown = "") => (k in buf ? buf[k] : s[k] ?? fallback);

  const esiBadge = useMemo(() => {
    if (!s.esi_enabled) return { text: "Disabled", tone: "muted" as const };
    if (s.esi_eligibility_override === false) return { text: "Manual override — Off", tone: "warn" as const };
    if (s.esi_eligibility_override === true) return { text: "Manual override — On", tone: "info" as const };
    if (preview.esi_eligible) return { text: "Eligible", tone: "pos" as const };
    return { text: "Not eligible", tone: "neg" as const };
  }, [s, preview]);

  const pfBadge = s.pf_enabled ? { text: "Enabled", tone: "pos" as const } : { text: "Disabled", tone: "muted" as const };

  async function save() {
    if (!dirty) return;
    await mut.mutateAsync({ patch: buf, reason: reason || undefined });
    setBuf({});
    setReason("");
  }

  if (q.isLoading) return <div className="text-sm text-muted-foreground">Loading statutory settings…</div>;
  if (q.error) return <div className="text-sm text-neg">Failed to load statutory settings</div>;

  return (
    <div className="space-y-5">
      {/* Header strip */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <Eyebrow>Statutory Compliance</Eyebrow>
          <h2 className="font-serif text-xl font-semibold mt-1">ESI &amp; PF</h2>
        </div>
        <div className="flex items-center gap-2">
          <Chip variant="gold">
            Gross&nbsp;{money(Number(emp.ctc_paise ?? 0))}
          </Chip>
          {emp.employee_code && <Chip variant="muted">{emp.employee_code}</Chip>}
        </div>
      </div>

      {/* Preview KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard
          label="Employee ESI"
          value={money(preview.esi_employee_paise)}
          delta={preview.esi_applied ? "Deducted this cycle" : "Not applied"}
          accent="oxblood"
          icon={<HeartPulse className="h-4 w-4" />}
        />
        <StatCard
          label="Employer ESI"
          value={money(preview.esi_employer_paise)}
          delta="Employer share"
          accent="gold"
        />
        <StatCard
          label="Employee PF"
          value={money(preview.pf_employee_paise)}
          delta={preview.pf_applied ? "Deducted this cycle" : "Not applied"}
          accent="oxblood"
          icon={<PiggyBank className="h-4 w-4" />}
        />
        <StatCard
          label="Employer PF"
          value={money(preview.pf_employer_paise + (preview.pension_paise ?? 0))}
          delta={`Incl. pension ${money(preview.pension_paise ?? 0)}`}
          accent="gold"
        />
      </div>

      {/* ESI Card */}
      <EditorialCard>
        <EditorialCardHeader
          title={
            <div className="flex items-center gap-2">
              <HeartPulse className="h-4 w-4 text-oxblood" />
              ESI Configuration
            </div>
          }
          sub={
            <div className="flex items-center gap-2">
              <span>Active version {cfg.esi?.version ?? "—"}</span>
              <span>·</span>
              <span>
                Default {cfg.esi?.config_json?.employee_pct}% / {cfg.esi?.config_json?.employer_pct}%
              </span>
            </div>
          }
          right={<Chip variant={esiBadge.tone}>{esiBadge.text}</Chip>}
        />
        <div className="p-5 grid gap-4 md:grid-cols-2">
          <div className="flex items-center justify-between rounded-md border border-line px-3 py-2.5 bg-raise">
            <div>
              <div className="font-semibold text-sm">ESI Enabled</div>
              <div className="text-[11.5px] text-muted-foreground">Toggle to deduct/skip</div>
            </div>
            <Switch
              checked={Boolean(val("esi_enabled", false))}
              onCheckedChange={(v) => setField("esi_enabled", v)}
              disabled={!canEdit}
            />
          </div>
          <FieldRow label="ESI Number">
            <Input value={String(val("esi_number") ?? "")} onChange={(e) => setField("esi_number", e.target.value)} disabled={!canEdit} />
          </FieldRow>
          <FieldRow label="Registration Date">
            <Input type="date" value={String(val("esi_registration_date") ?? "")} onChange={(e) => setField("esi_registration_date", e.target.value)} disabled={!canEdit} />
          </FieldRow>
          <FieldRow label="Employee %">
            <Input type="number" step="0.001" value={String(val("esi_employee_pct") ?? "")} placeholder={String(cfg.esi?.config_json?.employee_pct ?? "")} onChange={(e) => setField("esi_employee_pct", e.target.value === "" ? null : Number(e.target.value))} disabled={!canEdit} />
          </FieldRow>
          <FieldRow label="Employer %">
            <Input type="number" step="0.001" value={String(val("esi_employer_pct") ?? "")} placeholder={String(cfg.esi?.config_json?.employer_pct ?? "")} onChange={(e) => setField("esi_employer_pct", e.target.value === "" ? null : Number(e.target.value))} disabled={!canEdit} />
          </FieldRow>
          <FieldRow label="Effective From">
            <Input type="date" value={String(val("esi_effective_from") ?? "")} onChange={(e) => setField("esi_effective_from", e.target.value)} disabled={!canEdit} />
          </FieldRow>
          <FieldRow label="Effective To">
            <Input type="date" value={String(val("esi_effective_to") ?? "")} onChange={(e) => setField("esi_effective_to", e.target.value)} disabled={!canEdit} />
          </FieldRow>
          <FieldRow label="Eligibility Override">
            <select
              className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              value={val("esi_eligibility_override") === null || val("esi_eligibility_override") === undefined ? "" : String(val("esi_eligibility_override"))}
              onChange={(e) => setField("esi_eligibility_override", e.target.value === "" ? null : e.target.value === "true")}
              disabled={!canEdit}
            >
              <option value="">Auto (by threshold)</option>
              <option value="true">Force eligible</option>
              <option value="false">Force not eligible</option>
            </select>
          </FieldRow>
          <div className="md:col-span-2">
            <Label className="text-xs text-muted-foreground">Remarks</Label>
            <Textarea rows={2} value={String(val("esi_remarks") ?? "")} onChange={(e) => setField("esi_remarks", e.target.value)} disabled={!canEdit} />
          </div>
        </div>
      </EditorialCard>

      {/* PF Card */}
      <EditorialCard>
        <EditorialCardHeader
          title={
            <div className="flex items-center gap-2">
              <PiggyBank className="h-4 w-4 text-oxblood" />
              PF Configuration
            </div>
          }
          sub={
            <div className="flex items-center gap-2">
              <span>Active version {cfg.pf?.version ?? "—"}</span>
              <span>·</span>
              <span>
                Default {cfg.pf?.config_json?.employee_pct}% / {cfg.pf?.config_json?.employer_pct}%
              </span>
            </div>
          }
          right={<Chip variant={pfBadge.tone}>{pfBadge.text}</Chip>}
        />
        <div className="p-5 grid gap-4 md:grid-cols-2">
          <div className="flex items-center justify-between rounded-md border border-line px-3 py-2.5 bg-raise">
            <div>
              <div className="font-semibold text-sm">PF Enabled</div>
              <div className="text-[11.5px] text-muted-foreground">Toggle to deduct/skip</div>
            </div>
            <Switch
              checked={Boolean(val("pf_enabled", false))}
              onCheckedChange={(v) => setField("pf_enabled", v)}
              disabled={!canEdit}
            />
          </div>
          <FieldRow label="PF Number">
            <Input value={String(val("pf_number") ?? "")} onChange={(e) => setField("pf_number", e.target.value)} disabled={!canEdit} />
          </FieldRow>
          <FieldRow label="UAN Number">
            <Input value={String(val("uan_number") ?? "")} onChange={(e) => setField("uan_number", e.target.value)} disabled={!canEdit} />
          </FieldRow>
          <FieldRow label="PF Joining Date">
            <Input type="date" value={String(val("pf_joining_date") ?? "")} onChange={(e) => setField("pf_joining_date", e.target.value)} disabled={!canEdit} />
          </FieldRow>
          <FieldRow label="Employee %">
            <Input type="number" step="0.001" value={String(val("pf_employee_pct") ?? "")} placeholder={String(cfg.pf?.config_json?.employee_pct ?? "")} onChange={(e) => setField("pf_employee_pct", e.target.value === "" ? null : Number(e.target.value))} disabled={!canEdit} />
          </FieldRow>
          <FieldRow label="Employer %">
            <Input type="number" step="0.001" value={String(val("pf_employer_pct") ?? "")} placeholder={String(cfg.pf?.config_json?.employer_pct ?? "")} onChange={(e) => setField("pf_employer_pct", e.target.value === "" ? null : Number(e.target.value))} disabled={!canEdit} />
          </FieldRow>
          <div className="flex items-center justify-between rounded-md border border-line px-3 py-2.5 bg-raise">
            <div>
              <div className="font-semibold text-sm">VPF</div>
              <div className="text-[11.5px] text-muted-foreground">Voluntary provident fund</div>
            </div>
            <Switch checked={Boolean(val("vpf_enabled", false))} onCheckedChange={(v) => setField("vpf_enabled", v)} disabled={!canEdit} />
          </div>
          <FieldRow label="VPF %">
            <Input type="number" step="0.001" value={String(val("vpf_pct") ?? "")} onChange={(e) => setField("vpf_pct", e.target.value === "" ? null : Number(e.target.value))} disabled={!canEdit || !val("vpf_enabled", false)} />
          </FieldRow>
          <div className="flex items-center justify-between rounded-md border border-line px-3 py-2.5 bg-raise">
            <div>
              <div className="font-semibold text-sm">Pension applicable</div>
              <div className="text-[11.5px] text-muted-foreground">Employer PF split</div>
            </div>
            <Switch checked={Boolean(val("pension_applicable", true))} onCheckedChange={(v) => setField("pension_applicable", v)} disabled={!canEdit} />
          </div>
          <FieldRow label="Effective From">
            <Input type="date" value={String(val("pf_effective_from") ?? "")} onChange={(e) => setField("pf_effective_from", e.target.value)} disabled={!canEdit} />
          </FieldRow>
          <div className="md:col-span-2">
            <Label className="text-xs text-muted-foreground">Remarks</Label>
            <Textarea rows={2} value={String(val("pf_remarks") ?? "")} onChange={(e) => setField("pf_remarks", e.target.value)} disabled={!canEdit} />
          </div>
        </div>
      </EditorialCard>

      {canEdit && (
        <div className="flex items-center justify-end gap-3 sticky bottom-2 z-10 bg-card/85 backdrop-blur border border-line rounded-md p-3 shadow-editorial">
          <Input
            className="max-w-sm"
            placeholder="Reason for change (audit)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button variant="brand" onClick={save} disabled={!dirty || mut.isPending}>
            <ShieldCheck className="h-4 w-4" />
            {mut.isPending ? "Saving…" : dirty ? "Save changes" : "No changes"}
          </Button>
        </div>
      )}
    </div>
  );
}

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <Label className="text-[11.5px] uppercase tracking-wide text-muted-foreground font-semibold">{label}</Label>
      <div className="mt-1">{children}</div>
    </div>
  );
}

export default StatutoryComplianceSection;
