import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { kioskPinApi } from "@/api/kiosk";

export function KioskPinSettings() {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    try {
      const r = await kioskPinApi.status();
      setConfigured(r.configured);
    } catch {
      setConfigured(null);
    }
  }
  useEffect(() => { refresh(); }, []);

  async function save() {
    if (!/^\d{4,8}$/.test(pin)) {
      toast.error("PIN must be 4–8 digits");
      return;
    }
    if (pin !== confirm) {
      toast.error("PINs do not match");
      return;
    }
    setBusy(true);
    try {
      await kioskPinApi.set(pin);
      toast.success("Kiosk Unlock PIN updated");
      setPin(""); setConfirm("");
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle>Kiosk Unlock PIN</CardTitle>
            <CardDescription>
              Required before anyone can open the Face Attendance Kiosk on a device.
              Stored hashed — never recoverable, only replaceable.
            </CardDescription>
          </div>
          {configured !== null && (
            <Badge variant={configured ? "default" : "secondary"}>
              {configured ? "Configured" : "Not set"}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">New PIN (4–8 digits)</label>
            <Input
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={8}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              placeholder="••••"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Confirm PIN</label>
            <Input
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value.replace(/\D/g, ""))}
              placeholder="••••"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={save} disabled={busy || !pin || !confirm}>
            {configured ? "Update PIN" : "Set PIN"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
