import { createFileRoute } from "@tanstack/react-router";
import HelpdeskAdmin from "@/pages/helpdesk/HelpdeskAdmin";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/helpdesk/admin")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER"]}><HelpdeskAdmin /></ProtectedRoute>;
}
