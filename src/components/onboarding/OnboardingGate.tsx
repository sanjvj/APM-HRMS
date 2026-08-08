import { Loader2, Lock } from "lucide-react";
import { Link, Navigate, Outlet, useLocation } from "@/lib/router-compat";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuthProfile, useCurrentEmployee } from "@/features/auth";
import { useOnboardingStatus } from "@/features/onboarding";
import type { AppRole } from "@/types/domain";

const BYPASS_ROLES: AppRole[] = ["MD", "MANAGER", "HR"];

/**
 * Locks every authenticated route until the employee's onboarding status is
 * APPROVED. Admin/exec roles bypass the gate. Instead of silently redirecting,
 * non-onboarding routes render a friendly "Complete onboarding" screen so the
 * user understands why the page is unavailable.
 */
export function OnboardingGate() {
  const location = useLocation();
  const profileQ = useAuthProfile();
  const empQ = useCurrentEmployee();
  const statusQ = useOnboardingStatus(empQ.data?.id);

  const roles = profileQ.data?.roles ?? [];
  const isAdminOrExec = roles.some((r) => BYPASS_ROLES.includes(r));

  const onOnboarding = location.pathname.startsWith("/onboarding");

  if (!isAdminOrExec) {
    if (profileQ.isLoading || empQ.isLoading || statusQ.isLoading) {
      return (
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      );
    }

    // No employee record linked yet — fall back to the legacy redirect so the
    // onboarding page can show its own setup-required state.
    if (!empQ.data) {
      return onOnboarding ? <Outlet /> : <Navigate to="/onboarding" replace />;
    }

    const approved = statusQ.data?.is_approved === true;
    if (!approved && !onOnboarding) {
      const message =
        statusQ.data?.block_message ??
        "Complete onboarding to access this page.";
      return (
        <div className="flex min-h-[60vh] items-center justify-center p-6">
          <Card className="max-w-md text-center shadow-brand">
            <CardHeader className="items-center space-y-3">
              <div className="rounded-full bg-primary/10 p-3 text-primary">
                <Lock className="h-6 w-6" />
              </div>
              <CardTitle>Complete onboarding to access this page</CardTitle>
              <CardDescription>{message}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild className="w-full">
                <Link to="/onboarding" state={{ from: location.pathname } as never}>
                  Go to onboarding
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      );
    }
  }

  return <Outlet />;
}

