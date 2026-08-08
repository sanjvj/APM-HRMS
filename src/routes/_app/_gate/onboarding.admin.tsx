import { createFileRoute } from "@tanstack/react-router";
import OnboardingAdmin from "@/pages/onboarding/OnboardingAdmin";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/onboarding/admin")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "onboarding", action: "approve" }}><OnboardingAdmin /></ProtectedRoute>;
}
