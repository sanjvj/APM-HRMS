import { createFileRoute } from "@tanstack/react-router";
import TimelineView from "@/pages/projects/views/TimelineView";

export const Route = createFileRoute("/_app/_gate/projects/timeline")({
  component: TimelineView,
});
