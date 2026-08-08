import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Copy, Eye, EyeOff, KeyRound, Loader2, Mail, ShieldOff, Sparkles } from "lucide-react";

function generateStrongPassword(length = 18) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  const rand = Array.from(bytes, (b) => chars[b % chars.length]).join("");
  return `Apm!${new Date().getUTCFullYear()}-${rand}`;
}
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import {
  useAuthUser,
  useCreateEmployeeAuthUser,
  useDisableCodeLogin,
  useEmployee,
  useRevealEmployeePassword,
  useRevealPin,
  useSetEmployeePassword,
  useSetEmployeeLoginEmail,
  useSetEmployeePin,
} from "@/features/employees";
import { z } from "zod";



interface Props {
  employeeId: string;
  employeeCode: string;
  userId: string | null;
  codeLoginEnabled: boolean;
  pinSetAt: string | null;
}

export function LoginAccessCard({
  employeeId,
  employeeCode,
  userId,
  codeLoginEnabled,
  pinSetAt,
}: Props) {
  const { t } = useTranslation(["employees", "common"]);
  const setPin = useSetEmployeePin(employeeId);
  const revealPin = useRevealPin(employeeId);
  const disable = useDisableCodeLogin(employeeId);
  const setPassword = useSetEmployeePassword(employeeId);
  const setEmail = useSetEmployeeLoginEmail(employeeId);
  const revealPassword = useRevealEmployeePassword(employeeId);
  const linkedAuthUserQ = useAuthUser(userId);
  const employeeQ = useEmployee(employeeId);
  const createLogin = useCreateEmployeeAuthUser(employeeId);

  const [mode, setMode] = useState<"auto" | "manual">("auto");
  const [manualPin, setManualPin] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [reveal, setReveal] = useState<{ title: string; value: string; label: string } | null>(null);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [registerEmail, setRegisterEmail] = useState(employeeQ.data?.email ?? "");
  const [loginEmail, setLoginEmail] = useState("");

  const registerSchema = z.object({
    email: z.string().trim().toLowerCase().email("Enter a valid email").max(254),
  });

  async function handleSetEmail() {
    const parsed = registerSchema.safeParse({ email: loginEmail });
    if (!parsed.success) {
      toast({ title: parsed.error.issues[0].message, variant: "destructive" });
      return;
    }
    try {
      const res = await setEmail.mutateAsync(parsed.data.email!);
      setLoginEmail("");
      toast({ title: "Login email updated", description: res.email });
    } catch (err) {
      toast({
        title: "Couldn't update login email",
        description: (err as Error).message,
        variant: "destructive",
      });
    }
  }



  async function handleCreateLogin() {
    const parsed = registerSchema.safeParse({ email: registerEmail });
    if (!parsed.success) {
      toast({ title: parsed.error.issues[0].message, variant: "destructive" });
      return;
    }
    try {
      const res = await createLogin.mutateAsync({ email: parsed.data.email! });
      setReveal({
        title: "Email login created",
        label: `${res.email} · password`,
        value: res.temporary_password ?? "Temporary password created. Reset it if you need to view it again.",
      });
    } catch (err) {
      toast({
        title: "Couldn't create email login",
        description: (err as Error).message,
        variant: "destructive",
      });
    }
  }


  async function handleSetPin() {
    try {
      if (mode === "manual" && !/^\d{4,6}$/.test(manualPin)) {
        toast({ title: t("employees:profile.codeLogin.pinInvalid"), variant: "destructive" });
        return;
      }
      const res = await setPin.mutateAsync(mode === "manual" ? manualPin : undefined);
      setManualPin("");
      setReveal({ title: "PIN saved", label: `${employeeCode} · PIN`, value: res.pin });
    } catch (err) {
      toast({ title: "Couldn't set PIN", description: (err as Error).message, variant: "destructive" });
    }
  }

  async function handleRevealPin() {
    try {
      const res = await revealPin.mutateAsync();
      if (!res.pin) {
        toast({ title: "No PIN on file", description: "Set a new PIN to view it later.", variant: "destructive" });
        return;
      }
      setReveal({ title: "Current PIN", label: `${employeeCode} · PIN`, value: res.pin });
    } catch (err) {
      toast({ title: "Couldn't reveal PIN", description: (err as Error).message, variant: "destructive" });
    }
  }

  async function handleSetPassword() {
    if (newPassword.length < 6) {
      toast({ title: "Password too short", description: "Use at least 6 characters.", variant: "destructive" });
      return;
    }
    try {
      await setPassword.mutateAsync(newPassword);
      const saved = newPassword;
      setNewPassword("");
      setShowNewPassword(false);
      setReveal({
        title: "Password saved",
        label: `${linkedAuthUserQ.data?.email ?? "login"} · password`,
        value: saved,
      });
    } catch (err) {
      toast({ title: "Couldn't set password", description: (err as Error).message, variant: "destructive" });
    }
  }

  async function handleRevealPassword() {
    try {
      const res = await revealPassword.mutateAsync();
      if (!res.password) {
        toast({
          title: "Password not available",
          description:
            res.reason === "not_on_file"
              ? "This employee set their own password. Reset it to store a viewable copy."
              : "No login on file for this employee.",
          variant: "destructive",
        });
        return;
      }
      setReveal({
        title: "Current password",
        label: `${linkedAuthUserQ.data?.email ?? "login"} · password`,
        value: res.password,
      });
    } catch (err) {
      toast({ title: "Couldn't reveal password", description: (err as Error).message, variant: "destructive" });
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">Login access</CardTitle>
            <CardDescription>Manage this employee's email and PIN logins.</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Email / password section */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Mail className="h-4 w-4 text-sky-600" /> Email / password login
            </div>
            {userId ? (
              <Badge className="bg-sky-600 hover:bg-sky-600">Linked</Badge>
            ) : (
              <Badge variant="outline">Not linked</Badge>
            )}
          </div>
          {userId ? (
            <>
              <div className="rounded-md border bg-muted/30 p-3 text-sm">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Login email</div>
                <div className="mt-1 font-medium">
                  {linkedAuthUserQ.isLoading ? "…" : linkedAuthUserQ.data?.email ?? "—"}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="login-email" className="text-xs">Change login email</Label>
                <div className="flex gap-2">
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="off"
                    maxLength={254}
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder={linkedAuthUserQ.data?.email ?? "employee@company.com"}
                    className="flex-1"
                  />
                  <Button size="sm" onClick={handleSetEmail} disabled={setEmail.isPending || !loginEmail.trim()}>
                    {setEmail.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Update
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  The employee signs in with this address immediately after the change.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-pw" className="text-xs">Set / reset password</Label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Input
                      id="new-pw"
                      type={showNewPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Use Generate for a strong password"
                      className="pr-9 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label={showNewPassword ? "Hide" : "Show"}
                    >
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={() => {
                      setNewPassword(generateStrongPassword());
                      setShowNewPassword(true);
                    }}
                  >
                    <Sparkles className="mr-1 h-4 w-4" /> Generate
                  </Button>
                  <Button size="sm" onClick={handleSetPassword} disabled={setPassword.isPending}>
                    {setPassword.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Save
                  </Button>
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={handleRevealPassword}
                disabled={revealPassword.isPending}
              >
                {revealPassword.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Eye className="mr-2 h-4 w-4" />
                )}
                View current password
              </Button>
              <p className="text-xs text-muted-foreground">
                Passwords the employee set themselves aren't stored. Reset it here to save a viewable copy.
              </p>
            </>
          ) : (
            <div className="space-y-3 rounded-md border border-dashed p-3">
              <div>
                <div className="text-sm font-medium">Register email login</div>
                <p className="text-xs text-muted-foreground">
                  The employee can sign in with this email and password. Their Code + PIN login keeps working.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="reg-email" className="text-xs">Login email</Label>
                <Input
                  id="reg-email"
                  type="email"
                  autoComplete="off"
                  value={registerEmail}
                  onChange={(e) => setRegisterEmail(e.target.value)}
                  placeholder="employee@company.com"
                  maxLength={254}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reg-pw" className="text-xs">Initial password</Label>
                <div className="flex gap-2">
                  <Input
                    id="reg-pw"
                    value="Generated securely when login is created"
                    readOnly
                    className="flex-1 bg-muted"
                  />
                  <Button
                    size="sm"
                    onClick={handleCreateLogin}
                    disabled={createLogin.isPending || !registerEmail}
                  >
                    {createLogin.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Mail className="mr-2 h-4 w-4" />
                    )}
                    Create email login
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Copy the generated temporary password after creation. The employee must change it on first sign-in.
                </p>
              </div>

            </div>
          )}
        </div>

        <Separator />

        {/* PIN section */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <KeyRound className="h-4 w-4 text-amber-600" /> Code + PIN login
            </div>
            {codeLoginEnabled ? (
              <Badge className="bg-amber-600 hover:bg-amber-600">Enabled</Badge>
            ) : (
              <Badge variant="outline">Disabled</Badge>
            )}
          </div>

          <div className="rounded-md border bg-muted/30 p-3 text-sm">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Employee code</div>
            <div className="mt-1 font-mono text-base">{employeeCode}</div>
            {codeLoginEnabled && pinSetAt && (
              <div className="mt-2 text-xs text-muted-foreground">
                PIN set on {new Date(pinSetAt).toLocaleString()}
              </div>
            )}
          </div>

          <div className="flex gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" checked={mode === "auto"} onChange={() => setMode("auto")} />
              Auto-generate
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" checked={mode === "manual"} onChange={() => setMode("manual")} />
              Manual
            </label>
          </div>
          {mode === "manual" && (
            <div className="space-y-1">
              <Label htmlFor="pin" className="text-xs">PIN (4–6 digits)</Label>
              <Input
                id="pin"
                inputMode="numeric"
                maxLength={6}
                value={manualPin}
                onChange={(e) => setManualPin(e.target.value.replace(/\D/g, ""))}
                placeholder="4–6 digits"
                className="font-mono"
              />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={handleSetPin} disabled={setPin.isPending}>
              {setPin.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}
              {codeLoginEnabled ? "Reset PIN" : "Set PIN"}
            </Button>
            {codeLoginEnabled && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleRevealPin}
                  disabled={revealPin.isPending}
                >
                  {revealPin.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Eye className="mr-2 h-4 w-4" />}
                  View current PIN
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmDisable(true)}
                  disabled={disable.isPending}
                >
                  {disable.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldOff className="mr-2 h-4 w-4" />}
                  Disable
                </Button>
              </>
            )}
          </div>
        </div>
      </CardContent>

      <Dialog open={!!reveal} onOpenChange={(o) => !o && setReveal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{reveal?.title}</DialogTitle>
            <DialogDescription>
              Treat this value as sensitive — copy it now and share it through a secure channel.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="rounded-md border bg-muted/40 p-4 text-center">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{reveal?.label}</div>
              <div className="mt-2 break-all font-mono text-2xl tracking-widest">{reveal?.value}</div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => {
                if (reveal) {
                  navigator.clipboard.writeText(reveal.value);
                  toast({ title: "Copied to clipboard" });
                }
              }}
            >
              <Copy className="mr-2 h-4 w-4" /> Copy
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => setReveal(null)}>{t("common:actions.done", "Done")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDisable} onOpenChange={setConfirmDisable}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disable code + PIN login?</AlertDialogTitle>
            <AlertDialogDescription>
              The employee won't be able to sign in with their code + PIN until you set a new one.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                try {
                  await disable.mutateAsync();
                  toast({ title: "Code + PIN login disabled" });
                } catch (err) {
                  toast({ title: "Couldn't disable", description: (err as Error).message, variant: "destructive" });
                }
              }}
            >
              Disable
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
