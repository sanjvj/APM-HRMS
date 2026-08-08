import { useState } from "react";
import { useBond, useBondMutations, bondStatusTint } from "./hooks";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { useHasRole } from "@/features/auth/useRoles";
import { joiningBondApi } from "@/api/joiningBond";

const paise = (p?: number | null) =>
  p == null ? "—" : `₹${(p / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface Props {
  employeeId: string;
  monthlySalaryPaise?: number | null;
  employmentType?: string | null;
}

export function JoiningBondSection({ employeeId, monthlySalaryPaise, employmentType }: Props) {
  const q = useBond(employeeId);
  const m = useBondMutations(employeeId);
  const isHR = useHasRole(["MD", "MANAGER"]);

  const [creating, setCreating] = useState(false);
  const [salary, setSalary] = useState<string>(monthlySalaryPaise ? String(monthlySalaryPaise / 100) : "");
  const [policy, setPolicy] = useState("Standard");
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [forfeitOpen, setForfeitOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [uploading, setUploading] = useState(false);
  const [witness, setWitness] = useState("");

  const bond = q.data?.bond;
  const events = q.data?.events ?? [];

  const daily = bond ? Math.floor(bond.monthly_salary_paise / 30) : 0;

  const handleCreate = async () => {
    const sal = Math.round(parseFloat(salary) * 100);
    if (!sal || sal <= 0) return toast({ title: "Enter monthly salary" });
    try {
      await m.create.mutateAsync({
        employee_id: employeeId,
        monthly_salary_paise: sal,
        policy_type: policy,
        employee_type: employmentType ?? null,
      });
      toast({ title: "Joining Bond created" });
      setCreating(false);
    } catch (e: any) { toast({ title: "Failed", description: e.message, variant: "destructive" }); }
  };

  const handleGenerate = async () => {
    if (!bond) return;
    try {
      const res = await m.generate.mutateAsync(bond.id);
      // open print preview
      const w = window.open("", "_blank", "width=900,height=1000");
      if (w) { w.document.write(res.html); w.document.close(); setTimeout(() => { w.focus(); w.print(); }, 400); }
      await m.markPrinted.mutateAsync(bond.id);
      toast({ title: "Agreement generated" });
    } catch (e: any) { toast({ title: "Failed", description: e.message, variant: "destructive" }); }
  };

  const handleUpload = async (file: File) => {
    if (!bond) return;
    if (file.size > 10 * 1024 * 1024) return toast({ title: "File too large (max 10MB)" });
    setUploading(true);
    try {
      const buf = await file.arrayBuffer();
      let bin = ""; const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 0x8000)));
      await m.uploadSigned.mutateAsync({
        bond_id: bond.id, file_b64: btoa(bin), mime_type: file.type || "application/pdf",
        original_name: file.name, witness_name: witness || undefined,
      });
      toast({ title: "Signed agreement uploaded" });
      setWitness("");
    } catch (e: any) { toast({ title: "Upload failed", description: e.message, variant: "destructive" }); }
    finally { setUploading(false); }
  };

  const viewSigned = async () => {
    if (!bond?.signed_doc_path) return;
    const { signedUrl } = await joiningBondApi.signedUrl(bond.signed_doc_path);
    window.open(signedUrl, "_blank");
  };

  return (
    <Card className="mt-4 border-2">
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2">
            Joining Bond
            {bond && <Badge variant="outline" className={bondStatusTint(bond)}>{bond.status}</Badge>}
          </CardTitle>
          <CardDescription>
            Refundable contractual security deposit — not a wage deduction.
          </CardDescription>
        </div>
        {bond && (
          <div className="text-right">
            <div className="text-2xl font-semibold">{paise(bond.bond_amount_paise)}</div>
            <div className="text-xs text-muted-foreground">{bond.agreement_number}</div>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {!bond && (
          <div className="rounded-lg border border-dashed p-6 text-center">
            <p className="mb-3 text-muted-foreground">No Joining Bond has been created yet.</p>
            {isHR && !creating && <Button onClick={() => setCreating(true)}>Create Joining Bond</Button>}
            {isHR && creating && (
              <div className="mx-auto max-w-md space-y-3 text-left">
                <div><Label>Monthly Salary (₹)</Label><Input type="number" value={salary} onChange={(e) => setSalary(e.target.value)} /></div>
                <div><Label>Policy Type</Label><Input value={policy} onChange={(e) => setPolicy(e.target.value)} /></div>
                <div className="rounded-md bg-muted/40 p-3 text-xs">
                  Formula: (Salary ÷ 30) × 4 × 2 ={" "}
                  <b>{paise(salary ? Math.floor(Math.round(parseFloat(salary) * 100) / 30) * 4 * 2 : 0)}</b>
                </div>
                <div className="flex gap-2">
                  <Button onClick={handleCreate} disabled={m.create.isPending}>Create</Button>
                  <Button variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
                </div>
              </div>
            )}
          </div>
        )}

        {bond && (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Metric label="Monthly Salary" value={paise(bond.monthly_salary_paise)} />
              <Metric label="Daily Rate (÷30)" value={paise(daily)} />
              <Metric label="Formula" value={`× ${bond.multiplier_days} × ${bond.multiplier_factor}`} />
              <Metric label="Bond Amount" value={paise(bond.bond_amount_paise)} />
              <Metric label="Start" value={bond.start_date} />
              <Metric label="End" value={bond.end_date ?? "—"} />
              <Metric label="Policy" value={bond.policy_type ?? "—"} />
              <Metric label="Employee Type" value={bond.employee_type ?? "—"} />
            </div>

            <div>
              <div className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">Agreement</div>
              <div className="flex flex-wrap items-center gap-2">
                {["PENDING","GENERATED","PRINTED","UPLOADED","VERIFIED"].map((s) => (
                  <Badge key={s} variant={bond.agreement_status === s ? "default" : "outline"}>{s}</Badge>
                ))}
              </div>
              {isHR && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" onClick={handleGenerate} disabled={m.generate.isPending}>
                    {bond.agreement_status === "PENDING" ? "Generate & Print" : "Reprint"}
                  </Button>
                  <label className="inline-flex">
                    <input type="file" accept="application/pdf,image/*" className="hidden"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f); e.target.value = ""; }} />
                    <span className="inline-flex h-9 cursor-pointer items-center rounded-md border px-3 text-sm hover:bg-muted">
                      {uploading ? "Uploading…" : "Upload Signed Copy"}
                    </span>
                  </label>
                  {bond.signed_doc_path && <Button size="sm" variant="outline" onClick={viewSigned}>View Signed</Button>}
                  {bond.agreement_status === "UPLOADED" && (
                    <Button size="sm" variant="outline" onClick={() => m.verify.mutate(bond.id)}>Mark Verified</Button>
                  )}
                </div>
              )}
              {isHR && bond.agreement_status !== "VERIFIED" && (
                <div className="mt-2">
                  <Label className="text-xs">Witness name (optional)</Label>
                  <Input value={witness} onChange={(e) => setWitness(e.target.value)} placeholder="Witness for signed copy" className="mt-1 max-w-sm" />
                </div>
              )}
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <ConditionList title="Refund conditions" items={bond.refund_conditions} />
              <ConditionList title="Release conditions" items={bond.release_conditions} />
              <ConditionList title="Forfeiture conditions" items={bond.forfeiture_conditions} />
            </div>

            {isHR && bond.status === "ACTIVE" && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => { setReason(""); setReleaseOpen(true); }}>Release Bond</Button>
                <Button size="sm" variant="destructive" onClick={() => { setReason(""); setForfeitOpen(true); }}>Forfeit Bond</Button>
              </div>
            )}
            {isHR && bond.status === "RELEASED" && !bond.refund_paid_at && (
              <Button size="sm" onClick={() => m.refund.mutate({ bond_id: bond.id })}>Mark Refund Paid</Button>
            )}

            <div>
              <div className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">Timeline</div>
              <ol className="relative space-y-3 border-l pl-4">
                {events.length === 0 && <li className="text-muted-foreground">No events yet.</li>}
                {events.map((e) => (
                  <li key={e.id} className="text-sm">
                    <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full bg-primary" />
                    <div className="font-medium">{e.event_type}</div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(e.created_at).toLocaleString()}
                      {e.reason ? ` · ${e.reason}` : ""}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </>
        )}
      </CardContent>

      <Dialog open={releaseOpen} onOpenChange={setReleaseOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Release Joining Bond</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">The refund amount will be added to the employee's F&F settlement.</p>
          <Textarea placeholder="Reason (notice served, no misconduct, contract complete…)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReleaseOpen(false)}>Cancel</Button>
            <Button onClick={async () => { if (!bond) return; await m.release.mutateAsync({ bond_id: bond.id, reason }); setReleaseOpen(false); toast({ title: "Bond released" }); }}>Release</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={forfeitOpen} onOpenChange={setForfeitOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Forfeit Joining Bond</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            Earned wages will still be paid on the next salary cycle. Only the Joining Bond is forfeited.
          </p>
          <Textarea placeholder="Reason (absconding, misconduct, resign without notice…) — required"
            value={reason} onChange={(e) => setReason(e.target.value)} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForfeitOpen(false)}>Cancel</Button>
            <Button variant="destructive" disabled={!reason.trim()}
              onClick={async () => { if (!bond) return; await m.forfeit.mutateAsync({ bond_id: bond.id, reason }); setForfeitOpen(false); toast({ title: "Bond forfeited" }); }}>
              Forfeit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-md border bg-muted/30 p-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="mt-1 font-medium">{value}</div>
    </div>
  );
}
function ConditionList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-md border p-3">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</div>
      <ul className="ml-4 list-disc space-y-1 text-xs">
        {items.map((c) => <li key={c}>{c}</li>)}
      </ul>
    </div>
  );
}
