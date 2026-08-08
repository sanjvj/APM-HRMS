import { useState } from "react";
import { Link } from "@/lib/router-compat";
import { Loader2, ArrowLeft } from "lucide-react";
import { supabase } from "@/api/client";
import { toAuthMessage } from "@/features/auth/authMessages";
import { BrandLogo } from "@/components/common/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      // Always show generic success to avoid leaking which emails exist.
      if (err) console.warn("[forgot-password]", err);
      setSent(true);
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
          <h2 className="text-3xl font-semibold leading-tight">Reset your password</h2>
          <p className="max-w-sm text-sm text-primary-foreground/85">
            Enter the email tied to your APM HRMS account and we'll send you a secure link to choose
            a new password.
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
              <CardTitle>Forgot password</CardTitle>
              <CardDescription>
                We'll email you a link to reset it. Links expire after a short time for security.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {sent ? (
                <div className="space-y-4">
                  <div
                    role="status"
                    className="rounded-md border border-border bg-muted p-3 text-sm text-muted-foreground"
                  >
                    If an account exists for <strong>{email}</strong>, a password reset link is on
                    its way. Check your inbox (and spam folder).
                  </div>
                  <Button asChild variant="outline" className="w-full">
                    <Link to="/login">
                      <ArrowLeft className="mr-2 h-4 w-4" />
                      Back to sign in
                    </Link>
                  </Button>
                </div>
              ) : (
                <form onSubmit={onSubmit} className="space-y-4" noValidate>
                  <div className="space-y-2">
                    <Label htmlFor="email">Work email</Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@annapoornamithai.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      disabled={submitting}
                    />
                  </div>
                  {error && (
                    <div
                      role="alert"
                      className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                    >
                      {error}
                    </div>
                  )}
                  <Button type="submit" className="w-full" disabled={submitting}>
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send reset link"}
                  </Button>
                  <p className="text-center text-xs text-muted-foreground">
                    Remembered it?{" "}
                    <Link to="/login" className="font-medium text-primary underline-offset-4 hover:underline">
                      Back to sign in
                    </Link>
                  </p>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </section>
    </main>
  );
}
