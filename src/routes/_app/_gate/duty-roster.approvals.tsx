import { createFileRoute } from "@tanstack/react-router";
import LeaveApprovalsPage from "@/pages/duty-roster/LeaveApprovalsPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/duty-roster/approvals")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><LeaveApprovalsPage /></ProtectedRoute>;
}
