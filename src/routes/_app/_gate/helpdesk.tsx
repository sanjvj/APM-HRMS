import { createFileRoute } from "@tanstack/react-router";
import HelpdeskLayout from "@/pages/helpdesk/HelpdeskLayout";

export const Route = createFileRoute("/_app/_gate/helpdesk")({
  component: RouteComponent,
});

function RouteComponent() {
  return <HelpdeskLayout />;
}
