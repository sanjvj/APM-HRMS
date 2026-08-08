import { createFileRoute } from "@tanstack/react-router";
import HrStatutoryDashboard from "@/pages/statutory/HrStatutoryDashboard";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/statutory/hr")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER","HR"]}><HrStatutoryDashboard /></ProtectedRoute>;
}
