import { Navigate, useLocation, useNavigate } from "@/lib/router-compat";
import { Loader2, ShieldAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/api/client";
import { BrandLogo } from "@/components/common/BrandLogo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth, useAuthProfile } from "@/features/auth";

export default function Unauthorized() {
  const { t } = useTranslation("misc");
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading } = useAuth();
  const profileQ = useAuthProfile();
  const profile = profileQ.data;
  const from = (location.state as { from?: string } | null)?.from;
  const adminRoles = ["MD", "MANAGER"] as const;
  const canRetryAdmin = !!from && profile?.roles.some((role) => adminRoles.includes(role as (typeof adminRoles)[number]));

  async function signOut() {
    await supabase.auth.signOut();
    navigate("/login", { replace: true });
  }

  if (loading || (!!user && !profile && !profileQ.isError)) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-background p-4">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  if (canRetryAdmin) return <Navigate to={from} replace />;

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-6">
        <BrandLogo tagline="HRMS" className="justify-center" />
        <Card className="shadow-brand">
          <CardHeader>
            <div className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-5 w-5" />
              <CardTitle className="text-xl">{t("unauthorized.title")}</CardTitle>
            </div>
            <CardDescription>
              {t("unauthorized.description")}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Button variant="outline" onClick={() => navigate("/")}>
              {t("unauthorized.goHome")}
            </Button>
            <Button onClick={signOut}>{t("unauthorized.signOut")}</Button>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
