import { AlertTriangle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Link } from "@/lib/router-compat";
import { useCurrentEmployee } from "@/features/auth";
import { useOnboardingStatus } from "@/features/onboarding";

/** Shows a banner when the current employee's onboarding is not approved. */
export function OnboardingGateBanner({ compact = false }: { compact?: boolean }) {
  const { data: emp } = useCurrentEmployee();
  const { data: status } = useOnboardingStatus(emp?.id);
  if (!emp || !status || status.is_approved) return null;
  return (
    <Alert variant="destructive" className="mb-4">
      <AlertTriangle className="h-4 w-4" />
      <AlertTitle>Onboarding required</AlertTitle>
      <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span>{status.block_message}</span>
        {!compact && (
          <Button asChild size="sm" variant="outline">
            <Link to="/onboarding">Go to onboarding</Link>
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
