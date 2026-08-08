import { createFileRoute } from "@tanstack/react-router";
import PayrollDashboardPage from "@/pages/finance/PayrollDashboardPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/payroll-dashboard")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER","HR"]}><PayrollDashboardPage /></ProtectedRoute>;
}
