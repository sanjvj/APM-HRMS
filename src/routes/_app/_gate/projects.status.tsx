import { createFileRoute } from "@tanstack/react-router";
import StatusBreakdownView from "@/pages/projects/views/StatusBreakdownView";

export const Route = createFileRoute("/_app/_gate/projects/status")({
  component: StatusBreakdownView,
});
