import { createFileRoute } from "@tanstack/react-router";
import PayrollStatutoryDashboard from "@/pages/statutory/PayrollStatutoryDashboard";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/statutory/payroll")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER","HR"]}><PayrollStatutoryDashboard /></ProtectedRoute>;
}
