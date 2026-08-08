import { UserCog } from "lucide-react";
import { Link } from "@/lib/router-compat";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useCurrentEmployee } from "@/features/auth";

/**
 * One-time banner asking the employee to complete their religion field —
 * required for festival leave. Dismissable once religion is set.
 */
export function ProfileCompletionBanner() {
  const { data: emp } = useCurrentEmployee();
  if (!emp) return null;
  const e = emp as typeof emp & { religion?: string | null };
  if (e.religion) return null;
  return (
    <Alert className="mb-4 border-amber-500/40 bg-amber-500/10">
      <UserCog className="h-4 w-4" />
      <AlertTitle>Complete your profile</AlertTitle>
      <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span>Add your religion to enable festival leave requests.</span>
        <Button asChild size="sm" variant="outline">
          <Link to={`/employees/${emp.id}`}>Update profile</Link>
        </Button>
      </AlertDescription>
    </Alert>
  );
}
