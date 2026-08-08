import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "@/lib/router-compat";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/api/client";
import { employeesApi } from "@/api";
import { useAuth, useAuthProfile } from "@/features/auth";
import { toAuthMessage } from "@/features/auth/authMessages";
import { BrandLogo } from "@/components/common/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useQueryClient } from "@tanstack/react-query";

/**
 * Mandatory first-time credential reset. Handles two flows:
 * - APM-code / PIN users (synthetic @apm-login.local emails) → PIN reset.
 * - Email login users → temporary password reset.
 * ProtectedRoute redirects here whenever `must_change_password = true`.
 */
export default function ChangePassword() {
  const { user, loading } = useAuth();
  const profileQ = useAuthProfile();
  const navigate = useNavigate();
  const mustChange = profileQ.data?.employee?.must_change_password === true;

  const email = user?.email ?? "";
  const isPinFlow = email.toLowerCase().endsWith("@apm-login.local");

  useEffect(() => {
    if (!loading && !user) navigate("/login", { replace: true });
  }, [loading, user, navigate]);

  if (loading || profileQ.isLoading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (user && !mustChange) return <Navigate to="/" replace />;

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-background p-6">
      <div className="w-full max-w-md space-y-6">
        <BrandLogo />
        {isPinFlow ? <PinForm /> : <PasswordForm />}
      </div>
    </main>
  );
}

function PinForm() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const digitsOnly = (v: string) => v.replace(/\D/g, "").slice(0, 6);
  const pinValid = /^\d{4,6}$/.test(pin);
  const matches = pin === confirm;
  const isDefault = pin === "2026";
  const blockSubmit = !pinValid || !matches || isDefault;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!pinValid) return setError("PIN must be 4–6 digits.");
    if (!matches) return setError("PINs don't match.");
    if (isDefault) return setError("Please choose a new PIN — you can't reuse the default 2026.");
    setSubmitting(true);
    try {
      await employeesApi.setMyPin(pin);
      await qc.invalidateQueries({ queryKey: ["authProfile"] });
      toast.success("PIN updated. Welcome!");
      navigate("/", { replace: true });
    } catch (err) {
      setError(toAuthMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="shadow-brand">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" /> Set your PIN
        </CardTitle>
        <CardDescription>
          For your security, replace the temporary PIN <code className="rounded-sm bg-muted px-1">2026</code>
          {" "}with your own 4-digit PIN before continuing.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="new">New PIN</Label>
            <Input
              id="new"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              pattern="\d{4,6}"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(digitsOnly(e.target.value))}
              required
              disabled={submitting}
              className="tracking-[0.5em] text-center text-lg"
              placeholder="••••"
            />
            <p className="text-xs text-muted-foreground">4 to 6 digits, numbers only.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm">Confirm new PIN</Label>
            <Input
              id="confirm"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              pattern="\d{4,6}"
              maxLength={6}
              value={confirm}
              onChange={(e) => setConfirm(digitsOnly(e.target.value))}
              required
              disabled={submitting}
              className="tracking-[0.5em] text-center text-lg"
              placeholder="••••"
            />
            {confirm && !matches && (
              <p className="text-xs text-destructive">PINs don't match.</p>
            )}
          </div>
          {error && (
            <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {error}
            </div>
          )}
          <Button type="submit" className="w-full" disabled={submitting || blockSubmit}>
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save PIN & continue"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function PasswordForm() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const profileQ = useAuthProfile();
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const longEnough = pw.length >= 6;
  const matches = pw === confirm;
  const isKnownTemporary = pw.toLowerCase() === "apm@2026";
  const blockSubmit = !longEnough || !matches || isKnownTemporary;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!longEnough) return setError("Password must be at least 6 characters.");
    if (!matches) return setError("Passwords don't match.");
    if (isKnownTemporary) return setError("Please choose a new password — you can't reuse the temporary password.");
    setSubmitting(true);
    try {
      const { error: updErr } = await supabase.auth.updateUser({ password: pw });
      if (updErr) throw updErr;
      await employeesApi.clearMustChangePassword();
      await qc.invalidateQueries({ queryKey: ["authProfile"] });
      toast.success("Password updated. Welcome!");
      const isLegacy = (profileQ.data?.employee as { is_legacy_employee?: boolean } | null)?.is_legacy_employee === true;
      navigate(isLegacy ? "/onboarding" : "/training", { replace: true });

    } catch (err) {
      setError(toAuthMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="shadow-brand">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" /> Set your password
        </CardTitle>
        <CardDescription>
          For your security, replace the temporary password with your own before continuing as trainee.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="new">New password</Label>
            <div className="relative">
              <Input
                id="new"
                type={show ? "text" : "password"}
                autoComplete="new-password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                required
                disabled={submitting}
                minLength={6}
                maxLength={72}
                className="pr-10"
                placeholder="At least 6 characters"
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? "Hide" : "Show"}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm">Confirm new password</Label>
            <Input
              id="confirm"
              type={show ? "text" : "password"}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              disabled={submitting}
              minLength={6}
              maxLength={72}
              placeholder="Re-enter password"
            />
            {confirm && !matches && (
              <p className="text-xs text-destructive">Passwords don't match.</p>
            )}
          </div>
          {error && (
            <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {error}
            </div>
          )}
          <Button type="submit" className="w-full" disabled={submitting || blockSubmit}>
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save password & continue as trainee"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
