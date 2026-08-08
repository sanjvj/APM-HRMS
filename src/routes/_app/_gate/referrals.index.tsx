import { createFileRoute } from "@tanstack/react-router";
import MyReferralsPage from "@/pages/referrals/MyReferralsPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/referrals/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "referrals", action: "view" }}><MyReferralsPage /></ProtectedRoute>;
}
