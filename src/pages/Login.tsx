import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "@/lib/router-compat";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/api/client";
import { codeLoginApi } from "@/api";
import { lovable } from "@/integrations/lovable";
import { useAuth } from "@/features/auth";
import { toAuthMessage } from "@/features/auth/authMessages";
import { BrandLogo } from "@/components/common/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

// Auto-detect: anything starting with APM followed by digits is treated as an
// employee code. Everything else falls through to the email/password flow.
const CODE_RE = /^APM\d+$/i;

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading } = useAuth();
  const { t } = useTranslation("auth");

  const [identifier, setIdentifier] = useState("");
  const [secret, setSecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? "/";

  useEffect(() => {
    if (!loading && user) navigate(from, { replace: true });
  }, [loading, user, from, navigate]);

  const isCodeMode = useMemo(() => CODE_RE.test(identifier.trim()), [identifier]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (isCodeMode) {
        const trimmed = secret.trim();
        // APM-code login is PIN-only: 4-6 digits. Bulk-uploaded staff start
        // with the default PIN "2026" and are forced to pick their own on
        // first sign-in.
        if (!/^\d{4,6}$/.test(trimmed)) {
          setError(t("codeLogin.invalid"));
          return;
        }
        await codeLoginApi.signInWithCodeAndPin(identifier.trim().toUpperCase(), trimmed);
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({
          email: identifier.trim(),
          password: secret,
        });
        if (err) setError(toAuthMessage(err));
      }
    } catch (err) {
      setError((err as Error).message || toAuthMessage(err));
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
          <h2 className="text-3xl font-semibold leading-tight">APM HRMS</h2>
          <p className="max-w-sm text-sm text-primary-foreground/85">{t("tagline")}</p>
        </div>
        <p className="text-xs text-primary-foreground/70">
          {t("rights", { year: new Date().getFullYear() })}
        </p>
      </aside>

      <section className="flex items-center justify-center bg-background p-6">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden">
            <BrandLogo />
          </div>
          <Card className="shadow-brand">
            <CardHeader>
              <CardTitle>{t("signIn")}</CardTitle>
              <CardDescription>{t("welcomeBack")}</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onSubmit} className="space-y-4" noValidate>
                <div className="space-y-2">
                  <Label htmlFor="identifier">{t("identifierLabel")}</Label>
                  <Input
                    id="identifier"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={t("identifierPlaceholder")}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    className={isCodeMode ? "font-mono uppercase" : ""}
                    required
                    disabled={submitting}
                  />
                  <p className="text-xs text-muted-foreground">{t("identifierHelp")}</p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="secret">
                      {isCodeMode ? t("codeLogin.pinLabel") : t("password")}
                    </Label>
                    {!isCodeMode && (
                      <Link
                        to="/forgot-password"
                        className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                      >
                        {t("forgotPassword")}
                      </Link>
                    )}
                  </div>
                  <div className="relative">
                    <Input
                      id="secret"
                      type={showSecret ? "text" : "password"}
                      inputMode={isCodeMode ? "numeric" : "text"}
                      pattern={isCodeMode ? "\\d{4,6}" : undefined}
                      maxLength={isCodeMode ? 6 : undefined}
                      value={secret}
                      onChange={(e) =>
                        setSecret(isCodeMode ? e.target.value.replace(/\D/g, "").slice(0, 6) : e.target.value)
                      }
                      autoComplete="current-password"
                      placeholder={isCodeMode ? "4–6 digit PIN" : ""}
                      className={`pr-10${isCodeMode ? " tracking-[0.4em] text-center" : ""}`}
                      required
                      disabled={submitting}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret((s) => !s)}
                      disabled={submitting}
                      aria-label={showSecret ? t("hidePassword") : t("showPassword")}
                      aria-pressed={showSecret}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ring rounded-r-md"
                    >
                      {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                  >
                    {error}
                  </div>
                )}

                <Button type="submit" className="w-full" disabled={submitting || !identifier || !secret}>
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : t("signIn")}
                </Button>

                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-border" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="bg-card px-2 text-muted-foreground">or</span>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={submitting}
                  onClick={async () => {
                    setError(null);
                    const result = await lovable.auth.signInWithOAuth("google", {
                      redirect_uri: window.location.origin,
                    });
                    if (result.error) setError(toAuthMessage(result.error));
                  }}
                >
                  <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.75h3.57c2.08-1.92 3.28-4.74 3.28-8.07z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.75c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.12c-.22-.66-.35-1.36-.35-2.12s.13-1.46.35-2.12V7.04H2.18A10.99 10.99 0 0 0 1 12c0 1.77.42 3.45 1.18 4.96l3.66-2.84z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.04l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
                    />
                  </svg>
                  Continue with Google
                </Button>

                <p className="text-center text-xs text-muted-foreground">{t("needAccess")}</p>
              </form>
            </CardContent>
          </Card>
        </div>
      </section>
    </main>
  );
}
