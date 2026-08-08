import { createFileRoute } from "@tanstack/react-router";
import TicketDetail from "@/pages/helpdesk/TicketDetail";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/helpdesk/ticket/$id")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><TicketDetail /></ProtectedRoute>;
}
