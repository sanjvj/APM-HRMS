import { createFileRoute } from "@tanstack/react-router";
import CalendarView from "@/pages/projects/views/CalendarView";

export const Route = createFileRoute("/_app/_gate/projects/calendar")({
  component: RouteComponent,
});

function RouteComponent() {
  return <CalendarView />;
}
