import { createFileRoute } from "@tanstack/react-router";
import ReferralDetailPage from "@/pages/referrals/ReferralDetailPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/referrals/$id")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "referrals", action: "view" }}><ReferralDetailPage /></ProtectedRoute>;
}
