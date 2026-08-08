import { createFileRoute } from "@tanstack/react-router";
import OnboardingDashboard from "@/pages/onboarding/OnboardingDashboard";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/onboarding/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "onboarding", action: "view" }}><OnboardingDashboard /></ProtectedRoute>;
}
