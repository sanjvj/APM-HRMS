import { createFileRoute } from "@tanstack/react-router";
import HrReferralsInboxPage from "@/pages/referrals/HrReferralsInboxPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/referrals/inbox")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","HR"]}><HrReferralsInboxPage /></ProtectedRoute>;
}
