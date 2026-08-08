import { createFileRoute } from "@tanstack/react-router";
import ActiveView from "@/pages/projects/views/ActiveView";

export const Route = createFileRoute("/_app/_gate/projects/active")({
  component: ActiveView,
});
