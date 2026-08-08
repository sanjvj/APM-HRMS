import { createFileRoute } from "@tanstack/react-router";
import HrExitDashboardPage from "@/pages/exit/HrExitDashboardPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/exit/hr")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","HR"]}><HrExitDashboardPage /></ProtectedRoute>;
}
