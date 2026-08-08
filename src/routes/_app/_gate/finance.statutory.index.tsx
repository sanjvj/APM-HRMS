import { createFileRoute } from "@tanstack/react-router";
import EmployeeStatutoryDashboard from "@/pages/statutory/EmployeeStatutoryDashboard";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/statutory/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><EmployeeStatutoryDashboard /></ProtectedRoute>;
}
