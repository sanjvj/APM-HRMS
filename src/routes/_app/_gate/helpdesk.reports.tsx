import { createFileRoute } from "@tanstack/react-router";
import HelpdeskReports from "@/pages/helpdesk/HelpdeskReports";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/helpdesk/reports")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER","HR","LEADER"]}><HelpdeskReports /></ProtectedRoute>;
}
