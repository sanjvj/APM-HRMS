import { Loader2, GraduationCap, FileText, Ban } from "lucide-react";
import { Link, Navigate, Outlet, useLocation } from "@/lib/router-compat";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuthProfile, useCurrentEmployee } from "@/features/auth";
import { useOnboardingStatus } from "@/features/onboarding";
import { supabase } from "@/api/client";
import type { AppRole } from "@/types/domain";

const BYPASS_ROLES: AppRole[] = ["MD", "MANAGER", "HR"];

/**
 * Lifecycle-aware gate. Replaces the old OnboardingGate.
 *
 * - TRAINING   → employee may only access /training. Other routes redirect.
 * - ONBOARDING → employee may only access /onboarding (documents). Others redirect.
 * - REJECTED   → blocks everything; shows a final-screen card.
 * - ACTIVE     → no restrictions.
 * Admins / Exec roles bypass entirely.
 */
export function LifecycleGate() {
  const location = useLocation();
  const profileQ = useAuthProfile();
  const empQ = useCurrentEmployee();
  const statusQ = useOnboardingStatus(empQ.data?.id);

  const roles = profileQ.data?.roles ?? [];
  const isAdminOrExec = roles.some((r) => BYPASS_ROLES.includes(r));
  if (isAdminOrExec) return <Outlet />;

  if (profileQ.isLoading || empQ.isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // No employee record linked yet — keep legacy fallback to /onboarding.
  if (!empQ.data) {
    return location.pathname.startsWith("/onboarding") ? <Outlet /> : <Navigate to="/onboarding" replace />;
  }

  // Prefer the live status response (server enum) over cached employee row.
  const stage =
    (statusQ.data?.lifecycle_stage as string | undefined) ??
    ((empQ.data as { lifecycle_stage?: string }).lifecycle_stage ?? "ACTIVE");

  const path = location.pathname;

  if (stage === "REJECTED") {
    const reason = statusQ.data?.rejection_reason_text ?? "Your application was not accepted.";
    const deletionAt = statusQ.data?.scheduled_deletion_at;
    return <RejectedScreen reason={reason} deletionAt={deletionAt ?? null} />;
  }

  if (stage === "TRAINING") {
    if (path.startsWith("/training")) return <Outlet />;
    return <Navigate to="/training" replace />;
  }

  if (stage === "ONBOARDING") {
    if (path.startsWith("/onboarding") || path === "/") return <Outlet />;
    return (
      <RestrictedCard
        icon={<FileText className="h-6 w-6" />}
        title="Upload your documents to continue"
        description="HR has approved your training. Finish your document uploads to unlock the full app."
        action={{ to: "/onboarding", label: "Go to documents" }}
      />
    );
  }

  return <Outlet />;
}

function RestrictedCard({
  icon, title, description, action,
}: { icon: React.ReactNode; title: string; description: string; action: { to: string; label: string } }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <Card className="max-w-md text-center shadow-brand">
        <CardHeader className="items-center space-y-3">
          <div className="rounded-full bg-primary/10 p-3 text-primary">{icon}</div>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full">
            <Link to={action.to}>{action.label}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function RejectedScreen({ reason, deletionAt }: { reason: string; deletionAt: string | null }) {
  const daysLeft = deletionAt
    ? Math.max(0, Math.ceil((new Date(deletionAt).getTime() - Date.now()) / 86400000))
    : null;
  async function signOut() {
    await supabase.auth.signOut();
    window.location.replace("/login");
  }
  return (
    <div className="flex min-h-[80vh] items-center justify-center p-6">
      <Card className="max-w-md text-center shadow-brand">
        <CardHeader className="items-center space-y-3">
          <div className="rounded-full bg-destructive/10 p-3 text-destructive">
            <Ban className="h-6 w-6" />
          </div>
          <CardTitle>Your account was not approved</CardTitle>
          <CardDescription>{reason}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {daysLeft !== null && (
            <p className="text-xs text-muted-foreground">
              This account will be permanently removed in {daysLeft} day{daysLeft === 1 ? "" : "s"}.
              Please contact HR if this is a mistake.
            </p>
          )}
          <Button variant="outline" className="w-full" onClick={signOut}>Sign out</Button>
        </CardContent>
      </Card>
    </div>
  );
}

export { GraduationCap };
