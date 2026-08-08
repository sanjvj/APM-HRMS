import { createFileRoute } from "@tanstack/react-router";
import { HelpdeskExecutiveDashboard } from "@/pages/helpdesk/dashboards";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/helpdesk/executive")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER","HR"]}><HelpdeskExecutiveDashboard /></ProtectedRoute>;
}
