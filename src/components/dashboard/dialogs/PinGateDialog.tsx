import { useEffect, useState } from "react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Loader2, ShieldCheck } from "lucide-react";
import { DEV_ACTION_PIN } from "@/lib/devPins";
import { toast } from "@/hooks/use-toast";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  submitLabel?: string;
  /** Form fields rendered above the PIN input. */
  children?: React.ReactNode;
  /** Called only after PIN matches the dev bypass code. */
  onConfirm: () => Promise<void> | void;
}

export function PinGateDialog({
  open, onOpenChange, title, description, submitLabel = "Confirm", children, onConfirm,
}: Props) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) { setPin(""); setBusy(false); }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin !== DEV_ACTION_PIN) {
      toast({ variant: "destructive", title: "Invalid PIN", description: "Action PIN does not match." });
      return;
    }
    setBusy(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Couldn't complete action",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {children}
          <div className="space-y-1.5">
            <Label htmlFor="action-pin" className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" /> Action PIN
            </Label>
            <Input
              id="action-pin"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              placeholder="Enter 4-digit PIN"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            />
            <p className="text-[11px] text-muted-foreground">
              Test bypass active — PIN <code className="rounded-sm bg-muted px-1">1122</code>.
            </p>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
