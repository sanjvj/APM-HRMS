import { createFileRoute } from "@tanstack/react-router";
import HelpdeskInbox from "@/pages/helpdesk/HelpdeskInbox";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/helpdesk/inbox")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER","HR","LEADER"]}><HelpdeskInbox /></ProtectedRoute>;
}
