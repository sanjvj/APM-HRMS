import { Navigate } from "@/lib/router-compat";
import { useAuthProfile } from "@/features/auth/useAuthProfile";
import type { AppRole } from "@/types/domain";
import HrExitDashboardPage from "./HrExitDashboardPage";

export default function ExitIndex() {
  const profileQ = useAuthProfile();
  if (profileQ.isLoading) return null;
  const roles = (profileQ.data?.roles ?? []) as AppRole[];
  const isCommandCenter = roles.includes("MD") || roles.includes("HR");
  if (isCommandCenter) return <HrExitDashboardPage />;
  return <Navigate to="/exit/me" replace />;
}
