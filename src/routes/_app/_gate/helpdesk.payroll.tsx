import { createFileRoute } from "@tanstack/react-router";
import { HelpdeskPayrollDashboard } from "@/pages/helpdesk/dashboards";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/helpdesk/payroll")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER","HR"]}><HelpdeskPayrollDashboard /></ProtectedRoute>;
}
