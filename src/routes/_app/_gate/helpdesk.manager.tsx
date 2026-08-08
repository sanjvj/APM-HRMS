import { createFileRoute } from "@tanstack/react-router";
import { HelpdeskManagerDashboard } from "@/pages/helpdesk/dashboards";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/helpdesk/manager")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER","LEADER"]}><HelpdeskManagerDashboard /></ProtectedRoute>;
}
