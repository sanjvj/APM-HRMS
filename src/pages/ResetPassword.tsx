import { useEffect, useState } from "react";
import { Link, useNavigate } from "@/lib/router-compat";
import { Eye, EyeOff, Loader2, AlertTriangle } from "lucide-react";
import { supabase } from "@/api/client";
import { toAuthMessage } from "@/features/auth/authMessages";
import { usePasswordStrength } from "@/features/auth/usePasswordStrength";
import { PasswordStrengthMeter } from "@/components/auth/PasswordStrengthMeter";
import { BrandLogo } from "@/components/common/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";

type Phase = "checking" | "ready" | "expired" | "done";

export default function ResetPassword() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordCheck = usePasswordStrength(password);
  const blockSubmit =
    passwordCheck.status === "too-short" ||
    passwordCheck.status === "pwned" ||
    password !== confirm ||
    !password;

  useEffect(() => {
    let resolved = false;
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        resolved = true;
        setPhase("ready");
      }
    });

    // Also check if a session already exists (recovery hash already consumed).
    supabase.auth.getSession().then(({ data }) => {
      if (data.session && !resolved) {
        resolved = true;
        setPhase("ready");
      }
    });

    const timer = window.setTimeout(() => {
      if (!resolved) setPhase("expired");
    }, 2500);

    return () => {
      sub.subscription.unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setSubmitting(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) {
        setError(toAuthMessage(err));
        return;
      }
      setPhase("done");
      await supabase.auth.signOut();
      toast.success("Password updated. Please sign in with your new password.");
      navigate("/login", { replace: true });
    } catch (err) {
      setError(toAuthMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-[100dvh] lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between bg-brand-gradient p-10 text-primary-foreground lg:flex">
        <BrandLogo
          withWordmark
          short={false}
          className="text-primary-foreground [&_span]:text-primary-foreground [&_.text-muted-foreground]:text-primary-foreground/70"
        />
        <div className="space-y-3">
          <h2 className="text-3xl font-semibold leading-tight">Choose a new password</h2>
          <p className="max-w-sm text-sm text-primary-foreground/85">
            Pick something you haven't used elsewhere. We check against known data-breach lists to
            keep your account safe.
          </p>
        </div>
        <p className="text-xs text-primary-foreground/70">
          © {new Date().getFullYear()} Annapoorna Mithai. All rights reserved.
        </p>
      </aside>

      <section className="flex items-center justify-center bg-background p-6">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden">
            <BrandLogo />
          </div>
          <Card className="shadow-brand">
            <CardHeader>
              <CardTitle>Reset password</CardTitle>
              <CardDescription>Set a new password for your APM HRMS account.</CardDescription>
            </CardHeader>
            <CardContent>
              {phase === "checking" && (
                <div className="flex items-center justify-center py-10 text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Verifying reset link…
                </div>
              )}

              {phase === "expired" && (
                <div className="space-y-4">
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      This reset link is invalid or has expired. Request a new one to continue.
                    </div>
                  </div>
                  <Button asChild className="w-full">
                    <Link to="/forgot-password">Request a new link</Link>
                  </Button>
                  <Button asChild variant="ghost" className="w-full">
                    <Link to="/login">Back to sign in</Link>
                  </Button>
                </div>
              )}

              {phase === "ready" && (
                <form onSubmit={onSubmit} className="space-y-4" noValidate>
                  <div className="space-y-2">
                    <Label htmlFor="password">New password</Label>
                    <div className="relative">
                      <Input
                        id="password"
                        type={show ? "text" : "password"}
                        autoComplete="new-password"
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        disabled={submitting}
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShow((s) => !s)}
                        disabled={submitting}
                        aria-label={show ? "Hide password" : "Show password"}
                        className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ring rounded-r-md"
                      >
                        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <PasswordStrengthMeter check={passwordCheck} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirm">Confirm new password</Label>
                    <Input
                      id="confirm"
                      type={show ? "text" : "password"}
                      autoComplete="new-password"
                      minLength={6}
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      required
                      disabled={submitting}
                    />
                    {confirm && password !== confirm && (
                      <p className="text-xs text-destructive">Passwords don't match.</p>
                    )}
                  </div>
                  {error && (
                    <div
                      role="alert"
                      className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                    >
                      {error}
                    </div>
                  )}
                  <Button type="submit" className="w-full" disabled={submitting || blockSubmit}>
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Update password"}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </section>
    </main>
  );
}
