import { createFileRoute } from "@tanstack/react-router";
import WelfareDashboard from "@/pages/payroll/WelfareDashboard";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/welfare")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><WelfareDashboard /></ProtectedRoute>;
}
