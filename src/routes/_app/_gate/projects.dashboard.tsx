import { createFileRoute } from "@tanstack/react-router";
import DashboardView from "@/pages/projects/views/DashboardView";

export const Route = createFileRoute("/_app/_gate/projects/dashboard")({
  component: RouteComponent,
});

function RouteComponent() {
  return <DashboardView />;
}
