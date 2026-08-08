import { createFileRoute } from "@tanstack/react-router";
import { HelpdeskHRDashboard } from "@/pages/helpdesk/dashboards";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/helpdesk/hr")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER","HR"]}><HelpdeskHRDashboard /></ProtectedRoute>;
}
