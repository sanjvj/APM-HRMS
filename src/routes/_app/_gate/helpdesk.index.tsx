import { createFileRoute } from "@tanstack/react-router";
import HelpdeskPortal from "@/pages/helpdesk/HelpdeskPortal";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/helpdesk/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "helpdesk", action: "view" }}><HelpdeskPortal /></ProtectedRoute>;
}
