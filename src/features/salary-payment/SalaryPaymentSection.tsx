import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Banknote, IndianRupee, Wallet, CheckCircle2, AlertTriangle, Save } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useSalaryPaymentConfig, useUpdateSalaryPaymentConfig } from "@/features/salary-payment/hooks";
import { useModulePermissions } from "@/features/auth";
import { toast } from "@/hooks/use-toast";
import type { PaymentMode } from "@/api/salaryPayments";

const rupees = (paise?: number | null) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(((paise ?? 0) as number) / 100);

export function SalaryPaymentSection({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation("common");
  const q = useSalaryPaymentConfig(employeeId);
  const mut = useUpdateSalaryPaymentConfig(employeeId);
  const { can } = useModulePermissions("payroll");
  const canEdit = can("edit");

  const cfg = q.data?.config ?? null;
  const latestNet = q.data?.latest_payroll?.net_paise ?? 0;

  const [mode, setMode] = useState<PaymentMode>((cfg?.payment_mode as PaymentMode) ?? "BANK");
  const [bankName, setBankName] = useState<string>(cfg?.bank_name ?? "");
  const [holder, setHolder] = useState<string>(cfg?.account_holder_name ?? "");
  const [acct, setAcct] = useState<string>(q.data?.account_number ?? "");
  const [ifsc, setIfsc] = useState<string>(cfg?.ifsc_code ?? "");
  const [branch, setBranch] = useState<string>(cfg?.bank_branch ?? "");
  const [bankAmt, setBankAmt] = useState<number>(Number(cfg?.bank_amount_paise ?? 0) / 100);
  const [cashAmt, setCashAmt] = useState<number>(Number(cfg?.cash_amount_paise ?? 0) / 100);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState<string>(cfg?.payment_mode_notes ?? "");

  // Hydrate once when data lands
  useMemo(() => {
    if (!q.data) return;
    setMode((cfg?.payment_mode as PaymentMode) ?? "BANK");
    setBankName(cfg?.bank_name ?? "");
    setHolder(cfg?.account_holder_name ?? "");
    setAcct(q.data?.account_number ?? "");
    setIfsc(cfg?.ifsc_code ?? "");
    setBranch(cfg?.bank_branch ?? "");
    setBankAmt(Number(cfg?.bank_amount_paise ?? 0) / 100);
    setCashAmt(Number(cfg?.cash_amount_paise ?? 0) / 100);
    setNotes(cfg?.payment_mode_notes ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data]);

  const netRupees = latestNet / 100;
  const splitTotal = (mode === "BOTH" ? bankAmt + cashAmt : mode === "BANK" ? netRupees : mode === "CASH" ? netRupees : 0);
  const remaining = netRupees - splitTotal;
  const isValid = mode !== "BOTH" || (latestNet > 0 ? Math.round(splitTotal * 100) === latestNet : bankAmt + cashAmt > 0);

  async function onSave() {
    try {
      await mut.mutateAsync({
        payment_mode: mode,
        bank_name: bankName || null,
        account_holder_name: holder || null,
        account_number: acct || null,
        ifsc_code: ifsc || null,
        bank_branch: branch || null,
        bank_amount_paise: Math.round(bankAmt * 100),
        cash_amount_paise: Math.round(cashAmt * 100),
        reason: reason || null,
        notes: notes || null,
      });
      toast({ title: "Salary payment configuration saved" });
      setReason("");
    } catch (e: any) {
      toast({ title: "Save failed", description: e.message, variant: "destructive" });
    }
  }

  if (q.isLoading) return <Card><CardContent className="p-6">Loading salary payment configuration…</CardContent></Card>;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <CardTitle className="flex items-center gap-2"><Banknote className="h-5 w-5 text-primary" /> Salary payment configuration</CardTitle>
            <CardDescription>
              Configure how this employee receives their salary — Bank, Cash, or a mix. Latest net salary:{" "}
              <span className="font-semibold text-foreground">{rupees(latestNet)}</span>
            </CardDescription>
          </div>
          <Badge variant={isValid ? "secondary" : "destructive"} className="gap-1">
            {isValid ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
            {isValid ? "Valid" : "Split mismatch"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <Label className="mb-2 block">Payment mode</Label>
          <ToggleGroup
            type="single"
            value={mode}
            onValueChange={(v) => v && setMode(v as PaymentMode)}
            disabled={!canEdit}
            className="justify-start"
          >
            <ToggleGroupItem value="BANK" className="gap-2"><Banknote className="h-4 w-4" /> Bank only</ToggleGroupItem>
            <ToggleGroupItem value="CASH" className="gap-2"><Wallet className="h-4 w-4" /> Cash only</ToggleGroupItem>
            <ToggleGroupItem value="BOTH" className="gap-2"><IndianRupee className="h-4 w-4" /> Bank + Cash</ToggleGroupItem>
          </ToggleGroup>
        </div>

        {(mode === "BANK" || mode === "BOTH") && (
          <div className="grid gap-3 sm:grid-cols-2">
            <FieldInput label="Bank name" value={bankName} onChange={setBankName} disabled={!canEdit} />
            <FieldInput label="Account holder" value={holder} onChange={setHolder} disabled={!canEdit} />
            <FieldInput
              label={canEdit ? "Account number" : "Account number"}
              value={canEdit ? acct : q.data?.account_number_masked ?? ""}
              onChange={setAcct}
              disabled={!canEdit}
              placeholder={canEdit ? "Enter to update" : ""}
            />
            <FieldInput label="IFSC code" value={ifsc} onChange={setIfsc} disabled={!canEdit} />
            <FieldInput label="Branch" value={branch} onChange={setBranch} disabled={!canEdit} className="sm:col-span-2" />
          </div>
        )}

        {mode === "BOTH" && (
          <div className="rounded-lg border p-4 space-y-3 bg-muted/30">
            <div className="grid gap-3 sm:grid-cols-3">
              <NumberField label="Bank amount (₹)" value={bankAmt} onChange={setBankAmt} disabled={!canEdit} />
              <NumberField label="Cash amount (₹)" value={cashAmt} onChange={setCashAmt} disabled={!canEdit} />
              <div className="rounded-md border p-3 bg-background">
                <div className="text-xs text-muted-foreground">Remaining</div>
                <div className={`text-xl font-semibold ${Math.abs(remaining) < 0.01 ? "text-emerald-600" : "text-destructive"}`}>
                  {rupees(remaining * 100)}
                </div>
              </div>
            </div>
            <div className="text-xs text-muted-foreground">
              Bank + Cash must equal <b>{rupees(latestNet)}</b> (latest net salary).
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Effective from</Label>
            <Input type="date" disabled={!canEdit} defaultValue={cfg?.payment_mode_effective_from ?? ""} />
          </div>
          <div>
            <Label>Reason for change</Label>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} disabled={!canEdit} placeholder="e.g. Employee requested cash portion" />
          </div>
        </div>
        <div>
          <Label>Notes</Label>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!canEdit} rows={2} />
        </div>

        {canEdit && (
          <div className="flex justify-end">
            <Button onClick={onSave} disabled={mut.isPending || (mode === "BOTH" && latestNet > 0 && !isValid)} className="gap-2">
              <Save className="h-4 w-4" /> Save configuration
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function FieldInput({ label, value, onChange, disabled, placeholder, className }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean; placeholder?: string; className?: string }) {
  return (
    <div className={className}>
      <Label>{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} placeholder={placeholder} />
    </div>
  );
}

function NumberField({ label, value, onChange, disabled }: { label: string; value: number; onChange: (v: number) => void; disabled?: boolean }) {
  return (
    <div>
      <Label>{label}</Label>
      <Input type="number" min={0} value={value || ""} onChange={(e) => onChange(Number(e.target.value || 0))} disabled={disabled} />
    </div>
  );
}
