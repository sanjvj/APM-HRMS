import { createFileRoute } from "@tanstack/react-router";
import LeavesList from "@/pages/leaves/LeavesList";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/time/leaves")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "leaves", action: "view" }}><LeavesList /></ProtectedRoute>;
}
